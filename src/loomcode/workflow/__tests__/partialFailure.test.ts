import { describe, it } from "mocha"
import "should"
import { selectAvailableCandidates } from "../partialFailure"

describe("LoomCode partial failure handling", () => {
	it("keeps available candidate when one worker fails", () => {
		const candidates = selectAvailableCandidates([
			{ label: "WorkerA", candidate: null },
			{
				label: "WorkerB",
				candidate: {
					summary: "ok",
					unifiedDiff: "",
					touchedFiles: [],
					validationSteps: [],
					confidence: 0.8,
				},
			},
		])

		candidates.should.have
			.property("WorkerB")("WorkerA" in candidates)
			.should.equal(false)
	})
})
