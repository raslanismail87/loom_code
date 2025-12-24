/**
 * LoomCode Output Normalizer Agent
 *
 * Normalizes worker output to ensure strict schema compliance,
 * proper diff formatting, and inclusion of all required fields.
 *
 * As per the diagram:
 * - A_Out normalizer uses GPT-5.2 Codex by default
 * - B_Out normalizer uses Claude Opus by default
 */

import { WorkflowNodeType } from "../config/types"
import { NodeExecutionContext, NodeResult } from "../runner/types"
import { CandidateSource, WorkerCandidate, WorkerCandidateSchema } from "../schemas"
import { BaseAgent } from "./BaseAgent"

export class OutputNormalizerAgent extends BaseAgent<WorkerCandidate, WorkerCandidate> {
	protected nodeType: WorkflowNodeType
	protected outputSchema = WorkerCandidateSchema
	private workerSource: CandidateSource

	constructor(workerSource: CandidateSource, providerManager: import("../runner/ProviderManager").ProviderManager) {
		super(providerManager)
		this.workerSource = workerSource
		this.nodeType = workerSource === "WorkerA" ? WorkflowNodeType.OUTPUT_NORMALIZER_A : WorkflowNodeType.OUTPUT_NORMALIZER_B
	}

	async execute(input: WorkerCandidate, context: NodeExecutionContext): Promise<NodeResult<WorkerCandidate>> {
		context.log(`OutputNormalizer (${this.workerSource}): Validating and normalizing output`)

		// First, check if the input already passes validation
		const validation = WorkerCandidateSchema.safeParse(input)
		if (validation.success && this.isWellFormatted(input)) {
			context.log(`OutputNormalizer (${this.workerSource}): Input already well-formed, passing through`)
			return { success: true, data: input }
		}

		// If not, run through the normalizer
		return this.callAndParse(input, context)
	}

	/**
	 * Check if the candidate is already well-formatted
	 */
	private isWellFormatted(candidate: WorkerCandidate): boolean {
		// Check diff format
		if (!candidate.unifiedDiff.includes("---") || !candidate.unifiedDiff.includes("+++")) {
			return false
		}

		// Check confidence is in valid range
		if (candidate.confidence < 0 || candidate.confidence > 1) {
			return false
		}

		// Check required fields have content
		if (!candidate.summary || candidate.summary.length < 10) {
			return false
		}

		if (candidate.touchedFiles.length === 0) {
			return false
		}

		if (candidate.validationSteps.length === 0) {
			return false
		}

		return true
	}

	protected buildSystemPrompt(_input: WorkerCandidate, _context: NodeExecutionContext): string {
		return `You are an Output Normalizer in the LoomCode multi-agent workflow system.

Your role is to validate and normalize worker output to ensure:
1. Strict JSON schema compliance
2. Proper unified diff formatting
3. All required fields are present and well-formed
4. Confidence score is between 0 and 1

You must output ONLY valid JSON matching this exact schema:

{
  "summary": "string - Clear summary of changes (at least 10 characters)",
  "unifiedDiff": "string - Properly formatted unified diff",
  "touchedFiles": ["array - At least one file path"],
  "validationSteps": ["array - At least one validation step"],
  "confidence": "number - Between 0 and 1 inclusive",
  "assumptions": ["optional array - Any assumptions made"],
  "risks": ["optional array - Known risks"]
}

Diff formatting requirements:
- Must start with --- a/filepath and +++ b/filepath
- Must include @@ -start,count +start,count @@ hunk headers
- Lines starting with - are removed
- Lines starting with + are added
- Other lines are context (unchanged)
- Use \\n for newlines in the JSON string

If the input diff is malformed:
- Attempt to repair it to valid unified diff format
- If repair is not possible, indicate this in the summary

If confidence is out of range:
- Clamp to [0, 1]

Output ONLY the normalized JSON. No explanations.`
	}

	protected buildUserPrompt(input: WorkerCandidate, _context: NodeExecutionContext): string {
		return `Normalize and validate the following worker output:

\`\`\`json
${JSON.stringify(input, null, 2)}
\`\`\`

Fix any formatting issues and ensure all fields meet requirements.
Output ONLY the normalized JSON.`
	}
}
