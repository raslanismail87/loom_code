import { describe, it } from "mocha"
import "should"
import { pickBestCandidate } from "../picker"

describe("LoomCode picker scoring", () => {
	it("uses weighted scores with tie-breakers", () => {
		const reports = {
			WorkerA: [
				{
					validity: { buildsLikely: true, testsSuggested: [], risks: [] },
					patchQuality: 8,
					requirementFit: 8,
					safetySecurity: 8,
					maintainability: 8,
					blockers: ["minor"],
					notes: [],
				},
			],
			WorkerB: [
				{
					validity: { buildsLikely: true, testsSuggested: [], risks: [] },
					patchQuality: 8,
					requirementFit: 8,
					safetySecurity: 8,
					maintainability: 8,
					blockers: [],
					notes: [],
				},
			],
		}

		const result = pickBestCandidate(
			reports,
			{ requirementFit: 0.35, patchQuality: 0.3, safetySecurity: 0.2, maintainability: 0.15 },
			{ WorkerA: 12, WorkerB: 20 },
		)

		result.winner.should.equal("WorkerB")
		result.rejected[0].source.should.equal("WorkerA")
	})
})
