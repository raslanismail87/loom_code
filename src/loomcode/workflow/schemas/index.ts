/**
 * LoomCode Workflow Schemas
 *
 * Strict Zod schemas for all workflow node data contracts.
 * These enforce type safety at every node boundary.
 */

import { z } from "zod"

// ============================================================================
// Task Intake Output Schema
// ============================================================================

export const TaskIntakeOutputSchema = z.object({
	spec: z.string().describe("The refined task specification"),
	constraints: z.array(z.string()).describe("Constraints that must be followed"),
	successCriteria: z.array(z.string()).describe("Criteria for determining success"),
	nonGoals: z.array(z.string()).describe("Things explicitly not in scope"),
})

export type TaskIntakeOutput = z.infer<typeof TaskIntakeOutputSchema>

// ============================================================================
// TODO List Schema
// ============================================================================

export const TodoItemSchema = z.object({
	id: z.string().describe("Unique identifier for the TODO"),
	title: z.string().describe("Brief title describing the task"),
	acceptanceChecks: z.array(z.string()).describe("Checks to verify completion"),
})

export type TodoItem = z.infer<typeof TodoItemSchema>

export const TodoListSchema = z.object({
	todos: z.array(TodoItemSchema).min(1).describe("List of TODO items to complete"),
})

export type TodoList = z.infer<typeof TodoListSchema>

// ============================================================================
// Worker Candidate Schema
// ============================================================================

export const WorkerCandidateSchema = z.object({
	summary: z.string().describe("Brief summary of the changes made"),
	unifiedDiff: z.string().describe("Unified diff format of all changes"),
	touchedFiles: z.array(z.string()).describe("List of files modified"),
	validationSteps: z.array(z.string()).describe("Steps to validate the changes"),
	confidence: z.number().min(0).max(1).describe("Confidence score 0-1"),
	assumptions: z.array(z.string()).optional().describe("Assumptions made during implementation"),
	risks: z.array(z.string()).optional().describe("Known risks or limitations"),
})

export type WorkerCandidate = z.infer<typeof WorkerCandidateSchema>

// ============================================================================
// Verifier Schema
// ============================================================================

export const VerifierValiditySchema = z.object({
	buildsLikely: z.boolean().describe("Whether the code is likely to build"),
	testsSuggested: z.array(z.string()).describe("Tests that should be run"),
	risks: z.array(z.string()).describe("Identified risks"),
})

export const VerifierOutputSchema = z.object({
	validity: VerifierValiditySchema.describe("Validity assessment"),
	patchQuality: z.number().min(0).max(10).describe("Quality of the patch 0-10"),
	requirementFit: z.number().min(0).max(10).describe("How well it fits requirements 0-10"),
	safetySecurity: z.number().min(0).max(10).describe("Safety and security score 0-10"),
	maintainability: z.number().min(0).max(10).describe("Maintainability score 0-10"),
	blockers: z.array(z.string()).describe("Blocking issues that must be resolved"),
	notes: z.array(z.string()).describe("Additional notes or suggestions"),
})

export type VerifierOutput = z.infer<typeof VerifierOutputSchema>

// ============================================================================
// Picker Output Schema
// ============================================================================

export const CandidateSourceSchema = z.enum(["WorkerA", "WorkerB"])

export type CandidateSource = z.infer<typeof CandidateSourceSchema>

export const RejectedCandidateSchema = z.object({
	candidateSource: CandidateSourceSchema,
	reason: z.string().describe("Reason for rejection"),
})

export const ChosenCandidateSchema = z.object({
	candidateSource: CandidateSourceSchema,
	finalDiff: z.string().describe("The final diff to apply"),
	rationale: z.string().describe("Explanation of why this was chosen"),
})

export const PickerOutputSchema = z.object({
	chosen: ChosenCandidateSchema,
	rejected: z.array(RejectedCandidateSchema),
})

export type PickerOutput = z.infer<typeof PickerOutputSchema>

// ============================================================================
// Final Verifier Schema
// ============================================================================

export const FinalVerifierOutputSchema = z.object({
	pass: z.boolean().describe("Whether the overall result passes verification"),
	reasons: z.array(z.string()).describe("Reasons for the verdict"),
	redoTodoIds: z.array(z.string()).describe("IDs of TODOs that need to be redone"),
})

export type FinalVerifierOutput = z.infer<typeof FinalVerifierOutputSchema>

// ============================================================================
// Orchestrator Feedback Schema (for retry loop)
// ============================================================================

