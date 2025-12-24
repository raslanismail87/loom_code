import { buildApiHandler } from "@core/api"
import { ApiConfiguration } from "@shared/api"
import {
	LoomCodeModelConfig,
	LoomCodeTodoWorkflowState,
	LoomCodeWorkflowConfig,
	LoomCodeWorkflowState,
} from "@shared/loomcode/workflow"
import { selectAvailableCandidates } from "./partialFailure"
import { pickBestCandidate } from "./picker"
import {
	finalVerifierPrompt,
	normalizerPrompt,
	orchestratorPrompt,
	SYSTEM_PROMPT,
	taskIntakePrompt,
	todoSplitterPrompt,
	verifierPrompt,
	workerPrompt,
} from "./prompts"
import { filterTodosForRetry } from "./retry"
import {
	FinalVerifierDecision,
	finalVerifierSchema,
	orchestratorSchema,
	PickerDecision,
	TaskIntake,
	taskIntakeSchema,
	todoListSchema,
	VerifierReport,
	verifierSchema,
	WorkerCandidate,
	workerCandidateSchema,
} from "./schemas"
import { unifiedDiffToApplyPatch } from "./unifiedDiff"

type LoomCodeRunResult = {
	decisions: Array<{ todoId: string; decision: PickerDecision; candidate: WorkerCandidate }>
	finalVerifier: FinalVerifierDecision
	combinedDiff: string
	touchedFiles: string[]
}

type EmitState = (state: LoomCodeWorkflowState) => Promise<void> | void
type EmitLog = (message: string) => Promise<void> | void

type RunnerOptions = {
	task: string
	apiConfiguration: ApiConfiguration
	config: LoomCodeWorkflowConfig
	emitState: EmitState
	emitLog: EmitLog
}

type NodeContext = {
	apiConfiguration: ApiConfiguration
	config: LoomCodeWorkflowConfig
	providerLimiters: Map<string, ReturnType<typeof createLimiter>>
}

export async function runLoomCodeWorkflow(options: RunnerOptions): Promise<LoomCodeRunResult> {
	const { task, apiConfiguration, config, emitState, emitLog } = options
	const workflowState: LoomCodeWorkflowState = {
		phase: "task_intake",
		retryCount: 0,
		maxRetries: config.maxRetries,
		todos: [],
		lastUpdatedAt: new Date().toISOString(),
	}

	const updateState = async (partial: Partial<LoomCodeWorkflowState>) => {
		Object.assign(workflowState, partial, { lastUpdatedAt: new Date().toISOString() })
		await emitState(workflowState)
	}

	await updateState({ phase: "task_intake" })
	const context: NodeContext = {
		apiConfiguration,
		config,
		providerLimiters: createProviderLimiters(config.perProviderConcurrency),
	}

	await emitLog("Running Task Intake")
	const intake = await runJsonNode("taskIntake", taskIntakePrompt(task), taskIntakeSchema, config.taskIntake, context)

	await updateState({ phase: "orchestrator" })
	await emitLog("Running Orchestrator")
	let orchestrator = await runJsonNode(
		"orchestrator",
		orchestratorPrompt(intake),
		orchestratorSchema,
		config.orchestrator,
		context,
	)

	await updateState({ phase: "todo_splitter" })
	await emitLog("Creating TODO list")
	let todoList = await runJsonNode(
		"todoSplitter",
		todoSplitterPrompt(intake, orchestrator),
		todoListSchema,
		config.todoSplitter,
		context,
	)

	let retryCount = 0
	let finalDecision: FinalVerifierDecision | null = null
	let chosenDecisions: Array<{ todoId: string; decision: PickerDecision; candidate: WorkerCandidate }> = []

	while (retryCount <= config.maxRetries) {
		await updateState({ phase: "processing_todos", retryCount })
		workflowState.todos = todoList.todos.map<LoomCodeTodoWorkflowState>((todo) => ({
			id: todo.id,
			title: todo.title,
			status: "pending",
			nodes: {
				workerA: "pending",
				workerB: "pending",
				workerAOutput: "pending",
				workerBOutput: "pending",
				verifier1: "pending",
				verifier2: "pending",
				picker: "pending",
			},
		}))
		await emitState(workflowState)

		const limiter = createLimiter(config.maxConcurrentTodos)
		const decisions = await Promise.all(
			todoList.todos.map((todo) =>
				limiter(async () => {
					await emitLog(`Processing TODO ${todo.id}: ${todo.title}`)
					return await processTodo(
						todo.id,
						todo.title,
						todo.acceptanceChecks,
						intake,
						context,
						workflowState,
						emitState,
					)
				}),
			),
		)

		chosenDecisions = decisions.filter(Boolean) as Array<{
			todoId: string
			decision: PickerDecision
			candidate: WorkerCandidate
		}>
		await updateState({ phase: "final_verifier" })
		await emitLog("Running Final Verifier")
		finalDecision = await runJsonNode(
			"finalVerifier",
			finalVerifierPrompt(
				chosenDecisions.map((decision) => ({ todoId: decision.todoId, decision: decision.decision })),
				intake,
				retryCount,
			),
			finalVerifierSchema,
			config.finalVerifier,
			context,
		)
		await updateState({ finalVerifier: finalDecision })

		if (finalDecision.pass) {
			break
		}

		retryCount += 1
		if (retryCount > config.maxRetries) {
			break
		}

		await emitLog("Final verifier failed, returning to orchestrator")
		const feedback = JSON.stringify(finalDecision, null, 2)
		orchestrator = await runJsonNode(
			"orchestrator",
			orchestratorPrompt(intake, feedback),
			orchestratorSchema,
			config.orchestrator,
			context,
		)
		const nextTodoList = await runJsonNode(
			"todoSplitter",
			todoSplitterPrompt(intake, orchestrator),
			todoListSchema,
			config.todoSplitter,
			context,
		)
		todoList = filterTodosForRetry(nextTodoList, finalDecision.redoTodoIds)
	}

	if (!finalDecision) {
		throw new Error("Final verifier did not produce a decision")
	}

	const combinedDiff = chosenDecisions.map((decision) => decision.decision.chosen.finalDiff).join("\n")
	const touchedFiles = Array.from(new Set(chosenDecisions.flatMap((decision) => decision.candidate.touchedFiles)))

	return {
		decisions: chosenDecisions,
		finalVerifier: finalDecision,
		combinedDiff,
		touchedFiles,
	}
}

