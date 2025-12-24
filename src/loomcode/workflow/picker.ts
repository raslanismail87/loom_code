import { LoomCodePickerWeights } from "@shared/loomcode/workflow"
import { VerifierReport } from "./schemas"

export function scoreCandidate(report: VerifierReport, weights: LoomCodePickerWeights): number {
	return (
		report.requirementFit * weights.requirementFit +
		report.patchQuality * weights.patchQuality +
		report.safetySecurity * weights.safetySecurity +
		report.maintainability * weights.maintainability
	)
}

export function pickBestCandidate(
	workerReports: Record<"WorkerA" | "WorkerB", VerifierReport[]>,
	weights: LoomCodePickerWeights,
	diffSizes: Record<"WorkerA" | "WorkerB", number>,
): { winner: "WorkerA" | "WorkerB"; rationale: string; rejected: Array<{ source: "WorkerA" | "WorkerB"; reason: string }> } {
	const scores = (["WorkerA", "WorkerB"] as const).map((source) => {
		const reports = workerReports[source] ?? []
		const aggregated = reports.reduce(
			(acc, report) => ({
				score: acc.score + scoreCandidate(report, weights),
				blockers: acc.blockers + report.blockers.length,
				requirementFit: acc.requirementFit + report.requirementFit,
			}),
			{ score: 0, blockers: 0, requirementFit: 0 },
		)
		return {
			source,
			score: aggregated.score,
			blockers: aggregated.blockers,
			diffSize: diffSizes[source] ?? Number.MAX_SAFE_INTEGER,
			requirementFit: aggregated.requirementFit,
		}
	})

	scores.sort((a, b) => {
		if (b.score !== a.score) {
			return b.score - a.score
		}
		if (a.blockers !== b.blockers) {
			return a.blockers - b.blockers
		}
		if (a.diffSize !== b.diffSize) {
			return a.diffSize - b.diffSize
		}
		return b.requirementFit - a.requirementFit
	})

	const winner = scores[0]!.source
	const rejected = scores.slice(1).map((item) => ({
		source: item.source,
		reason: `Lower score (${item.score.toFixed(2)}) or tie-breaker`,
	}))

	return {
		winner,
		rationale: `Selected ${winner} based on weighted verifier scores and tie-breakers (blockers, diff size, requirement fit).`,
		rejected,
	}
}
