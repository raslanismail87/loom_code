import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import React, { useMemo, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { cn } from "@/lib/utils"

const statusClasses: Record<string, string> = {
	pending: "text-muted-foreground",
	running: "text-info",
	completed: "text-success",
	failed: "text-error",
	skipped: "text-muted-foreground",
}

const statusLabel = (status?: string) => status ?? "pending"

const statusBadge = (status?: string) => (
	<span
		className={cn(
			"rounded-full px-2 py-0.5 text-xs font-semibold bg-badge-foreground/20",
			statusClasses[statusLabel(status)] ?? "text-muted-foreground",
		)}>
		{statusLabel(status)}
	</span>
)

export const LoomCodeWorkflowPanel: React.FC = () => {
	const { loomcodeWorkflowState } = useExtensionState()
	const [expandedTodoIds, setExpandedTodoIds] = useState<Record<string, boolean>>({})

	const todos = loomcodeWorkflowState?.todos ?? []

	const handleToggle = (todoId: string) => {
		setExpandedTodoIds((prev) => ({ ...prev, [todoId]: !prev[todoId] }))
	}

	const hasWorkflow = loomcodeWorkflowState && todos.length > 0

	const overallStatus = useMemo(() => {
		if (!loomcodeWorkflowState) {
			return "pending"
		}
		if (loomcodeWorkflowState.finalVerifier?.pass) {
			return "completed"
		}
		return loomcodeWorkflowState.phase
	}, [loomcodeWorkflowState])

	if (!hasWorkflow) {
		return null
	}

	return (
		<div className="rounded-sm bg-toolbar-hover/60 px-2 py-2 text-sm opacity-90 hover:opacity-100 transition-opacity">
			<div className="flex items-center justify-between">
				<div className="font-semibold">LoomCode Workflow</div>
				<div className="flex items-center gap-2">
					<span className="text-xs text-muted-foreground">{overallStatus}</span>
					{statusBadge(loomcodeWorkflowState?.finalVerifier?.pass ? "completed" : "running")}
				</div>
			</div>

			<div className="mt-2 space-y-2">
				{todos.map((todo) => {
					const isExpanded = expandedTodoIds[todo.id] ?? false
					return (
						<div className="rounded-sm border border-editor-group-border bg-code/60" key={todo.id}>
							<button
								className="w-full flex items-center justify-between px-2 py-2 text-left"
								onClick={() => handleToggle(todo.id)}
								type="button">
								<div className="flex items-center gap-2">
									{isExpanded ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
									<div className="font-medium">{todo.title}</div>
								</div>
								{statusBadge(todo.status)}
							</button>
							<div className="border-t border-editor-group-border px-2 py-2 text-xs">
								<div className="grid grid-cols-2 gap-2">
									<div className="flex items-center justify-between">
										<span>Worker A</span>
										{statusBadge(todo.nodes.workerA)}
									</div>
									<div className="flex items-center justify-between">
										<span>Worker B</span>
										{statusBadge(todo.nodes.workerB)}
									</div>
									<div className="flex items-center justify-between">
										<span>A_Out</span>
										{statusBadge(todo.nodes.workerAOutput)}
									</div>
									<div className="flex items-center justify-between">
										<span>B_Out</span>
										{statusBadge(todo.nodes.workerBOutput)}
									</div>
									<div className="flex items-center justify-between">
										<span>Verifier 1</span>
										{statusBadge(todo.nodes.verifier1)}
									</div>
									<div className="flex items-center justify-between">
										<span>Verifier 2</span>
										{statusBadge(todo.nodes.verifier2)}
									</div>
									<div className="flex items-center justify-between">
										<span>Picker</span>
										{statusBadge(todo.nodes.picker)}
									</div>
								</div>
							</div>
							{isExpanded && (
								<div className="border-t border-editor-group-border px-2 py-2 text-xs space-y-2">
									{todo.candidates?.length ? (
										<div>
											<div className="font-semibold mb-1">Candidates</div>
											<div className="space-y-1">
												{todo.candidates.map((candidate) => (
													<div className="flex items-center justify-between" key={candidate.source}>
														<span>
															{candidate.source}: {candidate.summary}
														</span>
														<span className="text-muted-foreground">
															{Math.round(candidate.confidence * 100)}% · {candidate.diffSize} lines
														</span>
													</div>
												))}
											</div>
										</div>
									) : null}
									{todo.verifierScores ? (
										<div>
											<div className="font-semibold mb-1">Verifier Scores</div>
											{(["WorkerA", "WorkerB"] as const).map((source) => {
												const scores = todo.verifierScores?.[source]
												if (!scores?.length) {
													return null
												}
												return (
													<div className="mb-2" key={source}>
														<div className="font-medium">{source}</div>
														{scores.map((score) => (
															<div
																className="text-muted-foreground"
																key={`${source}-${score.patchQuality}-${score.requirementFit}-${score.safetySecurity}-${score.maintainability}-${score.blockers.length}`}>
																Fit {score.requirementFit} · Quality {score.patchQuality} · Safety{" "}
																{score.safetySecurity} · Maintainability {score.maintainability} ·
																Blockers {score.blockers.length}
															</div>
														))}
													</div>
												)
											})}
										</div>
									) : null}
									{todo.pickerDecision ? (
										<div>
											<div className="font-semibold mb-1">Picker Decision</div>
											<div className="text-muted-foreground">
												Chose {todo.pickerDecision.chosen.candidateSource}:{" "}
												{todo.pickerDecision.chosen.rationale}
											</div>
										</div>
									) : null}
								</div>
							)}
						</div>
					)
				})}
			</div>

			{loomcodeWorkflowState?.finalVerifier && (
				<div className="mt-2 text-xs text-muted-foreground">
					Final verifier: {loomcodeWorkflowState.finalVerifier.pass ? "PASS" : "FAIL"} · Retries{" "}
					{loomcodeWorkflowState.retryCount}/{loomcodeWorkflowState.maxRetries}
				</div>
			)}
		</div>
	)
}