async function processTodo(
	todoId: string,
	title: string,
	acceptanceChecks: string[],
	intake: TaskIntake,
	context: NodeContext,
	workflowState: LoomCodeWorkflowState,
	emitState: EmitState,
): Promise<{ todoId: string; decision: PickerDecision; candidate: WorkerCandidate } | null> {
	const todoState = workflowState.todos.find((todo) => todo.id === todoId)
	if (!todoState) {
		return null
	}

	todoState.status = "running"
	await emitState(workflowState)

	const workerLimiter = createLimiter(context.config.maxConcurrentWorkersPerTodo)
	const workerResults = await Promise.all(
		(["WorkerA", "WorkerB"] as const).map((label) =>
			workerLimiter(async () => {
				const nodeStatusKey = label === "WorkerA" ? "workerA" : "workerB"
				todoState.nodes[nodeStatusKey] = "running"
				await emitState(workflowState)
				const modelConfig = label === "WorkerA" ? context.config.workerA : context.config.workerB
				try {
					const candidate = await runJsonNode(
						label === "WorkerA" ? "workerA" : "workerB",
						workerPrompt(label, title, intake, acceptanceChecks),
						workerCandidateSchema,
						modelConfig,
						context,
					)
					todoState.nodes[nodeStatusKey] = "completed"
					await emitState(workflowState)
					return { label, candidate }
				} catch (_error) {
					todoState.nodes[nodeStatusKey] = "failed"
					await emitState(workflowState)
					return { label, candidate: null }
				}
			}),
		),
	)

	const normalizedResults = await Promise.all(
		workerResults.map(async (result) => {
			if (!result.candidate) {
				return result
			}
			const nodeStatusKey = result.label === "WorkerA" ? "workerAOutput" : "workerBOutput"
			todoState.nodes[nodeStatusKey] = "running"
			await emitState(workflowState)
			try {
				const modelConfig = result.label === "WorkerA" ? context.config.workerAOutput : context.config.workerBOutput
				const normalized = await runJsonNode(
					result.label === "WorkerA" ? "workerAOutput" : "workerBOutput",
					normalizerPrompt(result.label, result.candidate),
					workerCandidateSchema,
					modelConfig,
					context,
				)
				todoState.nodes[nodeStatusKey] = "completed"
				await emitState(workflowState)
				return { label: result.label, candidate: normalized }
			} catch (_error) {
				todoState.nodes[nodeStatusKey] = "failed"
				await emitState(workflowState)
				return { label: result.label, candidate: null }
			}
		}),
	)

	const candidates = selectAvailableCandidates(
		normalizedResults.map((result) => ({ label: result.label, candidate: result.candidate })),
	)

	if (!candidates.WorkerA && !candidates.WorkerB) {
		todoState.status = "failed"
		await emitState(workflowState)
		return null
	}

	const verifierConfigs = [
		{ label: "Verifier1", config: context.config.verifier1, statusKey: "verifier1" },
		{ label: "Verifier2", config: context.config.verifier2, statusKey: "verifier2" },
	] as const

	const candidateSources = Object.keys(candidates) as Array<"WorkerA" | "WorkerB">
	const verifierResults = await Promise.all(
		candidateSources.flatMap((source) =>
			verifierConfigs.map(async (verifier) => {
				todoState.nodes[verifier.statusKey] = "running"
				await emitState(workflowState)
				try {
					const report = await runJsonNode(
						verifier.statusKey,
						verifierPrompt(verifier.label, source, candidates, intake),
						verifierSchema,
						verifier.config,
						context,
					)
					todoState.nodes[verifier.statusKey] = "completed"
					await emitState(workflowState)
					return { source, report }
				} catch (_error) {
					todoState.nodes[verifier.statusKey] = "failed"
					await emitState(workflowState)
					return { source, report: null }
				}
			}),
		),
	)

	const reportsByCandidate: Record<"WorkerA" | "WorkerB", VerifierReport[]> = {
		WorkerA: [],
		WorkerB: [],
	}
	for (const result of verifierResults) {
		if (!result.report) {
			continue
		}
		reportsByCandidate[result.source].push(result.report)
	}

	todoState.verifierScores = {
		WorkerA: reportsByCandidate.WorkerA,
		WorkerB: reportsByCandidate.WorkerB,
	}

	const diffSizes: Record<"WorkerA" | "WorkerB", number> = {
		WorkerA: candidates.WorkerA ? unifiedDiffToApplyPatch(candidates.WorkerA.unifiedDiff).diffSize : Number.MAX_SAFE_INTEGER,
		WorkerB: candidates.WorkerB ? unifiedDiffToApplyPatch(candidates.WorkerB.unifiedDiff).diffSize : Number.MAX_SAFE_INTEGER,
	}

	const availableSources = candidateSources
	const pickerChoice =
		availableSources.length === 1
			? {
					winner: availableSources[0],
					rationale: `Only ${availableSources[0]} produced a valid candidate.`,
					rejected: [],
				}
			: pickBestCandidate(reportsByCandidate, context.config.pickerWeights, diffSizes)

	const pickerDecision: PickerDecision = {
		chosen: {
			candidateSource: pickerChoice.winner,
			finalDiff: candidates[pickerChoice.winner].unifiedDiff,
			rationale: pickerChoice.rationale,
		},
		rejected: pickerChoice.rejected.map((item) => ({ candidateSource: item.source, reason: item.reason })),
	}

	todoState.nodes.picker = "completed"
	todoState.status = "completed"
	todoState.pickerDecision = {
		chosen: { candidateSource: pickerDecision.chosen.candidateSource, rationale: pickerDecision.chosen.rationale },
		rejected: pickerDecision.rejected.map((item) => ({ candidateSource: item.candidateSource, reason: item.reason })),
	}
	todoState.candidates = (["WorkerA", "WorkerB"] as const)
		.filter((source) => candidates[source])
		.map((source) => ({
			source,
			summary: candidates[source].summary,
			confidence: candidates[source].confidence,
			diffSize: diffSizes[source],
		}))

	await emitState(workflowState)

	return { todoId, decision: pickerDecision, candidate: candidates[pickerChoice.winner] }
}

