/**
 * LoomCode Final Verifier Agent
 *
 * Performs final verification of all chosen candidates as a whole.
 * Determines if the combined solution passes or fails.
 * On failure, identifies which TODOs need to be redone.
 */

import { WorkflowNodeType } from "../config/types"
import { NodeExecutionContext, NodeResult } from "../runner/types"
import { FinalVerifierOutput, FinalVerifierOutputSchema, TaskIntakeOutput, TodoProcessingResult } from "../schemas"
import { BaseAgent } from "./BaseAgent"

export interface FinalVerifierInput {
	taskSpec: TaskIntakeOutput
	todoResults: TodoProcessingResult[]
}

export class FinalVerifierAgent extends BaseAgent<FinalVerifierInput, FinalVerifierOutput> {
	protected nodeType = WorkflowNodeType.FINAL_VERIFIER
	protected outputSchema = FinalVerifierOutputSchema

	async execute(input: FinalVerifierInput, context: NodeExecutionContext): Promise<NodeResult<FinalVerifierOutput>> {
		context.log("FinalVerifierAgent: Performing final verification of all changes")

		// Check if all TODOs completed successfully
		const failedTodos = input.todoResults.filter((r) => r.status === "failed")
		if (failedTodos.length > 0) {
			context.log(`FinalVerifierAgent: ${failedTodos.length} TODO(s) failed during processing`)
			return {
				success: true,
				data: {
					pass: false,
					reasons: failedTodos.map((t) => `TODO ${t.todoId} failed: ${t.error ?? "Unknown error"}`),
					redoTodoIds: failedTodos.map((t) => t.todoId),
				},
			}
		}

		// Check for any unresolved blockers
		const todosWithBlockers = input.todoResults.filter((r) => {
			const allBlockers = r.workerResults.flatMap((w) => w.verifierReports?.flatMap((v) => v.blockers) ?? [])
			return allBlockers.length > 0
		})

		if (todosWithBlockers.length > 0) {
			context.log(`FinalVerifierAgent: ${todosWithBlockers.length} TODO(s) have unresolved blockers`)
		}

		// Run LLM-based final verification
		return this.callAndParse(input, context)
	}

	protected buildSystemPrompt(_input: FinalVerifierInput, _context: NodeExecutionContext): string {
		return `You are the Final Verifier in the LoomCode multi-agent workflow system.

Your role is to perform a holistic review of ALL changes made across all TODOs and determine if the overall solution should pass or fail.

You must output ONLY valid JSON matching this exact schema:

{
  "pass": "boolean - true if overall solution is acceptable, false if needs rework",
  "reasons": ["array of strings - Reasons for the pass/fail decision"],
  "redoTodoIds": ["array of strings - IDs of TODOs that need to be redone (empty if pass)"]
}

Pass criteria:
1. All success criteria from the task spec are met
2. No critical blockers remain unresolved
3. Changes don't introduce regressions or conflicts
4. Combined changes work together coherently
5. No security vulnerabilities introduced

Fail criteria (return pass=false if ANY apply):
1. Success criteria not met
2. Critical blockers remain
3. Changes conflict with each other
4. Combined solution is incomplete
5. Security or safety issues identified

When failing:
- Be specific about which TODOs need to be redone
- Provide actionable feedback in reasons
- Only mark TODOs for redo if they actually need changes

When passing:
- Confirm all success criteria are addressed
- Note any minor issues that don't block acceptance
- redoTodoIds should be empty

Output ONLY the JSON. No explanations.`
	}

	protected buildUserPrompt(input: FinalVerifierInput, _context: NodeExecutionContext): string {
		// Build summary of all TODO results
		const todoSummaries = input.todoResults
			.map((r) => {
				const chosen = r.pickerOutput?.chosen
				const allBlockers = r.workerResults.flatMap((w) => w.verifierReports?.flatMap((v) => v.blockers) ?? [])
				const allNotes = r.workerResults.flatMap((w) => w.verifierReports?.flatMap((v) => v.notes) ?? [])

				return `
TODO ${r.todoId}:
- Status: ${r.status}
- Chosen: ${chosen?.candidateSource ?? "N/A"}
- Rationale: ${chosen?.rationale ?? "N/A"}
- Blockers: ${allBlockers.length > 0 ? allBlockers.join("; ") : "None"}
- Notes: ${allNotes.slice(0, 3).join("; ") || "None"}
${r.error ? `- Error: ${r.error}` : ""}

Diff:
\`\`\`diff
${chosen?.finalDiff ?? "No diff available"}
\`\`\`
`
			})
			.join("\n---\n")

		return `Perform final verification of the following solution:

TASK SPECIFICATION:
${input.taskSpec.spec}

SUCCESS CRITERIA:
${input.taskSpec.successCriteria.map((c) => `- ${c}`).join("\n")}

CONSTRAINTS:
${input.taskSpec.constraints.map((c) => `- ${c}`).join("\n")}

TODO RESULTS:
${todoSummaries}

Verify that all changes together form a complete, working solution that meets the success criteria.
Output ONLY the JSON verification result.`
	}
}
