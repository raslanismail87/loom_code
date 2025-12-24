import { ApiProvider, ModelInfo } from "@shared/api"

export type LoomCodeNodeStatus = "pending" | "running" | "completed" | "failed" | "skipped"

export interface LoomCodeModelConfig {
	provider: ApiProvider
	modelId?: string
	modelInfo?: ModelInfo
}

export interface LoomCodePickerWeights {
	requirementFit: number
	patchQuality: number
	safetySecurity: number
	maintainability: number
}

export interface LoomCodeWorkflowConfig {
	taskIntake: LoomCodeModelConfig
	orchestrator: LoomCodeModelConfig
	todoSplitter: LoomCodeModelConfig
	workerA: LoomCodeModelConfig
	workerB: LoomCodeModelConfig
	workerAOutput: LoomCodeModelConfig
	workerBOutput: LoomCodeModelConfig
	verifier1: LoomCodeModelConfig
	verifier2: LoomCodeModelConfig
	picker: LoomCodeModelConfig
	finalVerifier: LoomCodeModelConfig
	maxRetries: number
	maxConcurrentTodos: number
	maxConcurrentWorkersPerTodo: number
	perProviderConcurrency: Record<string, number>
	perNodeTimeoutMs: Record<string, number>
	pickerWeights: LoomCodePickerWeights
}

export interface LoomCodeVerifierScore {
	validity: { buildsLikely: boolean; testsSuggested: string[]; risks: string[] }
	patchQuality: number
	requirementFit: number
	safetySecurity: number
	maintainability: number
	blockers: string[]
	notes: string[]
}

export interface LoomCodeCandidateSummary {
	source: "WorkerA" | "WorkerB"
	summary: string
	confidence: number
	diffSize: number
}

export interface LoomCodePickerDecisionSummary {
	chosen: {
		candidateSource: "WorkerA" | "WorkerB"
		rationale: string
	}
	rejected: Array<{ candidateSource: "WorkerA" | "WorkerB"; reason: string }>
}

export interface LoomCodeTodoWorkflowState {
	id: string
	title: string
	status: LoomCodeNodeStatus
	nodes: {
		workerA: LoomCodeNodeStatus
		workerB: LoomCodeNodeStatus
		workerAOutput: LoomCodeNodeStatus
		workerBOutput: LoomCodeNodeStatus
		verifier1: LoomCodeNodeStatus
		verifier2: LoomCodeNodeStatus
		picker: LoomCodeNodeStatus
	}
	candidates?: LoomCodeCandidateSummary[]
	verifierScores?: Record<"WorkerA" | "WorkerB", LoomCodeVerifierScore[]>
	pickerDecision?: LoomCodePickerDecisionSummary
}

export interface LoomCodeFinalVerifierState {
	pass: boolean
	reasons: string[]
	redoTodoIds: string[]
}

export interface LoomCodeWorkflowState {
	phase: string
	retryCount: number
	maxRetries: number
	todos: LoomCodeTodoWorkflowState[]
	finalVerifier?: LoomCodeFinalVerifierState
	lastUpdatedAt: string
}