async function runJsonNode<T>(
	nodeName: string,
	prompt: string,
	schema: { parse: (value: unknown) => T },
	modelConfig: LoomCodeModelConfig,
	context: NodeContext,
): Promise<T> {
	const maxAttempts = 2
	let lastError: Error | null = null

	for (let attempt = 0; attempt < maxAttempts; attempt++) {
		const suffix = attempt > 0 ? "\nRETURN JSON ONLY matching schema. No prose." : ""
		const message = prompt + suffix
		const apiConfig = applyModelConfig(context.apiConfiguration, modelConfig)
		const apiHandler = buildApiHandler(apiConfig, "act")
		const providerLimiter = getProviderLimiter(context.providerLimiters, modelConfig.provider, context.config)
		const responseText = await providerLimiter(async () =>
			withTimeout(
				collectResponse(apiHandler.createMessage(SYSTEM_PROMPT, [{ role: "user", content: message }])),
				context.config.perNodeTimeoutMs[nodeName],
			),
		)
		try {
			const json = extractJson(responseText)
			return schema.parse(json)
		} catch (error) {
			lastError = error instanceof Error ? error : new Error("Invalid JSON response")
		}
	}

	throw lastError ?? new Error("Invalid JSON response")
}

function applyModelConfig(base: ApiConfiguration, modelConfig: LoomCodeModelConfig): ApiConfiguration {
	const config = { ...base }
	const provider = modelConfig.provider
	const modelId = modelConfig.modelId
	const modelInfo = modelConfig.modelInfo

	config.actModeApiProvider = provider
	config.planModeApiProvider = provider

	if (provider === "openai") {
		config.actModeOpenAiModelId = modelId
		config.actModeOpenAiModelInfo = modelInfo
		config.planModeOpenAiModelId = modelId
		config.planModeOpenAiModelInfo = modelInfo
	} else if (provider === "openrouter") {
		config.actModeOpenRouterModelId = modelId
		config.actModeOpenRouterModelInfo = modelInfo
		config.planModeOpenRouterModelId = modelId
		config.planModeOpenRouterModelInfo = modelInfo
	} else if (provider === "openai-native") {
		config.actModeApiModelId = modelId
		config.planModeApiModelId = modelId
	} else if (provider === "anthropic") {
		config.actModeApiModelId = modelId
		config.planModeApiModelId = modelId
	} else {
		config.actModeApiModelId = modelId
		config.planModeApiModelId = modelId
	}

	return config
}

