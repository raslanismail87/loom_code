/**
 * LoomCode Task Intake Agent
 *
 * Refines user tasks into structured specifications with constraints,
 * success criteria, and non-goals.
 */

import { WorkflowNodeType } from "../config/types"
import { NodeExecutionContext, NodeResult } from "../runner/types"
import { TaskIntakeOutput, TaskIntakeOutputSchema } from "../schemas"
import { BaseAgent } from "./BaseAgent"

export class TaskIntakeAgent extends BaseAgent<string, TaskIntakeOutput> {
	protected nodeType = WorkflowNodeType.TASK_INTAKE
	protected outputSchema = TaskIntakeOutputSchema

	async execute(task: string, context: NodeExecutionContext): Promise<NodeResult<TaskIntakeOutput>> {
		context.log("TaskIntakeAgent: Processing task specification")
		return this.callAndParse(task, context)
	}

	protected buildSystemPrompt(_task: string, _context: NodeExecutionContext): string {
		return `You are a Task Intake Agent in the LoomCode multi-agent workflow system.

Your role is to analyze user task requests and produce a structured specification that clearly defines:
1. What needs to be done (spec)
2. Constraints that must be followed
3. Success criteria for determining when the task is complete
4. Non-goals (things explicitly not in scope)

You must output ONLY valid JSON matching this exact schema:

{
  "spec": "string - A clear, refined description of the task",
  "constraints": ["array of strings - Constraints that must be followed"],
  "successCriteria": ["array of strings - Measurable criteria for success"],
  "nonGoals": ["array of strings - Things explicitly not in scope"]
}

Guidelines:
- Be specific and actionable in the spec
- Include technical constraints (e.g., "must not break existing tests", "must be backwards compatible")
- Success criteria should be verifiable
- Non-goals help workers avoid scope creep
- Consider edge cases and potential pitfalls
- If the task is vague, make reasonable assumptions and document them in constraints

Example output:
{
  "spec": "Add a dark mode toggle to the settings page that persists the user's preference to localStorage",
  "constraints": [
    "Must use existing CSS variables for theming",
    "Must not break existing UI tests",
    "Toggle should be keyboard accessible"
  ],
  "successCriteria": [
    "Dark mode toggle visible in settings",
    "Clicking toggle switches theme immediately",
    "Preference persists across page refreshes",
    "All existing tests pass"
  ],
  "nonGoals": [
    "Redesigning the entire settings page",
    "Adding theme color customization",
    "Supporting system preference detection"
  ]
}

Output ONLY the JSON object. No explanations, no markdown.`
	}

	protected buildUserPrompt(task: string, _context: NodeExecutionContext): string {
		return `Analyze and structure the following task:

${task}

Output ONLY the JSON specification.`
	}
}
