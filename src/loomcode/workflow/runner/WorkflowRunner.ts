/**
 * LoomCode Workflow Runner
 *
 * Executes the multi-agent workflow as defined in the Mermaid diagram.
 * This is a deterministic runner that orchestrates all workflow nodes.
 */

import pLimit from "p-limit"
import { FinalVerifierAgent } from "../agents/FinalVerifierAgent"
import { OrchestratorAgent } from "../agents/OrchestratorAgent"
import { OutputNormalizerAgent } from "../agents/OutputNormalizerAgent"
import { PickerAgent } from "../agents/PickerAgent"
import { TaskIntakeAgent } from "../agents/TaskIntakeAgent"
import { VerifierAgent } from "../agents/VerifierAgent"
import { WorkerAgent } from "../agents/WorkerAgent"
import { WorkflowNodeType } from "../config/types"
import { CandidateSource, TodoItem, TodoProcessingResult, WorkflowState, WorkflowStateSchema } from "../schemas"
import { ProviderManager } from "./ProviderManager"
import {
	NodeExecutionContext,
	WorkerExecutionResult,
	WorkflowEvent,
	WorkflowExecutionOptions,
	WorkflowExecutionResult,
} from "./types"

export class WorkflowRunner {
	private options: WorkflowExecutionOptions
	private state: WorkflowState
	private events: WorkflowEvent[] = []
	private abortController: AbortController
	private providerManager: ProviderManager

	// Agents
	private taskIntakeAgent: TaskIntakeAgent
	private orchestratorAgent: OrchestratorAgent
	private workerAgentA: WorkerAgent
	private workerAgentB: WorkerAgent
	private normalizerAgentA: OutputNormalizerAgent
	private normalizerAgentB: OutputNormalizerAgent
	private verifierAgent1: VerifierAgent
	private verifierAgent2: VerifierAgent
	private pickerAgent: PickerAgent
	private finalVerifierAgent: FinalVerifierAgent

	constructor(options: WorkflowExecutionOptions) {
		this.options = options
		this.abortController = new AbortController()
		this.providerManager = new ProviderManager(options.config)

		// Initialize state
		this.state = WorkflowStateSchema.parse({
			taskId: options.taskId,
			status: "intake",
			retryCount: 0,
			maxRetries: options.config.maxRetries,
			originalTask: options.task,
			startedAt: Date.now(),
			updatedAt: Date.now(),
		})

		// Initialize agents
		this.taskIntakeAgent = new TaskIntakeAgent(this.providerManager)
		this.orchestratorAgent = new OrchestratorAgent(this.providerManager)
		this.workerAgentA = new WorkerAgent("WorkerA", this.providerManager)
		this.workerAgentB = new WorkerAgent("WorkerB", this.providerManager)
		this.normalizerAgentA = new OutputNormalizerAgent("WorkerA", this.providerManager)
		this.normalizerAgentB = new OutputNormalizerAgent("WorkerB", this.providerManager)
		this.verifierAgent1 = new VerifierAgent("verifier1", this.providerManager)
		this.verifierAgent2 = new VerifierAgent("verifier2", this.providerManager)
		this.pickerAgent = new PickerAgent(this.providerManager, options.config.pickerScoringWeights)
		this.finalVerifierAgent = new FinalVerifierAgent(this.providerManager)
	}

