/**
 * LoomCode Picker Agent
 *
 * Chooses the best candidate from worker outputs based on verifier reports.
 * Uses weighted scoring with deterministic tie-breaking rules.
 */

import { PickerScoringWeights, WorkflowNodeType } from "../config/types"
import { ProviderManager } from "../runner/ProviderManager"
import { NodeExecutionContext, NodeResult, WorkerExecutionResult } from "../runner/types"
import {
	CandidateSource,
	PickerOutput,
	PickerOutputSchema,
	TaskIntakeOutput,
	TodoItem,
	VerifierOutput,
	WorkerCandidate,
} from "../schemas"
import { BaseAgent } from "./BaseAgent"

export interface PickerInput {
	todo: TodoItem
	workerResults: WorkerExecutionResult[]
	taskSpec: TaskIntakeOutput
}

interface ScoredCandidate {
	source: CandidateSource
	candidate: WorkerCandidate
	normalizedCandidate?: WorkerCandidate
	verifierReports: VerifierOutput[]
	weightedScore: number
	averageRequirementFit: number
	totalBlockers: number
	diffSize: number
}

export class PickerAgent extends BaseAgent<PickerInput, PickerOutput> {
	protected nodeType = WorkflowNodeType.PICKER
	protected outputSchema = PickerOutputSchema
	private scoringWeights: PickerScoringWeights

	constructor(providerManager: ProviderManager, scoringWeights: PickerScoringWeights) {
		super(providerManager)
		this.scoringWeights = scoringWeights
	}

	async execute(input: PickerInput, context: NodeExecutionContext): Promise<NodeResult<PickerOutput>> {
		context.log(`PickerAgent: Selecting best candidate for TODO "${input.todo.id}"`)

		// If only one valid candidate, choose it
		const validCandidates = input.workerResults.filter(
			(r) => r.candidate !== undefined || r.normalizedCandidate !== undefined,
		)

		if (validCandidates.length === 0) {
			return {
				success: false,
				error: "No valid candidates to choose from",
			}
		}

		if (validCandidates.length === 1) {
			const only = validCandidates[0]
			const candidate = only.normalizedCandidate ?? only.candidate!
			context.log("PickerAgent: Only one valid candidate, selecting it")

			return {
				success: true,
				data: {
					chosen: {
						candidateSource: only.source,
						finalDiff: candidate.unifiedDiff,
						rationale: "Only one valid candidate available",
					},
					rejected: [],
				},
			}
		}

		// Score all candidates
		const scoredCandidates = this.scoreCandidates(validCandidates)

		// Apply tie-breaking and select best
		const sorted = this.sortWithTieBreakers(scoredCandidates)
		const best = sorted[0]
		const rejected = sorted.slice(1)

		// Generate rationale using LLM for more detailed explanation
		const rationaleResult = await this.generateRationale(best, rejected, input, context)

		const bestCandidate = best.normalizedCandidate ?? best.candidate
		return {
			success: true,
			data: {
				chosen: {
					candidateSource: best.source,
					finalDiff: bestCandidate.unifiedDiff,
					rationale: rationaleResult ?? this.buildDefaultRationale(best, rejected),
				},
				rejected: rejected.map((r) => ({
					candidateSource: r.source,
					reason: this.buildRejectionReason(r, best),
				})),
			},
		}
	}

	/**
	 * Score all candidates using verifier reports and weights
	 */
	private scoreCandidates(results: WorkerExecutionResult[]): ScoredCandidate[] {
		return results.map((r) => {
			const candidate = r.normalizedCandidate ?? r.candidate!
			const reports = r.verifierReports ?? []

			// Calculate average scores from verifier reports
			const avgPatchQuality = this.average(reports.map((v) => v.patchQuality))
			const avgRequirementFit = this.average(reports.map((v) => v.requirementFit))
			const avgSafetySecurity = this.average(reports.map((v) => v.safetySecurity))
			const avgMaintainability = this.average(reports.map((v) => v.maintainability))

			// Normalize to 0-1 scale (scores are 0-10)
			const normalizedPatchQuality = avgPatchQuality / 10
			const normalizedRequirementFit = avgRequirementFit / 10
			const normalizedSafetySecurity = avgSafetySecurity / 10
			const normalizedMaintainability = avgMaintainability / 10

			// Calculate weighted score
			const weightedScore =
				normalizedRequirementFit * this.scoringWeights.requirementFit +
				normalizedPatchQuality * this.scoringWeights.patchQuality +
				normalizedSafetySecurity * this.scoringWeights.safetySecurity +
				normalizedMaintainability * this.scoringWeights.maintainability

			// Count total blockers
			const totalBlockers = reports.reduce((sum, v) => sum + v.blockers.length, 0)

			// Calculate diff size
			const diffSize = candidate.unifiedDiff.length

			return {
				source: r.source,
				candidate,
				normalizedCandidate: r.normalizedCandidate,
				verifierReports: reports,
				weightedScore,
				averageRequirementFit: avgRequirementFit,
				totalBlockers,
				diffSize,
			}
		})
	}

	/**
	 * Sort candidates with tie-breaking rules:
	 * 1. Higher weighted score
	 * 2. Fewer blockers
	 * 3. Smaller diff size
	 * 4. Higher requirement fit
	 */
	private sortWithTieBreakers(candidates: ScoredCandidate[]): ScoredCandidate[] {
		return [...candidates].sort((a, b) => {
			// Primary: weighted score (higher is better)
			if (Math.abs(a.weightedScore - b.weightedScore) > 0.001) {
				return b.weightedScore - a.weightedScore
			}

			// Tie-breaker 1: fewer blockers
			if (a.totalBlockers !== b.totalBlockers) {
				return a.totalBlockers - b.totalBlockers
			}

			// Tie-breaker 2: smaller diff
			if (a.diffSize !== b.diffSize) {
				return a.diffSize - b.diffSize
			}

			// Tie-breaker 3: higher requirement fit
			return b.averageRequirementFit - a.averageRequirementFit
		})
	}