export const OrchestratorFeedbackSchema = z.object({
	failureReasons: z.array(z.string()),
	redoTodoIds: z.array(z.string()),
	hints: z.array(z.string()),
	previousAttempts: z.number(),
})

export type OrchestratorFeedback = z.infer<typeof OrchestratorFeedbackSchema>

// ============================================================================
// Workflow State Schemas
// ============================================================================

export const WorkerResultSchema = z.object({
	source: CandidateSourceSchema,
	candidate: WorkerCandidateSchema,
	normalizedCandidate: WorkerCandidateSchema.optional(),
	verifierReports: z.array(VerifierOutputSchema).optional(),
	error: z.string().optional(),
})

export type WorkerResult = z.infer<typeof WorkerResultSchema>

export const TodoProcessingResultSchema = z.object({
	todoId: z.string(),
	workerResults: z.array(WorkerResultSchema),
	pickerOutput: PickerOutputSchema.optional(),
	status: z.enum(["pending", "in_progress", "completed", "failed"]),
	error: z.string().optional(),
})

export type TodoProcessingResult = z.infer<typeof TodoProcessingResultSchema>

// ============================================================================
// Complete Workflow State
// ============================================================================

export const WorkflowStateSchema = z.object({
	taskId: z.string(),
	status: z.enum([
		"intake",
		"orchestrating",
		"processing_todos",
		"final_verification",
		"awaiting_approval",
		"applying",
		"completed",
		"failed",
		"retrying",
	]),
	retryCount: z.number().default(0),
	maxRetries: z.number().default(2),

	// Intake phase
	originalTask: z.string(),
	intakeOutput: TaskIntakeOutputSchema.optional(),

	// Orchestrator phase
	todoList: TodoListSchema.optional(),

	// Processing phase
	todoResults: z.array(TodoProcessingResultSchema).default([]),
	currentTodoIndex: z.number().default(0),

	// Final verification
	finalVerifierOutput: FinalVerifierOutputSchema.optional(),

	// Retry feedback
	orchestratorFeedback: OrchestratorFeedbackSchema.optional(),

	// Final output
	combinedDiff: z.string().optional(),

	// Metadata
	startedAt: z.number(),
	updatedAt: z.number(),
})

export type WorkflowState = z.infer<typeof WorkflowStateSchema>

// ============================================================================
// JSON Repair Result
// ============================================================================

export const JsonRepairResultSchema = z.object({
	success: z.boolean(),
	data: z.unknown().optional(),
	error: z.string().optional(),
	wasRepaired: z.boolean(),
})

export type JsonRepairResult = z.infer<typeof JsonRepairResultSchema>

// ============================================================================
// Validation Helpers
// ============================================================================

export function validateWithSchema<T>(
	schema: z.ZodSchema<T>,
	data: unknown,
	context: string,
): { success: true; data: T } | { success: false; error: string } {
	const result = schema.safeParse(data)
	if (result.success) {
		return { success: true, data: result.data }
	}
	const errorMessages = result.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join("; ")
	return {
		success: false,
		error: `Schema validation failed for ${context}: ${errorMessages}`,
	}
}

export function getSchemaAsJson<T extends z.ZodTypeAny>(schema: T): string {
	return JSON.stringify(zodToJsonSchema(schema), null, 2)
}

// Simple Zod to JSON Schema conversion for prompts
function zodToJsonSchema(schema: z.ZodTypeAny): object {
	if (schema instanceof z.ZodString) {
		return { type: "string" }
	}
	if (schema instanceof z.ZodNumber) {
		return { type: "number" }
	}
	if (schema instanceof z.ZodBoolean) {
		return { type: "boolean" }
	}
	if (schema instanceof z.ZodArray) {
		return { type: "array", items: zodToJsonSchema(schema.element) }
	}
	if (schema instanceof z.ZodObject) {
		const shape = schema.shape
		const properties: Record<string, object> = {}
		const required: string[] = []
		for (const [key, value] of Object.entries(shape)) {
			properties[key] = zodToJsonSchema(value as z.ZodTypeAny)
			if (!(value instanceof z.ZodOptional)) {
				required.push(key)
			}
		}
		return { type: "object", properties, required }
	}
	if (schema instanceof z.ZodEnum) {
		return { type: "string", enum: schema.options }
	}
	if (schema instanceof z.ZodOptional) {
		return zodToJsonSchema(schema.unwrap())
	}
	if (schema instanceof z.ZodDefault) {
		return zodToJsonSchema(schema.removeDefault())
	}
	return { type: "unknown" }
}
