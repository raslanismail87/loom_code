/**
 * LoomCode Workflow Schema Tests
 *
 * Tests for Zod schema validation.
 */

import { describe, expect, it } from "vitest"
import {
	FinalVerifierOutputSchema,
	PickerOutputSchema,
	TaskIntakeOutputSchema,
	TodoListSchema,
	VerifierOutputSchema,
	validateWithSchema,
	WorkerCandidateSchema,
} from "../schemas"

describe("TaskIntakeOutputSchema", () => {
	it("should validate correct task intake output", () => {
		const valid = {
			spec: "Add a dark mode toggle to the settings page",
			constraints: ["Must use existing CSS variables", "Must not break tests"],
			successCriteria: ["Toggle is visible", "Theme persists"],
			nonGoals: ["Full redesign"],
		}

		const result = TaskIntakeOutputSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})

	it("should reject invalid task intake output", () => {
		const invalid = {
			spec: "Add feature",
			// missing constraints
		}

		const result = TaskIntakeOutputSchema.safeParse(invalid)
		expect(result.success).toBe(false)
	})

	it("should accept empty arrays", () => {
		const valid = {
			spec: "Simple task",
			constraints: [],
			successCriteria: [],
			nonGoals: [],
		}

		const result = TaskIntakeOutputSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})
})

describe("TodoListSchema", () => {
	it("should validate correct todo list", () => {
		const valid = {
			todos: [
				{
					id: "todo-1",
					title: "Create theme context",
					acceptanceChecks: ["ThemeContext exists", "Default is light mode"],
				},
				{
					id: "todo-2",
					title: "Add toggle component",
					acceptanceChecks: ["Toggle visible", "Toggle works"],
				},
			],
		}

		const result = TodoListSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})

	it("should reject empty todo list", () => {
		const invalid = {
			todos: [],
		}

		const result = TodoListSchema.safeParse(invalid)
		expect(result.success).toBe(false)
	})

	it("should reject todo without id", () => {
		const invalid = {
			todos: [
				{
					title: "Missing ID",
					acceptanceChecks: ["Check"],
				},
			],
		}

		const result = TodoListSchema.safeParse(invalid)
		expect(result.success).toBe(false)
	})
})

describe("WorkerCandidateSchema", () => {
	it("should validate correct worker candidate", () => {
		const valid = {
			summary: "Added dark mode toggle with localStorage persistence",
			unifiedDiff: "--- a/src/App.tsx\n+++ b/src/App.tsx\n@@ -1,5 +1,6 @@\n+import { ThemeContext } from './theme';",
			touchedFiles: ["src/App.tsx", "src/theme.ts"],
			validationSteps: ["Run npm test", "Check toggle in UI"],
			confidence: 0.85,
			assumptions: ["Using React context"],
			risks: ["May conflict with existing theming"],
		}

		const result = WorkerCandidateSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})

	it("should reject confidence out of range", () => {
		const invalid = {
			summary: "Change",
			unifiedDiff: "diff",
			touchedFiles: ["file.ts"],
			validationSteps: ["test"],
			confidence: 1.5, // Out of range
		}

		const result = WorkerCandidateSchema.safeParse(invalid)
		expect(result.success).toBe(false)
	})

	it("should accept optional fields as undefined", () => {
		const valid = {
			summary: "Simple change",
			unifiedDiff: "--- a/file.ts\n+++ b/file.ts",
			touchedFiles: ["file.ts"],
			validationSteps: ["Verify"],
			confidence: 0.9,
		}

		const result = WorkerCandidateSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})
})

describe("VerifierOutputSchema", () => {
	it("should validate correct verifier output", () => {
		const valid = {
			validity: {
				buildsLikely: true,
				testsSuggested: ["npm test", "npm run e2e"],
				risks: ["Potential performance impact"],
			},
			patchQuality: 8,
			requirementFit: 9,
			safetySecurity: 7,
			maintainability: 8,
			blockers: [],
			notes: ["Consider adding more tests"],
		}

		const result = VerifierOutputSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})

	it("should reject scores out of range", () => {
		const invalid = {
			validity: {
				buildsLikely: true,
				testsSuggested: [],
				risks: [],
			},
			patchQuality: 11, // Out of range
			requirementFit: 8,
			safetySecurity: 8,
			maintainability: 8,
			blockers: [],
			notes: [],
		}

		const result = VerifierOutputSchema.safeParse(invalid)
		expect(result.success).toBe(false)
	})
})

describe("PickerOutputSchema", () => {
	it("should validate correct picker output", () => {
		const valid = {
			chosen: {
				candidateSource: "WorkerA",
				finalDiff: "--- a/file.ts\n+++ b/file.ts",
				rationale: "WorkerA had higher scores and fewer blockers",
			},
			rejected: [
				{
					candidateSource: "WorkerB",
					reason: "Lower patch quality score",
				},
			],
		}

		const result = PickerOutputSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})

	it("should reject invalid candidate source", () => {
		const invalid = {
			chosen: {
				candidateSource: "WorkerC", // Invalid
				finalDiff: "diff",
				rationale: "reason",
			},
			rejected: [],
		}

		const result = PickerOutputSchema.safeParse(invalid)
		expect(result.success).toBe(false)
	})
})

describe("FinalVerifierOutputSchema", () => {
	it("should validate passing final verification", () => {
		const valid = {
			pass: true,
			reasons: ["All success criteria met", "No blockers remaining"],
			redoTodoIds: [],
		}

		const result = FinalVerifierOutputSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})

	it("should validate failing final verification", () => {
		const valid = {
			pass: false,
			reasons: ["Missing test coverage", "Potential security issue"],
			redoTodoIds: ["todo-2", "todo-3"],
		}

		const result = FinalVerifierOutputSchema.safeParse(valid)
		expect(result.success).toBe(true)
	})
})

describe("validateWithSchema helper", () => {
	it("should return success with valid data", () => {
		const result = validateWithSchema(
			TaskIntakeOutputSchema,
			{
				spec: "Test",
				constraints: [],
				successCriteria: [],
				nonGoals: [],
			},
			"test",
		)

		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.spec).toBe("Test")
		}
	})

	it("should return error message with invalid data", () => {
		const result = validateWithSchema(TaskIntakeOutputSchema, { spec: "Test" }, "test")

		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error).toContain("Schema validation failed")
		}
	})
})