	/**
	 * Calculate average of numbers
	 */
	private average(nums: number[]): number {
		if (nums.length === 0) {
			return 5 // Default to middle score
		}
		return nums.reduce((sum, n) => sum + n, 0) / nums.length
	}

	/**
	 * Generate detailed rationale using LLM
	 */
	private async generateRationale(
		_chosen: ScoredCandidate,
		_rejected: ScoredCandidate[],
		input: PickerInput,
		context: NodeExecutionContext,
	): Promise<string | null> {
		try {
			const result = await this.callAndParse(input, context)
			if (result.success && result.data) {
				return result.data.chosen.rationale
			}
		} catch {
			// Fall through to default rationale
		}
		return null
	}

	/**
	 * Build default rationale based on scores
	 */
	private buildDefaultRationale(chosen: ScoredCandidate, _rejected: ScoredCandidate[]): string {
		const reports = chosen.verifierReports
		const avgScores = {
			patchQuality: this.average(reports.map((v) => v.patchQuality)).toFixed(1),
			requirementFit: this.average(reports.map((v) => v.requirementFit)).toFixed(1),
			safetySecurity: this.average(reports.map((v) => v.safetySecurity)).toFixed(1),
			maintainability: this.average(reports.map((v) => v.maintainability)).toFixed(1),
		}

		return (
			`Selected ${chosen.source} with weighted score ${(chosen.weightedScore * 100).toFixed(1)}%. ` +
			`Scores: requirement fit ${avgScores.requirementFit}/10, ` +
			`patch quality ${avgScores.patchQuality}/10, ` +
			`safety ${avgScores.safetySecurity}/10, ` +
			`maintainability ${avgScores.maintainability}/10. ` +
			`${chosen.totalBlockers} blocker(s).`
		)
	}

	/**
	 * Build rejection reason for a candidate
	 */
	private buildRejectionReason(rejected: ScoredCandidate, chosen: ScoredCandidate): string {
		const reasons: string[] = []

		if (rejected.weightedScore < chosen.weightedScore) {
			reasons.push(
				`Lower weighted score (${(rejected.weightedScore * 100).toFixed(1)}% vs ${(chosen.weightedScore * 100).toFixed(1)}%)`,
			)
		}

		if (rejected.totalBlockers > chosen.totalBlockers) {
			reasons.push(`More blockers (${rejected.totalBlockers} vs ${chosen.totalBlockers})`)
		}

		if (rejected.diffSize > chosen.diffSize * 1.5) {
			reasons.push("Significantly larger diff size")
		}

		return reasons.length > 0 ? reasons.join("; ") : "Lower overall score"
	}

	protected buildSystemPrompt(_input: PickerInput, _context: NodeExecutionContext): string {
		return `You are the Picker Agent in the LoomCode multi-agent workflow system.

Your role is to analyze verifier reports and select the best candidate implementation.

You must output ONLY valid JSON matching this exact schema:

{
  "chosen": {
    "candidateSource": "WorkerA" or "WorkerB",
    "finalDiff": "string - The complete unified diff to apply",
    "rationale": "string - Detailed explanation of why this was chosen"
  },
  "rejected": [
    {
      "candidateSource": "WorkerA" or "WorkerB",
      "reason": "string - Why this candidate was not selected"
    }
  ]
}

Selection criteria (in order of importance):
1. Weighted score from verifier reports (requirementFit 35%, patchQuality 25%, safetySecurity 25%, maintainability 15%)
2. Fewer blockers
3. Smaller, more focused diff
4. Higher requirement fit score

Your rationale should explain:
- Why the chosen candidate is better
- Key differences between candidates
- Any trade-offs made

Output ONLY the JSON. No explanations.`
	}

	protected buildUserPrompt(input: PickerInput, _context: NodeExecutionContext): string {
		const candidateDetails = input.workerResults
			.map((r) => {
				const candidate = r.normalizedCandidate ?? r.candidate
				if (!candidate) {
					return `${r.source}: FAILED - ${r.error}`
				}

				const reports = r.verifierReports ?? []
				const avgScores = {
					patchQuality: this.average(reports.map((v) => v.patchQuality)).toFixed(1),
					requirementFit: this.average(reports.map((v) => v.requirementFit)).toFixed(1),
					safetySecurity: this.average(reports.map((v) => v.safetySecurity)).toFixed(1),
					maintainability: this.average(reports.map((v) => v.maintainability)).toFixed(1),
				}
				const blockers = reports.flatMap((v) => v.blockers)
				const notes = reports.flatMap((v) => v.notes).slice(0, 5)

				return `
${r.source}:
- Summary: ${candidate.summary}
- Confidence: ${candidate.confidence}
- Files: ${candidate.touchedFiles.join(", ")}
- Diff size: ${candidate.unifiedDiff.length} chars
- Verifier Scores: reqFit=${avgScores.requirementFit}, patchQuality=${avgScores.patchQuality}, safety=${avgScores.safetySecurity}, maintain=${avgScores.maintainability}
- Blockers (${blockers.length}): ${blockers.slice(0, 3).join("; ") || "None"}
- Notes: ${notes.join("; ") || "None"}

Diff:
\`\`\`diff
${candidate.unifiedDiff}
\`\`\`
`
			})
			.join("\n---\n")

		return `Select the best candidate for TODO: ${input.todo.title}

Task: ${input.taskSpec.spec}

Candidates:
${candidateDetails}

Choose the best candidate. Output ONLY the JSON picker result.`
	}
}
