/**
 * LoomCode Picker Scoring Tests
 *
 * Tests for the picker's scoring logic and tie-breaking rules.
 */

import { describe, expect, it } from "vitest"
import { PickerScoringWeights } from "../config/types"
import { CandidateSource, VerifierOutput } from "../schemas"

// Simulated scoring logic from PickerAgent
function calculateWeightedScore(reports: VerifierOutput[], weights: PickerScoringWeights): number {
	if (reports.length === 0) {
		return 0
	}

	const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length

	const avgPatchQuality = avg(reports.map((r) => r.patchQuality)) / 10
	const avgRequirementFit = avg(reports.map((r) => r.requirementFit)) / 10
	const avgSafetySecurity = avg(reports.map((r) => r.safetySecurity)) / 10
	const avgMaintainability = avg(reports.map((r) => r.maintainability)) / 10

	return (
		avgRequirementFit * weights.requirementFit +
		avgPatchQuality * weights.patchQuality +
		avgSafetySecurity * weights.safetySecurity +
		avgMaintainability * weights.maintainability
	)
}

interface ScoredCandidate {
	source: CandidateSource
	weightedScore: number
	totalBlockers: number
	diffSize: number
	averageRequirementFit: number
}

function sortWithTieBreakers(candidates: ScoredCandidate[]): ScoredCandidate[] {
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

describe("Picker Scoring", () => {
	const defaultWeights: PickerScoringWeights = {
		requirementFit: 0.35,
		patchQuality: 0.25,
		safetySecurity: 0.25,
		maintainability: 0.15,
	}

	describe("calculateWeightedScore", () => {
		it("should calculate correct weighted score", () => {
			const reports: VerifierOutput[] = [
				{
					validity: { buildsLikely: true, testsSuggested: [], risks: [] },
					patchQuality: 8,
					requirementFit: 9,
					safetySecurity: 7,
					maintainability: 8,
					blockers: [],
					notes: [],
				},
			]

			const score = calculateWeightedScore(reports, defaultWeights)

			// Expected: (9/10 * 0.35) + (8/10 * 0.25) + (7/10 * 0.25) + (8/10 * 0.15)
			// = 0.315 + 0.2 + 0.175 + 0.12 = 0.81
			expect(score).toBeCloseTo(0.81, 2)
		})

		it("should average multiple verifier reports", () => {
			const reports: VerifierOutput[] = [
				{
					validity: { buildsLikely: true, testsSuggested: [], risks: [] },
					patchQuality: 8,
					requirementFit: 8,
					safetySecurity: 8,
					maintainability: 8,
					blockers: [],
					notes: [],
				},
				{
					validity: { buildsLikely: true, testsSuggested: [], risks: [] },
					patchQuality: 6,
					requirementFit: 6,
					safetySecurity: 6,
					maintainability: 6,
					blockers: [],
					notes: [],
				},
			]

			const score = calculateWeightedScore(reports, defaultWeights)

			// Average of all scores is 7
			// (7/10 * 0.35) + (7/10 * 0.25) + (7/10 * 0.25) + (7/10 * 0.15) = 0.7
			expect(score).toBeCloseTo(0.7, 2)
		})

		it("should return 0 for empty reports", () => {
			const score = calculateWeightedScore([], defaultWeights)
			expect(score).toBe(0)
		})
	})

	describe("sortWithTieBreakers", () => {
		it("should sort by weighted score (higher first)", () => {
			const candidates: ScoredCandidate[] = [
				{ source: "WorkerA", weightedScore: 0.7, totalBlockers: 0, diffSize: 100, averageRequirementFit: 7 },
				{ source: "WorkerB", weightedScore: 0.9, totalBlockers: 0, diffSize: 100, averageRequirementFit: 9 },
			]

			const sorted = sortWithTieBreakers(candidates)

			expect(sorted[0].source).toBe("WorkerB")
			expect(sorted[1].source).toBe("WorkerA")
		})

		it("should use blocker count as first tie-breaker", () => {
			const candidates: ScoredCandidate[] = [
				{ source: "WorkerA", weightedScore: 0.8, totalBlockers: 2, diffSize: 100, averageRequirementFit: 8 },
				{ source: "WorkerB", weightedScore: 0.8, totalBlockers: 0, diffSize: 100, averageRequirementFit: 8 },
			]

			const sorted = sortWithTieBreakers(candidates)

			expect(sorted[0].source).toBe("WorkerB") // Fewer blockers
			expect(sorted[1].source).toBe("WorkerA")
		})

		it("should use diff size as second tie-breaker", () => {
			const candidates: ScoredCandidate[] = [
				{ source: "WorkerA", weightedScore: 0.8, totalBlockers: 0, diffSize: 500, averageRequirementFit: 8 },
				{ source: "WorkerB", weightedScore: 0.8, totalBlockers: 0, diffSize: 200, averageRequirementFit: 8 },
			]

			const sorted = sortWithTieBreakers(candidates)

			expect(sorted[0].source).toBe("WorkerB") // Smaller diff
			expect(sorted[1].source).toBe("WorkerA")
		})

		it("should use requirement fit as third tie-breaker", () => {
			const candidates: ScoredCandidate[] = [
				{ source: "WorkerA", weightedScore: 0.8, totalBlockers: 0, diffSize: 100, averageRequirementFit: 7 },
				{ source: "WorkerB", weightedScore: 0.8, totalBlockers: 0, diffSize: 100, averageRequirementFit: 9 },
			]

			const sorted = sortWithTieBreakers(candidates)

			expect(sorted[0].source).toBe("WorkerB") // Higher requirement fit
			expect(sorted[1].source).toBe("WorkerA")
		})

		it("should handle all tie-breakers in sequence", () => {
			const candidates: ScoredCandidate[] = [
				{ source: "WorkerA", weightedScore: 0.8, totalBlockers: 1, diffSize: 200, averageRequirementFit: 7 },
				{ source: "WorkerB", weightedScore: 0.8, totalBlockers: 0, diffSize: 300, averageRequirementFit: 6 },
			]

			const sorted = sortWithTieBreakers(candidates)

			// WorkerB wins on blockers (0 vs 1)
			expect(sorted[0].source).toBe("WorkerB")
		})
	})
})

describe("Picker Edge Cases", () => {
	it("should handle perfect scores", () => {
		const reports: VerifierOutput[] = [
			{
				validity: { buildsLikely: true, testsSuggested: [], risks: [] },
				patchQuality: 10,
				requirementFit: 10,
				safetySecurity: 10,
				maintainability: 10,
				blockers: [],
				notes: [],
			},
		]

		const weights: PickerScoringWeights = {
			requirementFit: 0.35,
			patchQuality: 0.25,
			safetySecurity: 0.25,
			maintainability: 0.15,
		}

		const score = calculateWeightedScore(reports, weights)
		expect(score).toBe(1.0)
	})

	it("should handle zero scores", () => {
		const reports: VerifierOutput[] = [
			{
				validity: { buildsLikely: false, testsSuggested: [], risks: [] },
				patchQuality: 0,
				requirementFit: 0,
				safetySecurity: 0,
				maintainability: 0,
				blockers: ["Everything is broken"],
				notes: [],
			},
		]

		const weights: PickerScoringWeights = {
			requirementFit: 0.35,
			patchQuality: 0.25,
			safetySecurity: 0.25,
			maintainability: 0.15,
		}

		const score = calculateWeightedScore(reports, weights)
		expect(score).toBe(0)
	})

	it("should handle custom weight distribution", () => {
		const reports: VerifierOutput[] = [
			{
				validity: { buildsLikely: true, testsSuggested: [], risks: [] },
				patchQuality: 5,
				requirementFit: 10,
				safetySecurity: 5,
				maintainability: 5,
				blockers: [],
				notes: [],
			},
		]

		// Weight requirement fit at 100%
		const weights: PickerScoringWeights = {
			requirementFit: 1.0,
			patchQuality: 0,
			safetySecurity: 0,
			maintainability: 0,
		}

		const score = calculateWeightedScore(reports, weights)
		expect(score).toBe(1.0) // 10/10 * 1.0
	})
})
