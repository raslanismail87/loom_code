/**
 * LoomCode TODO List Component
 *
 * Displays the list of TODO items being processed in the workflow.
 */

import { VSCodeProgressRing } from "@vscode/webview-ui-toolkit/react"
import React, { useState } from "react"
import { TodoItem, TodoResult } from "./WorkflowState"

interface TodoListProps {
	todos: TodoItem[]
	results: TodoResult[]
	currentTodoIndex: number
}

export const TodoList: React.FC<TodoListProps> = ({ todos, results, currentTodoIndex }) => {
	const [expandedTodo, setExpandedTodo] = useState<string | null>(null)

	const getResult = (todoId: string): TodoResult | undefined => {
		return results.find((r) => r.todoId === todoId)
	}

	const getStatusIcon = (result: TodoResult | undefined, index: number): React.ReactNode => {
		if (!result) {
			if (index === currentTodoIndex) {
				return <VSCodeProgressRing />
			}
			return <span className="icon pending">○</span>
		}

		switch (result.status) {
			case "completed":
				return <span className="icon completed">✓</span>
			case "failed":
				return <span className="icon failed">✗</span>
			case "in_progress":
				return <VSCodeProgressRing />
			default:
				return <span className="icon pending">○</span>
		}
	}

	return (
		<div className="todo-list">
			<h3>TODO Items</h3>
			<ul>
				{todos.map((todo, index) => {
					const result = getResult(todo.id)
					const isExpanded = expandedTodo === todo.id

					return (
						<li className={`todo-item status-${result?.status ?? "pending"}`} key={todo.id}>
							<div className="todo-header" onClick={() => setExpandedTodo(isExpanded ? null : todo.id)}>
								<div className="todo-status">{getStatusIcon(result, index)}</div>
								<div className="todo-info">
									<span className="todo-title">{todo.title}</span>
									<span className="todo-id">{todo.id}</span>
								</div>
								<span className="expand-icon">{isExpanded ? "▼" : "▶"}</span>
							</div>

							{isExpanded && (
								<div className="todo-details">
									<div className="acceptance-checks">
										<h4>Acceptance Checks:</h4>
										<ul>
											{todo.acceptanceChecks.map((check, i) => (
												<li key={i}>{check}</li>
											))}
										</ul>
									</div>

									{result && result.workerResults.length > 0 && (
										<div className="worker-results">
											<h4>Worker Results:</h4>
											{result.workerResults.map((wr) => (
												<WorkerResultSummary key={wr.source} result={wr} />
											))}
										</div>
									)}

									{result?.pickerOutput && (
										<div className="picker-result">
											<h4>Picker Decision:</h4>
											<div className="chosen">
												<strong>Chosen:</strong> {result.pickerOutput.chosen.candidateSource}
												<p className="rationale">{result.pickerOutput.chosen.rationale}</p>
											</div>
											{result.pickerOutput.rejected.length > 0 && (
												<div className="rejected">
													<strong>Rejected:</strong>
													<ul>
														{result.pickerOutput.rejected.map((r) => (
															<li key={r.candidateSource}>
																{r.candidateSource}: {r.reason}
															</li>
														))}
													</ul>
												</div>
											)}
										</div>
									)}

									{result?.error && (
										<div className="todo-error">
											<strong>Error:</strong> {result.error}
										</div>
									)}
								</div>
							)}
						</li>
					)
				})}
			</ul>

			<style>{`
				.todo-list {
					border: 1px solid var(--vscode-panel-border);
					border-radius: 4px;
					margin-bottom: 16px;
				}

				.todo-list h3 {
					margin: 0;
					padding: 12px;
					border-bottom: 1px solid var(--vscode-panel-border);
					background: var(--vscode-sideBar-background);
				}

				.todo-list ul {
					list-style: none;
					margin: 0;
					padding: 0;
				}

				.todo-item {
					border-bottom: 1px solid var(--vscode-panel-border);
				}

				.todo-item:last-child {
					border-bottom: none;
				}

				.todo-header {
					display: flex;
					align-items: center;
					padding: 12px;
					cursor: pointer;
					gap: 12px;
				}

				.todo-header:hover {
					background: var(--vscode-list-hoverBackground);
				}

				.todo-status {
					width: 20px;
					display: flex;
					justify-content: center;
				}

				.icon.completed { color: var(--vscode-testing-iconPassed); }
				.icon.failed { color: var(--vscode-testing-iconFailed); }
				.icon.pending { color: var(--vscode-descriptionForeground); }

				.todo-info {
					flex: 1;
					display: flex;
					flex-direction: column;
				}

				.todo-title {
					font-weight: 500;
				}

				.todo-id {
					font-size: 0.85em;
					color: var(--vscode-descriptionForeground);
				}

				.expand-icon {
					color: var(--vscode-descriptionForeground);
					font-size: 0.8em;
				}

				.todo-details {
					padding: 0 12px 12px 44px;
				}

				.todo-details h4 {
					margin: 12px 0 8px 0;
					font-size: 0.9em;
					color: var(--vscode-descriptionForeground);
				}

				.acceptance-checks ul {
					list-style: disc;
					padding-left: 20px;
					margin: 0;
				}

				.acceptance-checks li {
					margin: 4px 0;
					font-size: 0.9em;
				}

				.worker-results {
					margin-top: 12px;
				}

				.picker-result {
					margin-top: 12px;
					padding: 8px;
					background: var(--vscode-editor-inactiveSelectionBackground);
					border-radius: 4px;
				}

				.rationale {
					margin: 8px 0 0 0;
					font-style: italic;
					font-size: 0.9em;
				}

				.rejected ul {
					margin: 4px 0 0 0;
					padding-left: 20px;
				}

				.todo-error {
					margin-top: 12px;
					padding: 8px;
					background: var(--vscode-inputValidation-errorBackground);
					border: 1px solid var(--vscode-inputValidation-errorBorder);
					border-radius: 4px;
					color: var(--vscode-inputValidation-errorForeground);
				}
			`}</style>
		</div>
	)
}