	/**
	 * Execute the full workflow
	 */
	async execute(): Promise<WorkflowExecutionResult> {
		this.emitEvent({ type: "workflow_started", message: "Starting LoomCode workflow" })

		try {
			// Main workflow loop with retry support
			let continueLoop = true
			while (continueLoop && this.state.retryCount <= this.state.maxRetries) {
				continueLoop = await this.executeWorkflowIteration()
			}

			// Check final state
			if (this.state.status === "completed") {
				this.emitEvent({ type: "workflow_completed", message: "Workflow completed successfully" })
				return {
					success: true,
					state: this.state,
					combinedDiff: this.state.combinedDiff,
					events: this.events,
				}
			} else if (this.state.status === "failed") {
				return {
					success: false,
					state: this.state,
					error: "Workflow failed after maximum retries",
					events: this.events,
				}
			}

			return {
				success: false,
				state: this.state,
				error: "Workflow terminated unexpectedly",
				events: this.events,
			}
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error)
			this.emitEvent({ type: "workflow_failed", message: errorMessage })
			this.state.status = "failed"
			return {
				success: false,
				state: this.state,
				error: errorMessage,
				events: this.events,
			}
		}
	}

	/**
	 * Execute one iteration of the workflow
	 * Returns true if should continue, false if done
	 */
	private async executeWorkflowIteration(): Promise<boolean> {
		const context = this.createContext()

		// Phase 1: Task Intake
		if (this.state.status === "intake") {
			this.emitEvent({ type: "node_started", nodeType: WorkflowNodeType.TASK_INTAKE, message: "Starting Task Intake" })

			const intakeResult = await this.taskIntakeAgent.execute(this.state.originalTask, context)

			if (!intakeResult.success || !intakeResult.data) {
				this.emitEvent({
					type: "node_failed",
					nodeType: WorkflowNodeType.TASK_INTAKE,
					message: intakeResult.error ?? "Task Intake failed",
				})
				this.state.status = "failed"
				return false
			}

			this.state.intakeOutput = intakeResult.data
			this.state.status = "orchestrating"
			this.emitEvent({
				type: "node_completed",
				nodeType: WorkflowNodeType.TASK_INTAKE,
				message: "Task Intake completed",
				data: intakeResult.data,
			})
		}

		// Phase 2: Orchestrator + TODO Splitter
		if (this.state.status === "orchestrating" || this.state.status === "retrying") {
			this.emitEvent({ type: "node_started", nodeType: WorkflowNodeType.ORCHESTRATOR, message: "Starting Orchestrator" })

			const orchestratorResult = await this.orchestratorAgent.execute(
				{
					taskSpec: this.state.intakeOutput!,
					feedback: this.state.orchestratorFeedback,
					workspaceRoot: this.options.workspaceRoot,
				},
				context,
			)

			if (!orchestratorResult.success || !orchestratorResult.data) {
				this.emitEvent({
					type: "node_failed",
					nodeType: WorkflowNodeType.ORCHESTRATOR,
					message: orchestratorResult.error ?? "Orchestrator failed",
				})
				this.state.status = "failed"
				return false
			}

			this.state.todoList = orchestratorResult.data
			this.state.todoResults = []
			this.state.currentTodoIndex = 0
			this.state.status = "processing_todos"
			this.emitEvent({
				type: "node_completed",
				nodeType: WorkflowNodeType.ORCHESTRATOR,
				message: "Orchestrator completed",
				data: orchestratorResult.data,
			})
		}

		// Phase 3: Process TODOs (parallel workers, verifiers, picker)
		if (this.state.status === "processing_todos") {
			await this.processTodos(context)
		}

		// Phase 4: Final Verification
		if (this.state.status === "final_verification") {
			this.emitEvent({
				type: "final_verifier_started",
				nodeType: WorkflowNodeType.FINAL_VERIFIER,
				message: "Starting Final Verification",
			})

			const finalVerifierResult = await this.finalVerifierAgent.execute(
				{
					taskSpec: this.state.intakeOutput!,
					todoResults: this.state.todoResults,
				},
				context,
			)

			if (!finalVerifierResult.success || !finalVerifierResult.data) {
				this.emitEvent({
					type: "final_verifier_failed",
					nodeType: WorkflowNodeType.FINAL_VERIFIER,
					message: finalVerifierResult.error ?? "Final Verifier failed",
				})
				this.state.status = "failed"
				return false
			}

			this.state.finalVerifierOutput = finalVerifierResult.data
			this.emitEvent({
				type: "final_verifier_completed",
				nodeType: WorkflowNodeType.FINAL_VERIFIER,
				message: "Final Verification completed",
				data: finalVerifierResult.data,
			})

			// Check if passed or failed
			if (finalVerifierResult.data.pass) {
				// Combine all chosen diffs
				this.state.combinedDiff = this.combineDiffs()
				this.state.status = "awaiting_approval"
			} else {
				// Retry if within limits
				if (this.state.retryCount < this.state.maxRetries) {
					this.state.retryCount++
					this.state.orchestratorFeedback = {
						failureReasons: finalVerifierResult.data.reasons,
						redoTodoIds: finalVerifierResult.data.redoTodoIds,
						hints: this.extractHintsFromTodoResults(),
						previousAttempts: this.state.retryCount,
					}
					this.state.status = "retrying"
					this.emitEvent({
						type: "workflow_retrying",
						message: `Retrying workflow (attempt ${this.state.retryCount + 1})`,
						data: this.state.orchestratorFeedback,
					})
					return true // Continue loop
				} else {
					this.state.status = "failed"
					this.emitEvent({ type: "workflow_failed", message: "Maximum retries exceeded" })
					return false
				}
			}
		}

		// Phase 5: Await approval and apply
		if (this.state.status === "awaiting_approval") {
			this.emitEvent({
				type: "awaiting_approval",
				message: "Awaiting user approval for changes",
				data: { diff: this.state.combinedDiff },
			})

			if (this.options.onApprovalRequired) {
				const approved = await this.options.onApprovalRequired(this.state.combinedDiff!, this.state)

				if (approved) {
					this.emitEvent({ type: "approval_received", message: "User approved changes" })
					this.state.status = "applying"
				} else {
					this.emitEvent({ type: "workflow_completed", message: "User rejected changes" })
					this.state.status = "completed"
					return false
				}
			} else {
				// No approval callback - complete without applying
				this.state.status = "completed"
				return false
			}
		}

		// Phase 6: Apply changes
		if (this.state.status === "applying") {
			this.emitEvent({ type: "applying_changes", message: "Applying changes to codebase" })
			// Actual application happens through Cline's existing tool system
			// This is just marking the workflow as complete
			this.state.status = "completed"
			this.emitEvent({ type: "changes_applied", message: "Changes applied successfully" })
			return false
		}

		return false
	}

	/**
	 * Process all TODOs with parallel worker execution
	 */
	private async processTodos(context: NodeExecutionContext): Promise<void> {
		const todos = this.state.todoList?.todos ?? []
		const maxConcurrent = this.options.config.maxConcurrentTodos

		// Create limiter for concurrent TODO processing
		const todoLimit = pLimit(maxConcurrent)

		// Filter which TODOs to process (for retries, only redo specified ones)
		const todosToProcess = this.state.orchestratorFeedback?.redoTodoIds.length
			? todos.filter((t) => this.state.orchestratorFeedback!.redoTodoIds.includes(t.id))
			: todos

		// Process TODOs with concurrency limit
		const processingPromises = todosToProcess.map((todo) => todoLimit(() => this.processSingleTodo(todo, context)))

		const results = await Promise.all(processingPromises)

		// Update state with results
		for (const result of results) {
			const existingIndex = this.state.todoResults.findIndex((r) => r.todoId === result.todoId)
			if (existingIndex >= 0) {
				this.state.todoResults[existingIndex] = result
			} else {
				this.state.todoResults.push(result)
			}
		}

		// Check if all TODOs completed successfully
		const allCompleted = this.state.todoResults.every((r) => r.status === "completed")
		if (allCompleted) {
			this.state.status = "final_verification"
		} else {
			// Some TODOs failed
			this.state.status = "failed"
		}
	}

	/**
	 * Process a single TODO item
	 */
	private async processSingleTodo(todo: TodoItem, context: NodeExecutionContext): Promise<TodoProcessingResult> {
		this.emitEvent({ type: "todo_started", todoId: todo.id, message: `Processing TODO: ${todo.title}` })

		try {
			// Run Worker A and Worker B in parallel
			const [workerAResult, workerBResult] = await Promise.all([
				this.executeWorkerPipeline("WorkerA", todo, context),
				this.executeWorkerPipeline("WorkerB", todo, context),
			])

			// Check if at least one worker succeeded
			if (!workerAResult.candidate && !workerBResult.candidate) {
				throw new Error("Both workers failed to produce candidates")
			}

			// Run Picker to choose best result
			this.emitEvent({ type: "picker_started", todoId: todo.id, message: "Running Picker" })

			const pickerResult = await this.pickerAgent.execute(
				{
					todo,
					workerResults: [workerAResult, workerBResult].filter((r) => r.candidate !== undefined),
					taskSpec: this.state.intakeOutput!,
				},
				context,
			)

			if (!pickerResult.success || !pickerResult.data) {
				throw new Error(pickerResult.error ?? "Picker failed")
			}

			this.emitEvent({ type: "picker_completed", todoId: todo.id, message: "Picker completed", data: pickerResult.data })
			this.emitEvent({ type: "todo_completed", todoId: todo.id, message: `TODO completed: ${todo.title}` })

			return {
				todoId: todo.id,
				workerResults: [
					{
						source: "WorkerA",
						candidate: workerAResult.candidate,
						normalizedCandidate: workerAResult.normalizedCandidate,
						verifierReports: workerAResult.verifierReports,
						error: workerAResult.error,
					},
					{
						source: "WorkerB",
						candidate: workerBResult.candidate,
						normalizedCandidate: workerBResult.normalizedCandidate,
						verifierReports: workerBResult.verifierReports,
						error: workerBResult.error,
					},
				],
				pickerOutput: pickerResult.data,
				status: "completed",
			}
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error)
			this.emitEvent({ type: "todo_failed", todoId: todo.id, message: errorMessage })

			return {
				todoId: todo.id,
				workerResults: [],
				status: "failed",
				error: errorMessage,
			}
		}
	}

	/**
	 * Execute the full worker pipeline: Worker -> Normalizer -> Verifiers
	 */
	private async executeWorkerPipeline(
		source: CandidateSource,
		todo: TodoItem,
		context: NodeExecutionContext,
	): Promise<WorkerExecutionResult> {
		const workerAgent = source === "WorkerA" ? this.workerAgentA : this.workerAgentB
		const normalizerAgent = source === "WorkerA" ? this.normalizerAgentA : this.normalizerAgentB

		try {
			// Step 1: Run Worker
			this.emitEvent({ type: "worker_started", todoId: todo.id, workerSource: source, message: `${source} started` })

			const workerResult = await workerAgent.execute(
				{
					todo,
					taskSpec: this.state.intakeOutput!,
					workspaceRoot: this.options.workspaceRoot,
				},
				context,
			)

			if (!workerResult.success || !workerResult.data) {
				throw new Error(workerResult.error ?? `${source} failed`)
			}

			this.emitEvent({
				type: "worker_completed",
				todoId: todo.id,
				workerSource: source,
				message: `${source} completed`,
				data: workerResult.data,
			})

			// Step 2: Run Output Normalizer
			this.emitEvent({
				type: "normalizer_started",
				todoId: todo.id,
				workerSource: source,
				message: `${source} output normalization started`,
			})

			const normalizerResult = await normalizerAgent.execute(workerResult.data, context)

			if (!normalizerResult.success || !normalizerResult.data) {
				throw new Error(normalizerResult.error ?? `${source} normalizer failed`)
			}

			this.emitEvent({
				type: "normalizer_completed",
				todoId: todo.id,
				workerSource: source,
				message: `${source} output normalization completed`,
			})

			// Step 3: Run both Verifiers in parallel
			this.emitEvent({
				type: "verifier_started",
				todoId: todo.id,
				workerSource: source,
				message: `Verifiers started for ${source}`,
			})

			const [verifier1Result, verifier2Result] = await Promise.all([
				this.verifierAgent1.execute(
					{ candidate: normalizerResult.data, todo, taskSpec: this.state.intakeOutput! },
					context,
				),
				this.verifierAgent2.execute(
					{ candidate: normalizerResult.data, todo, taskSpec: this.state.intakeOutput! },
					context,
				),
			])

			const verifierReports = [
				...(verifier1Result.success && verifier1Result.data ? [verifier1Result.data] : []),
				...(verifier2Result.success && verifier2Result.data ? [verifier2Result.data] : []),
			]

			this.emitEvent({
				type: "verifier_completed",
				todoId: todo.id,
				workerSource: source,
				message: `Verifiers completed for ${source}`,
				data: verifierReports,
			})

			return {
				source,
				candidate: workerResult.data,
				normalizedCandidate: normalizerResult.data,
				verifierReports,
			}
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error)
			this.emitEvent({ type: "worker_failed", todoId: todo.id, workerSource: source, message: errorMessage })

			return {
				source,
				error: errorMessage,
				verifierReports: [],
			}
		}
	}

	/**
	 * Combine all chosen diffs from picker outputs
	 */
	private combineDiffs(): string {
		const diffs: string[] = []

		for (const todoResult of this.state.todoResults) {
			if (todoResult.pickerOutput?.chosen.finalDiff) {
				diffs.push(todoResult.pickerOutput.chosen.finalDiff)
			}
		}

		return diffs.join("\n\n")
	}

	/**
	 * Extract hints from TODO results for retry feedback
	 */
	private extractHintsFromTodoResults(): string[] {
		const hints: string[] = []

		for (const todoResult of this.state.todoResults) {
			for (const workerResult of todoResult.workerResults) {
				for (const report of workerResult.verifierReports ?? []) {
					hints.push(...report.notes)
				}
			}
		}

		return hints
	}

	/**
	 * Create execution context for agents
	 */
	private createContext(): NodeExecutionContext {
		return {
			taskId: this.state.taskId,
			workflowState: this.state,
			config: this.options.config,
			abortSignal: this.abortController.signal,
			emitEvent: (event) => this.emitEvent(event),
			log: (message, data) => this.log(message, data),
		}
	}

	/**
	 * Emit a workflow event
	 */
	private emitEvent(event: Omit<WorkflowEvent, "timestamp" | "taskId">): void {
		const fullEvent: WorkflowEvent = {
			...event,
			timestamp: Date.now(),
			taskId: this.state.taskId,
		}

		this.events.push(fullEvent)
		this.state.updatedAt = Date.now()
		this.options.onEvent?.(fullEvent)
	}

	/**
	 * Log a message
	 */
	private log(message: string, data?: unknown): void {
		this.emitEvent({ type: "log", message, data })
	}

	/**
	 * Abort the workflow
	 */
	abort(): void {
		this.abortController.abort()
		this.options.onAbort?.()
	}

	/**
	 * Get current workflow state
	 */
	getState(): WorkflowState {
		return this.state
	}

	/**
	 * Get all events
	 */
	getEvents(): WorkflowEvent[] {
		return this.events
	}
}
