import {
	FinalVerifierDecision,
	OrchestratorOutput,
	PickerDecision,
	TaskIntake,
	TodoList,
	VerifierReport,
	WorkerCandidate,
} from "./schemas"

export const SYSTEM_PROMPT = "You are LoomCode, an expert software engineering assistant. Return JSON only."

export const taskIntakePrompt = (task: string) =>
	`You are Agent 1: Task Intake. Extract a precise spec and constraints.\nReturn JSON matching:\n${schemaSnippet<TaskIntake>()}\nTask:\n${task}`

export const orchestratorPrompt = (intake: TaskIntake, feedback?: string) =>
	`You are the Orchestrator. Create a strategy and todo hints.\nReturn JSON matching:\n${schemaSnippet<OrchestratorOutput>()}\nIntake:\n${JSON.stringify(
		intake,
		null,
		2,
	)}\n${feedback ? `\nFeedback:\n${feedback}` : ""}`

export const todoSplitterPrompt = (intake: TaskIntake, orchestrator: OrchestratorOutput) =>
	`You are the TODO splitter. Break the task into actionable TODO items.\nReturn JSON matching:\n${schemaSnippet<TodoList>()}\nIntake:\n${JSON.stringify(
		intake,
		null,
		2,
	)}\nOrchestrator:\n${JSON.stringify(orchestrator, null, 2)}`

export const workerPrompt = (label: string, todoTitle: string, intake: TaskIntake, acceptance: string[]) =>
	`You are ${label}. Produce a candidate patch for the TODO.\nReturn JSON matching:\n${schemaSnippet<WorkerCandidate>()}\nTODO: ${todoTitle}\nAcceptance checks:\n- ${acceptance.join(
		"\n- ",
	)}\nIntake:\n${JSON.stringify(intake, null, 2)}`

export const normalizerPrompt = (label: string, candidate: WorkerCandidate) =>
	`You are ${label} output normalizer. Ensure JSON is valid and unified diff is correct.\nReturn JSON matching:\n${schemaSnippet<WorkerCandidate>()}\nCandidate:\n${JSON.stringify(
		candidate,
		null,
		2,
	)}`

export const verifierPrompt = (
	label: string,
	candidateSource: string,
	candidates: Record<string, WorkerCandidate>,
	intake: TaskIntake,
) =>
	`You are ${label}. Verify ALL worker outputs, but return a report for candidate ${candidateSource}.\nReturn JSON matching:\n${schemaSnippet<VerifierReport>()}\nIntake:\n${JSON.stringify(
		intake,
		null,
		2,
	)}\nCandidates:\n${JSON.stringify(candidates, null, 2)}`

export const pickerPrompt = (candidates: Record<string, WorkerCandidate>, reports: Record<string, VerifierReport[]>) =>
	`You are the Picker. Choose the best candidate based on verifier reports.\nReturn JSON matching:\n${schemaSnippet<PickerDecision>()}\nCandidates:\n${JSON.stringify(
		candidates,
		null,
		2,
	)}\nVerifier Reports:\n${JSON.stringify(reports, null, 2)}`

export const finalVerifierPrompt = (
	chosen: Array<{ todoId: string; decision: PickerDecision }>,
	intake: TaskIntake,
	retryCount: number,
) =>
	`You are the Final Verifier. Validate the combined solution.\nReturn JSON matching:\n${schemaSnippet<FinalVerifierDecision>()}\nRetry: ${retryCount}\nIntake:\n${JSON.stringify(
		intake,
		null,
		2,
	)}\nChosen Decisions:\n${JSON.stringify(chosen, null, 2)}`

function schemaSnippet<_T>(): string {
	return JSON.stringify({ type: "object" }, null, 2)
}
