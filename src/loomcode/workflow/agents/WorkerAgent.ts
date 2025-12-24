/**
 * LoomCode Worker Agent
 *
 * Implements TODO items by generating code changes.
 * Worker A and Worker B use different models to provide diverse solutions.
 */

import { WorkflowNodeType } from "../config/types"
import { NodeExecutionContext, NodeResult } from "../runner/types"
import { CandidateSource, TaskIntakeOutput, TodoItem, WorkerCandidate, WorkerCandidateSchema } from "../schemas"
import { BaseAgent } from "./BaseAgent"

export interface WorkerInput {
	todo: TodoItem
	taskSpec: TaskIntakeOutput
	workspaceRoot: string
}

export class WorkerAgent extends BaseAgent<WorkerInput, WorkerCandidate> {
	protected nodeType: WorkflowNodeType
	protected outputSchema = WorkerCandidateSchema
	private workerSource: CandidateSource

	constructor(workerSource: CandidateSource, providerManager: import("../runner/ProviderManager").ProviderManager) {
		super(providerManager)
		this.workerSource = workerSource
		this.nodeType = workerSource === "WorkerA" ? WorkflowNodeType.WORKER_A : WorkflowNodeType.WORKER_B
	}

	async execute(input: WorkerInput, context: NodeExecutionContext): Promise<NodeResult<WorkerCandidate>> {
		context.log(`${this.workerSource}: Implementing TODO "${input.todo.title}"`)
		return this.callAndParse(input, context)
	}

	protected buildSystemPrompt(_input: WorkerInput, _context: NodeExecutionContext): string {
		return `You are ${this.workerSource} in the LoomCode multi-agent workflow system.

Your role is to implement a specific TODO item by generating code changes. You are one of multiple workers providing independent solutions that will be evaluated and compared.

You must output ONLY valid JSON matching this exact schema:

{
  "summary": "string - Brief summary of what changes were made",
  "unifiedDiff": "string - Complete unified diff of all changes (use \\n for newlines)",
  "touchedFiles": ["array of strings - Full paths of files modified"],
  "validationSteps": ["array of strings - Steps to verify the implementation"],
  "confidence": "number 0-1 - Your confidence in this solution",
  "assumptions": ["optional array of strings - Assumptions made"],
  "risks": ["optional array of strings - Known risks or limitations"]
}

Guidelines for implementation:
- Generate COMPLETE, WORKING code changes
- Use proper unified diff format:
  - Start with --- a/path and +++ b/path
  - Include @@ line numbers
  - Use - for removed lines, + for added lines
  - Include context lines (unchanged lines) around changes
- Keep changes minimal and focused on the TODO
- Consider edge cases and error handling
- Follow existing code style and patterns
- Include all necessary imports/dependencies
- Provide meaningful validation steps

Example diff format:
--- a/src/components/Button.tsx
+++ b/src/components/Button.tsx
@@ -1,5 +1,6 @@
 import React from 'react';
+import { useTheme } from '../context/ThemeContext';

 export const Button = ({ children }) => {
-  return <button className="btn">{children}</button>;
+  const { theme } = useTheme();
+  return <button className={\`btn btn-\${theme}\`}>{children}</button>;
 };

Be thorough but focused. Quality over quantity.

Output ONLY the JSON object. No explanations, no markdown.`
	}

	protected buildUserPrompt(input: WorkerInput, _context: NodeExecutionContext): string {
		return `Implement the following TODO item:

TODO ID: ${input.todo.id}
Title: ${input.todo.title}

Acceptance Checks:
${input.todo.acceptanceChecks.map((c) => `- ${c}`).join("\n")}

Context from Task Specification:
- Spec: ${input.taskSpec.spec}
- Constraints: ${input.taskSpec.constraints.join(", ")}

Workspace Root: ${input.workspaceRoot}

Generate a complete implementation as a unified diff. Output ONLY the JSON.`
	}
}