async function collectResponse(stream: AsyncIterable<{ type: string; text?: string }>): Promise<string> {
	let output = ""
	for await (const chunk of stream) {
		if (chunk.type === "text" && chunk.text) {
			output += chunk.text
		}
	}
	return output
}

function extractJson(content: string): unknown {
	const trimmed = content.trim()
	if (trimmed.startsWith("```")) {
		const jsonStart = trimmed.indexOf("{")
		const jsonEnd = trimmed.lastIndexOf("}")
		if (jsonStart !== -1 && jsonEnd !== -1) {
			return JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1))
		}
	}
	return JSON.parse(trimmed)
}

function createLimiter(max: number) {
	const effectiveMax = max > 0 ? max : 1
	let active = 0
	const queue: Array<() => void> = []

	const run = async <T>(task: () => Promise<T>): Promise<T> => {
		if (active >= effectiveMax) {
			await new Promise<void>((resolve) => queue.push(resolve))
		}
		active += 1
		try {
			return await task()
		} finally {
			active -= 1
			const next = queue.shift()
			if (next) {
				next()
			}
		}
	}

	return run
}

function createProviderLimiters(concurrency: Record<string, number>) {
	const map = new Map<string, ReturnType<typeof createLimiter>>()
	for (const [provider, limit] of Object.entries(concurrency)) {
		if (limit > 0) {
			map.set(provider, createLimiter(limit))
		}
	}
	return map
}

function getProviderLimiter(
	limiters: Map<string, ReturnType<typeof createLimiter>>,
	provider: string,
	config: LoomCodeWorkflowConfig,
) {
	const limiter = limiters.get(provider)
	if (limiter) {
		return limiter
	}
	if (config.perProviderConcurrency[provider]) {
		const newLimiter = createLimiter(config.perProviderConcurrency[provider])
		limiters.set(provider, newLimiter)
		return newLimiter
	}
	return async <T>(task: () => Promise<T>) => await task()
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs?: number): Promise<T> {
	if (!timeoutMs || timeoutMs <= 0) {
		return promise
	}
	let timeoutHandle: NodeJS.Timeout | undefined
	const timeoutPromise = new Promise<never>((_, reject) => {
		timeoutHandle = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs)
	})
	try {
		return await Promise.race([promise, timeoutPromise])
	} finally {
		if (timeoutHandle) {
			clearTimeout(timeoutHandle)
		}
	}
}
