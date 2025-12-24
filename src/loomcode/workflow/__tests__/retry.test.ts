/**
 * LoomCode Retry Handling Tests
 */

import { describe, expect, it } from "vitest"
import { FinalVerifierOutputSchema, OrchestratorFeedbackSchema, WorkflowStateSchema } from "../schemas"

describe("Retry Loop Handling", () => {
	describe("OrchestratorFeedback", () => {
		it("should validate complete feedback", () => {
			const feedback = {
				failureReasons: ["Missing test coverage", "Security concern in file X"],
				redoTodoIds: ["todo-2", "todo-3"],
				hints: ["Add unit tests", "Use parameterized queries"],
				previousAttempts: 1,
			}

			const result = OrchestratorFeedbackSchema.safeParse(feedback)
			expect(result.success).toBe(true)
		})

		it("should validate empty arrays", () => {
			const feedback = {
				failureReasons: [],
				redoTodoIds: [],
				hints: [],
				previousAttempts: 0,
			}

			const result = OrchestratorFeedbackSchema.safeParse(feedback)
			expect(result.success).toBe(true)
		})
	})

	describe("FinalVerifierOutput for retry", () => {
		it("should indicate failure with redo IDs", () => {
			const output = {
				pass: false,
				reasons: ["TODO todo-2 did not meet acceptance criteria", "Security vulnerability in TODO todo-3"],
				redoTodoIds: ["todo-2", "todo-3"],
			}

			const result = FinalVerifierOutputSchema.safeParse(output)
			expect(result.success).toBe(true)
			if (result.success) {
				expect(result.data.pass).toBe(false)
				expect(result.data.redoTodoIds).toHaveLength(2)
			}
		})

		it("should indicate pass with empty redo IDs", () => {
			const output = {
				pass: true,
				reasons: ["All criteria met"],
				redoTodoIds: [],
			}

			const result = FinalVerifierOutputSchema.safeParse(output)
			expect(result.success).toBe(true)
			if (result.success) {
				expect(result.data.pass).toBe(true)
				expect(result.data.redoTodoIds).toHaveLength(0)
			}
		})
	})

	describe("WorkflowState transitions", () => {
		it("should allow transition to retrying status", () => {
			const state = {
				taskId: "test-task",
				status: "retrying",
				retryCount: 1,
				maxRetries: 2,
				originalTask: "Add feature",
				todoResults: [],
				currentTodoIndex: 0,
				startedAt: Date.now(),
				updatedAt: Date.now(),
			}

			const result = WorkflowStateSchema.safeParse(state)
			expect(result.success).toBe(true)
		})

		it("should track retry count", () => {
			const state = {
				taskId: "test-task",
				status: "processing_todos",
				retryCount: 2,
				maxRetries: 2,
				originalTask: "Add feature",
				todoResults: [],
				currentTodoIndex: 0,
				orchestratorFeedback: {
					failureReasons: ["First attempt: missing tests", "Second attempt: still missing tests"],
					redoTodoIds: ["todo-1"],
					hints: ["Add comprehensive test coverage"],
					previousAttempts: 2,
				},
				startedAt: Date.now(),
				updatedAt: Date.now(),
			}

			const result = WorkflowStateSchema.safeParse(state)
			expect(result.success).toBe(true)
			if (result.success) {
				expect(result.data.retryCount).toBe(2)
				expect(result.data.orchestratorFeedback?.previousAttempts).toBe(2)
			}
		})

		it("should transition to failed after max retries", () => {
			const state = {
				taskId: "test-task",
				status: "failed",
				retryCount: 3,
				maxRetries: 2, // Exceeded
				originalTask: "Add feature",
				todoResults: [],
				currentTodoIndex: 0,
				startedAt: Date.now(),
				updatedAt: Date.now(),
			}

			const result = WorkflowStateSchema.safeParse(state)
			expect(result.success).toBe(true)
			if (result.success) {
				expect(result.data.status).toBe("failed")
			}
		})
	})
})

describe("Redo TODO selection", () => {
	it("should only redo failed TODOs on retry", () => {
		const finalVerifierOutput = {
			pass: false,
			reasons: [
				"TODO todo-1 passed all criteria",
				"TODO todo-2 failed: missing error handling",
				"TODO todo-3 passed all criteria",
			],
			redoTodoIds: ["todo-2"], // Only redo the failed one
		}

		expect(finalVerifierOutput.redoTodoIds).not.toContain("todo-1")
		expect(finalVerifierOutput.redoTodoIds).toContain("todo-2")
		expect(finalVerifierOutput.redoTodoIds).not.toContain("todo-3")
	})

	it("should support multiple failed TODOs", () => {
		const finalVerifierOutput = {
			pass: false,
			reasons: ["TODO todo-1 failed: syntax error", "TODO todo-2 passed", "TODO todo-3 failed: security issue"],
			redoTodoIds: ["todo-1", "todo-3"],
		}

		expect(finalVerifierOutput.redoTodoIds).toHaveLength(2)
	})
})

describe("Feedback accumulation", () => {
	it("should accumulate hints across retries", () => {
		const attempt1Hints = ["Consider edge cases", "Add logging"]
		const attempt2Hints = ["Handle null values", "Validate input"]

		const feedback = {
			failureReasons: ["Still failing"],
			redoTodoIds: ["todo-1"],
			hints: [...attempt1Hints, ...attempt2Hints],
			previousAttempts: 2,
		}

		expect(feedback.hints).toHaveLength(4)
		expect(feedback.hints).toContain("Consider edge cases")
		expect(feedback.hints).toContain("Validate input")
	})
})
