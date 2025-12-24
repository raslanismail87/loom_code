import { WorkerCandidate } from "./schemas"

export type WorkerResult = { label: "WorkerA" | "WorkerB"; candidate: WorkerCandidate | null }

export function selectAvailableCandidates(results: WorkerResult[]): Record<"WorkerA" | "WorkerB", WorkerCandidate> {
	const candidates: Record<"WorkerA" | "WorkerB", WorkerCandidate> = {} as Record<"WorkerA" | "WorkerB", WorkerCandidate>
	for (const result of results) {
		if (result.candidate) {
			candidates[result.label] = result.candidate
		}
	}
	return candidates
}
