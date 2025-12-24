import { z } from "zod"

export const taskIntakeSchema = z.object({
	spec: z.string(),
	constraints: z.array(z.string()),
	successCriteria: z.array(z.string()),
	nonGoals: z.array(z.string()),
})

export const orchestratorSchema = z.object({
	strategy: z.string(),
	todoHints: z.array(z.string()),
})

export const todoListSchema = z.object({
	todos: z.array(
		z.object({
			id: z.string(),
			title: z.string(),
			acceptanceChecks: z.array(z.string()),
		}),
	),
})

export const workerCandidateSchema = z.object({
	summary: z.string(),
	unifiedDiff: z.string(),
	touchedFiles: z.array(z.string()),
	validationSteps: z.array(z.string()),
	confidence: z.number().min(0).max(1),
	assumptions: z.array(z.string()).optional(),
	risks: z.array(z.string()).optional(),
})

export const verifierSchema = z.object({
	validity: z.object({
		buildsLikely: z.boolean(),
		testsSuggested: z.array(z.string()),
		risks: z.array(z.string()),
	}),
	patchQuality: z.number().min(0).max(10),
	requirementFit: z.number().min(0).max(10),
	safetySecurity: z.number().min(0).max(10),
	maintainability: z.number().min(0).max(10),
	blockers: z.array(z.string()),
	notes: z.array(z.string()),
})

export const pickerSchema = z.object({
	chosen: z.object({
		candidateSource: z.enum(["WorkerA", "WorkerB"]),
		finalDiff: z.string(),
		rationale: z.string(),
	}),
	rejected: z.array(
		z.object({
			candidateSource: z.enum(["WorkerA", "WorkerB"]),
			reason: z.string(),
		}),
	),
})

export const finalVerifierSchema = z.object({
	pass: z.boolean(),
	reasons: z.array(z.string()),
	redoTodoIds: z.array(z.string()),
})

export type TaskIntake = z.infer<typeof taskIntakeSchema>
export type OrchestratorOutput = z.infer<typeof orchestratorSchema>
export type TodoList = z.infer<typeof todoListSchema>
export type WorkerCandidate = z.infer<typeof workerCandidateSchema>
export type VerifierReport = z.infer<typeof verifierSchema>
export type PickerDecision = z.infer<typeof pickerSchema>
export type FinalVerifierDecision = z.infer<typeof finalVerifierSchema>
