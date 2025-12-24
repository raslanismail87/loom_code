/**
 * LoomCode Workflow State Types for UI
 *
 * Mirrors the backend workflow state types for use in the webview.
 */

export type WorkflowStatus =
	| "intake"
	| "orchestrating"
	| "processing_todos"
	| "final_verification"
	| "awaiting_approval"
	| "applying"
	| "completed"
	| "failed"
	| "retrying"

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

export type CandidateSource = "WorkerA" | "WorkerB"

export interface WorkflowEvent {
	type: WorkflowEventType
	timestamp: number
	taskId: string
	nodeType?: string
	todoId?: string
	workerSource?: CandidateSource
	message: string
	data?: unknown
}

export interface TodoItem {
	id: string
	title: string
	acceptanceChecks: string[]
}

export interface VerifierOutput {
	validity: {
		buildsLikely: boolean
		testsSuggested: string[]
		risks: string[]
	}
	patchQuality: number
	requirementFit: number
	safetySecurity: number
	maintainability: number
	blockers: string[]
	notes: string[]
}

export interface WorkerCandidate {
	summary: string
	unifiedDiff: string
	touchedFiles: string[]
	validationSteps: string[]
	confidence: number
	assumptions?: string[]
	risks?: string[]
}

export interface WorkerResult {
	source: CandidateSource
	candidate?: WorkerCandidate
	normalizedCandidate?: WorkerCandidate
	verifierReports?: VerifierOutput[]
	error?: string
}

export interface PickerOutput {
	chosen: {
		candidateSource: CandidateSource
		finalDiff: string
		rationale: string
	}
	rejected: Array<{
		candidateSource: CandidateSource
		reason: string
	}>
}

export interface TodoResult {
	todoId: string
	workerResults: WorkerResult[]
	pickerOutput?: PickerOutput
	status: "pending" | "in_progress" | "completed" | "failed"
	error?: string
}

export interface TaskIntakeOutput {
	spec: string
	constraints: string[]
	successCriteria: string[]
	nonGoals: string[]
}

export interface WorkflowStateUI {
	taskId: string
	status: WorkflowStatus
	retryCount: number
	maxRetries: number
	originalTask: string
	intakeOutput?: TaskIntakeOutput
	todoList?: { todos: TodoItem[] }
	todoResults: TodoResult[]
	currentTodoIndex: number
	combinedDiff?: string
	startedAt: number
	updatedAt: number
}

// Status helpers
export function getStatusLabel(status: WorkflowStatus): string {
	const labels: Record<WorkflowStatus, string> = {
		intake: "Analyzing Task",
		orchestrating: "Planning",
		processing_todos: "Implementing",
		final_verification: "Verifying",
		awaiting_approval: "Awaiting Approval",
		applying: "Applying Changes",
		completed: "Completed",
		failed: "Failed",
		retrying: "Retrying",
	}
	return labels[status] || status
}

export function getStatusIcon(status: WorkflowStatus): string {
	const icons: Record<WorkflowStatus, string> = {
		intake: "search",
		orchestrating: "list-ordered",
		processing_todos: "code",
		final_verification: "check-circle",
		awaiting_approval: "question",
		applying: "arrow-right",
		completed: "check",
		failed: "x",
		retrying: "refresh",
	}
	return icons[status] || "circle"
}

export function isWorkflowInProgress(status: WorkflowStatus): boolean {
	return !["completed", "failed"].includes(status)
}
