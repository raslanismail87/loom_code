/**
 * LoomCode Orchestrator Agent
 *
 * Breaks down task specifications into actionable TODO items.
 * Handles retry feedback to refine the TODO list on subsequent attempts.
 */

import { WorkflowNodeType } from "../config/types"
import { NodeExecutionContext, NodeResult } from "../runner/types"
import { OrchestratorFeedback, TaskIntakeOutput, TodoList, TodoListSchema } from "../schemas"
import { BaseAgent } from "./BaseAgent"

export interface OrchestratorInput {
	taskSpec: TaskIntakeOutput
	feedback?: OrchestratorFeedback
	workspaceRoot: string
}

export class OrchestratorAgent extends BaseAgent<OrchestratorInput, TodoList> {
	protected nodeType = WorkflowNodeType.ORCHESTRATOR
	protected outputSchema = TodoListSchema

	async execute(input: OrchestratorInput, context: NodeExecutionContext): Promise<NodeResult<TodoList>> {
		context.log("OrchestratorAgent: Breaking down task into TODOs")

		if (input.feedback) {
			context.log(`OrchestratorAgent: Retry attempt ${input.feedback.previousAttempts}, incorporating feedback`)
		}

		return this.callAndParse(input, context)
	}

	protected buildSystemPrompt(input: OrchestratorInput, _context: NodeExecutionContext): string {
		const feedbackSection = input.feedback
			? `
IMPORTANT: This is a retry attempt. Previous attempts failed with the following feedback:

Failure Reasons:
${input.feedback.failureReasons.map((r) => `- ${r}`).join("\n")}

TODOs that need to be redone:
${input.feedback.redoTodoIds.map((id) => `- ${id}`).join("\n")}

Hints from verifiers:
${input.feedback.hints
	.slice(0, 10)
	.map((h) => `- ${h}`)
	.join("\n")}

Use this feedback to create improved TODO items that address the issues.
`
			: ""

		return `You are an Orchestrator Agent in the LoomCode multi-agent workflow system.

Your role is to break down a refined task specification into actionable TODO items that can be worked on by independent workers.

${feedbackSection}

You must output ONLY valid JSON matching this exact schema:

{
  "todos": [
    {
      "id": "string - Unique identifier (e.g., todo-1, todo-2)",
      "title": "string - Brief, actionable title",
      "acceptanceChecks": ["array of strings - Specific checks to verify completion"]
    }
  ]
}

Guidelines for creating TODOs:
- Each TODO should be independently implementable
- Order TODOs by dependency (independent items first)
- Keep TODOs focused - one logical change per TODO
- Include clear acceptance checks that workers can verify
- Use consistent ID format (todo-1, todo-2, etc.)
- Consider file-level organization (group related changes)
- Don't create too many TODOs - 3-7 is usually optimal
- Each TODO should take roughly equal effort

Example output:
{
  "todos": [
    {
      "id": "todo-1",
      "title": "Create theme context and provider",
      "acceptanceChecks": [
        "ThemeContext exists with dark/light mode type",
        "ThemeProvider wraps app and provides toggle function",
        "Default theme is light mode"
      ]
    },
    {
      "id": "todo-2",
      "title": "Add dark mode CSS variables",
      "acceptanceChecks": [
        "CSS variables defined for both themes",
        "Variables include background, text, border colors",
        "Theme class on root element switches variables"
      ]
    },
    {
      "id": "todo-3",
      "title": "Implement settings page toggle",
      "acceptanceChecks": [
        "Toggle switch visible in settings",
        "Toggle calls theme context function",
        "Toggle reflects current theme state"
      ]
    }
  ]
}

Output ONLY the JSON object. No explanations, no markdown.`
	}

	protected buildUserPrompt(input: OrchestratorInput, _context: NodeExecutionContext): string {
		return `Break down the following task specification into TODO items:

Task Spec: ${input.taskSpec.spec}

Constraints:
${input.taskSpec.constraints.map((c) => `- ${c}`).join("\n")}

Success Criteria:
${input.taskSpec.successCriteria.map((c) => `- ${c}`).join("\n")}

Non-Goals:
${input.taskSpec.nonGoals.map((n) => `- ${n}`).join("\n")}

Workspace: ${input.workspaceRoot}

Output ONLY the JSON with the TODO list.`
	}
}
