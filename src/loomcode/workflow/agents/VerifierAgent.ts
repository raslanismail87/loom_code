/**
 * LoomCode Verifier Agent
 *
 * Verifies worker candidates by scoring them on multiple dimensions:
 * - Build likelihood
 * - Patch quality
 * - Requirement fit
 * - Safety/security
 * - Maintainability
 *
 * Identifies blockers and provides actionable notes.
 */

import { WorkflowNodeType } from "../config/types"
import { NodeExecutionContext, NodeResult } from "../runner/types"
import { TaskIntakeOutput, TodoItem, VerifierOutput, VerifierOutputSchema, WorkerCandidate } from "../schemas"
import { BaseAgent } from "./BaseAgent"

export interface VerifierInput {
	candidate: WorkerCandidate
	todo: TodoItem
	taskSpec: TaskIntakeOutput
}

export class VerifierAgent extends BaseAgent<VerifierInput, VerifierOutput> {
	protected nodeType: WorkflowNodeType
	protected outputSchema = VerifierOutputSchema
	private verifierId: "verifier1" | "verifier2"

	constructor(verifierId: "verifier1" | "verifier2", providerManager: import("../runner/ProviderManager").ProviderManager) {
		super(providerManager)
		this.verifierId = verifierId
		this.nodeType = verifierId === "verifier1" ? WorkflowNodeType.VERIFIER_1 : WorkflowNodeType.VERIFIER_2
	}

	async execute(input: VerifierInput, context: NodeExecutionContext): Promise<NodeResult<VerifierOutput>> {
		context.log(`${this.verifierId}: Verifying candidate for TODO "${input.todo.id}"`)
		return this.callAndParse(input, context)
	}

	protected buildSystemPrompt(_input: VerifierInput, _context: NodeExecutionContext): string {
		return `You are Verifier ${this.verifierId === "verifier1" ? "1" : "2"} in the LoomCode multi-agent workflow system.

Your role is to critically evaluate a worker's implementation candidate. You must assess:
1. Whether the code will likely build/compile
2. Quality of the patch itself
3. How well it fits the requirements
4. Safety and security considerations
5. Maintainability of the solution

You must output ONLY valid JSON matching this exact schema:

{
  "validity": {
    "buildsLikely": "boolean - Will this likely build without errors?",
    "testsSuggested": ["array - Tests that should be run to verify"],
    "risks": ["array - Technical risks identified"]
  },
  "patchQuality": "number 0-10 - Quality of the code changes",
  "requirementFit": "number 0-10 - How well it meets requirements",
  "safetySecurity": "number 0-10 - Safety and security score",
  "maintainability": "number 0-10 - How maintainable the code is",
  "blockers": ["array - Critical issues that MUST be fixed"],
  "notes": ["array - Suggestions and observations"]
}

Scoring guidelines:
- 0-3: Poor - Major issues, likely broken
- 4-5: Below average - Significant issues
- 6-7: Average - Works but has room for improvement
- 8-9: Good - Well implemented with minor issues
- 10: Excellent - Exemplary implementation

Blockers vs Notes:
- Blockers: Critical issues that prevent acceptance (bugs, security vulnerabilities, spec violations)
- Notes: Suggestions for improvement that don't block acceptance

Be critical but fair. Look for:
- Syntax errors in the diff
- Missing imports or dependencies
- Logic errors
- Security vulnerabilities (injection, XSS, etc.)
- Breaking changes
- Missing error handling
- Code style violations
- Missing tests (if required)

Output ONLY the JSON. No explanations.`
	}

	protected buildUserPrompt(input: VerifierInput, _context: NodeExecutionContext): string {
		return `Verify the following implementation candidate:

TODO: ${input.todo.title}
Acceptance Checks:
${input.todo.acceptanceChecks.map((c) => `- ${c}`).join("\n")}

Task Spec: ${input.taskSpec.spec}
Constraints: ${input.taskSpec.constraints.join(", ")}

Candidate Summary: ${input.candidate.summary}
Confidence: ${input.candidate.confidence}
Touched Files: ${input.candidate.touchedFiles.join(", ")}

Diff:
\`\`\`diff
${input.candidate.unifiedDiff}
\`\`\`

Candidate's Validation Steps:
${input.candidate.validationSteps.map((s) => `- ${s}`).join("\n")}

${input.candidate.assumptions?.length ? `Assumptions: ${input.candidate.assumptions.join(", ")}` : ""}
${input.candidate.risks?.length ? `Risks: ${input.candidate.risks.join(", ")}` : ""}

Score this candidate critically. Output ONLY the JSON verification report.`
	}
}
