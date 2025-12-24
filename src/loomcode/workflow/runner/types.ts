/**
 * LoomCode Workflow Runner Types
 *
 * Type definitions for the workflow execution engine.
 */

import { WorkflowConfig, WorkflowNodeType } from "../config/types"
import {
	CandidateSource,
	FinalVerifierOutput,
	PickerOutput,
	TaskIntakeOutput,
	TodoItem,
	TodoList,
	VerifierOutput,
	WorkerCandidate,
	WorkflowState,
} from "../schemas"

// ============================================================================
// Event Types
// ============================================================================

export type WorkflowEventType =
	| "workflow_started"
	| "workflow_completed"
	| "workflow_failed"
	| "workflow_retrying"
	| "node_started"
	| "node_completed"
	| "node_failed"
	| "todo_started"
	| "todo_completed"
	| "todo_failed"
	| "worker_started"
	| "worker_completed"
	| "worker_failed"
	| "normalizer_started"
	| "normalizer_completed"
	| "normalizer_failed"
	| "verifier_started"
	| "verifier_completed"
	| "verifier_failed"
	| "picker_started"
	| "picker_completed"
	| "picker_failed"
	| "final_verifier_started"
	| "final_verifier_completed"
	| "final_verifier_failed"
	| "awaiting_approval"
	| "approval_received"
	| "applying_changes"
	| "changes_applied"
	| "log"

export interface WorkflowEvent {
	type: WorkflowEventType
	timestamp: number
	taskId: string
	nodeType?: WorkflowNodeType
	todoId?: string
	workerSource?: CandidateSource
	message: string
	data?: unknown
}

// ============================================================================
// Node Execution Context
// ============================================================================

export interface NodeExecutionContext {
	taskId: string
	workflowState: WorkflowState
	config: WorkflowConfig
	abortSignal: AbortSignal
	emitEvent: (event: Omit<WorkflowEvent, "timestamp" | "taskId">) => void
	log: (message: string, data?: unknown) => void
}

// ============================================================================
// Node Result Types
// ============================================================================

export interface NodeResult<T> {
	success: boolean
	data?: T
	error?: string
	wasRepaired?: boolean
}

export type TaskIntakeResult = NodeResult<TaskIntakeOutput>
export type OrchestratorResult = NodeResult<TodoList>
export type WorkerResult = NodeResult<WorkerCandidate>
export type NormalizerResult = NodeResult<WorkerCandidate>
export type VerifierResult = NodeResult<VerifierOutput>
export type PickerResult = NodeResult<PickerOutput>
export type FinalVerifierResult = NodeResult<FinalVerifierOutput>

// ============================================================================
// Node Handler Interface
// ============================================================================

export interface NodeHandler<TInput, TOutput> {
	nodeType: WorkflowNodeType
	execute(input: TInput, context: NodeExecutionContext): Promise<NodeResult<TOutput>>
}

// ============================================================================
// Workflow Execution Options
// ============================================================================

export interface WorkflowExecutionOptions {
	taskId: string
	task: string
	config: WorkflowConfig
	workspaceRoot: string
	onEvent?: (event: WorkflowEvent) => void
	onApprovalRequired?: (combinedDiff: string, state: WorkflowState) => Promise<boolean>
	onAbort?: () => void
}

// ============================================================================
// Workflow Execution Result
// ============================================================================

export interface WorkflowExecutionResult {
	success: boolean
	state: WorkflowState
	combinedDiff?: string
	appliedFiles?: string[]
	error?: string
	events: WorkflowEvent[]
}

// ============================================================================
// Worker Execution Result (for parallel execution)
// ============================================================================

export interface WorkerExecutionResult {
	source: CandidateSource
	candidate?: WorkerCandidate
	normalizedCandidate?: WorkerCandidate
	verifierReports: VerifierOutput[]
	error?: string
}

// ============================================================================
// TODO Processing State
// ============================================================================

export interface TodoProcessingState {
	todoId: string
	todo: TodoItem
	workerResults: WorkerExecutionResult[]
	pickerOutput?: PickerOutput
	status: "pending" | "in_progress" | "completed" | "failed"
	error?: string
}

// ============================================================================
// Diff Application Types
// ============================================================================

export interface DiffApplication {
	filePath: string
	originalContent: string
	newContent: string
	diff: string
}

export interface DiffApplicationResult {
	success: boolean
	appliedFiles: string[]
	failedFiles: { path: string; error: string }[]
}

// ============================================================================
// Provider Call Options
// ============================================================================

export interface ProviderCallOptions {
	provider: string
	modelId: string
	systemPrompt: string
	userPrompt: string
	maxTokens?: number
	temperature?: number
	timeoutMs?: number
	abortSignal?: AbortSignal
}

export interface ProviderCallResult {
	success: boolean
	content?: string
	error?: string
	usage?: {
		inputTokens: number
		outputTokens: number
	}
}