interface WorkerResultSummaryProps {
	result: import("./WorkflowState").WorkerResult
}

const WorkerResultSummary: React.FC<WorkerResultSummaryProps> = ({ result }) => {
	const [showDetails, setShowDetails] = useState(false)
	const candidate = result.normalizedCandidate ?? result.candidate

	if (result.error) {
		return (
			<div className="worker-result error">
				<span className="worker-name">{result.source}</span>
				<span className="worker-status failed">Failed: {result.error}</span>
			</div>
		)
	}

	if (!candidate) {
		return (
			<div className="worker-result pending">
				<span className="worker-name">{result.source}</span>
				<span className="worker-status">Pending</span>
			</div>
		)
	}

	const avgScore =
		result.verifierReports && result.verifierReports.length > 0
			? (
					result.verifierReports.reduce(
						(sum, v) => sum + (v.patchQuality + v.requirementFit + v.safetySecurity + v.maintainability) / 4,
						0,
					) / result.verifierReports.length
				).toFixed(1)
			: "N/A"

	const totalBlockers = result.verifierReports?.reduce((sum, v) => sum + v.blockers.length, 0) ?? 0

	return (
		<div className="worker-result">
			<div className="worker-header" onClick={() => setShowDetails(!showDetails)}>
				<span className="worker-name">{result.source}</span>
				<div className="worker-stats">
					<span className="stat">Score: {avgScore}/10</span>
					<span className={`stat ${totalBlockers > 0 ? "warning" : ""}`}>Blockers: {totalBlockers}</span>
					<span className="stat">Conf: {(candidate.confidence * 100).toFixed(0)}%</span>
				</div>
				<span className="expand-icon">{showDetails ? "▼" : "▶"}</span>
			</div>

			{showDetails && (
				<div className="worker-details">
					<p>
						<strong>Summary:</strong> {candidate.summary}
					</p>
					<p>
						<strong>Files:</strong> {candidate.touchedFiles.join(", ")}
					</p>

					{result.verifierReports && result.verifierReports.length > 0 && (
						<div className="verifier-scores">
							<strong>Verifier Scores:</strong>
							<table>
								<thead>
									<tr>
										<th>Metric</th>
										{result.verifierReports.map((_, i) => (
											<th key={i}>V{i + 1}</th>
										))}
									</tr>
								</thead>
								<tbody>
									<tr>
										<td>Patch Quality</td>
										{result.verifierReports.map((v, i) => (
											<td key={i}>{v.patchQuality}/10</td>
										))}
									</tr>
									<tr>
										<td>Requirement Fit</td>
										{result.verifierReports.map((v, i) => (
											<td key={i}>{v.requirementFit}/10</td>
										))}
									</tr>
									<tr>
										<td>Safety/Security</td>
										{result.verifierReports.map((v, i) => (
											<td key={i}>{v.safetySecurity}/10</td>
										))}
									</tr>
									<tr>
										<td>Maintainability</td>
										{result.verifierReports.map((v, i) => (
											<td key={i}>{v.maintainability}/10</td>
										))}
									</tr>
								</tbody>
							</table>
						</div>
					)}

					{totalBlockers > 0 && (
						<div className="blockers">
							<strong>Blockers:</strong>
							<ul>
								{result.verifierReports
									?.flatMap((v) => v.blockers)
									.map((b, i) => (
										<li key={i}>{b}</li>
									))}
							</ul>
						</div>
					)}
				</div>
			)}

			<style>{`
				.worker-result {
					margin: 8px 0;
					border: 1px solid var(--vscode-panel-border);
					border-radius: 4px;
				}

				.worker-result.error {
					border-color: var(--vscode-inputValidation-errorBorder);
				}

				.worker-header {
					display: flex;
					align-items: center;
					padding: 8px;
					gap: 12px;
					cursor: pointer;
				}

				.worker-header:hover {
					background: var(--vscode-list-hoverBackground);
				}

				.worker-name {
					font-weight: 500;
					min-width: 70px;
				}

				.worker-stats {
					flex: 1;
					display: flex;
					gap: 16px;
				}

				.stat {
					font-size: 0.85em;
					color: var(--vscode-descriptionForeground);
				}

				.stat.warning {
					color: var(--vscode-editorWarning-foreground);
				}

				.worker-details {
					padding: 8px;
					border-top: 1px solid var(--vscode-panel-border);
					font-size: 0.9em;
				}

				.worker-details p {
					margin: 4px 0;
				}

				.verifier-scores {
					margin-top: 8px;
				}

				.verifier-scores table {
					width: 100%;
					border-collapse: collapse;
					margin-top: 4px;
				}

				.verifier-scores th, .verifier-scores td {
					padding: 4px 8px;
					text-align: left;
					border: 1px solid var(--vscode-panel-border);
				}

				.verifier-scores th {
					background: var(--vscode-sideBar-background);
				}

				.blockers {
					margin-top: 8px;
					color: var(--vscode-editorWarning-foreground);
				}

				.blockers ul {
					margin: 4px 0 0 0;
					padding-left: 20px;
				}
			`}</style>
		</div>
	)
}
