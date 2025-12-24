/**
 * LoomCode Workflow Panel Component
 *
 * Main container for the workflow visualization UI.
 * Displays workflow progress, TODO list, and candidate comparisons.
 */

import React, { useState } from "react"
import { CandidateComparison } from "./CandidateComparison"
import { TodoList } from "./TodoList"
import { WorkflowProgress } from "./WorkflowProgress"
import { isWorkflowInProgress, WorkflowEvent, WorkflowStateUI } from "./WorkflowState"

interface WorkflowPanelProps {
	state: WorkflowStateUI | null
	events: WorkflowEvent[]
	onCancel?: () => void
	onApprove?: () => void
	onReject?: () => void
}

export const WorkflowPanel: React.FC<WorkflowPanelProps> = ({ state, events, onCancel, onApprove, onReject }) => {
	const [activeSection, setActiveSection] = useState<"overview" | "todos" | "compare" | "logs">("overview")
	const [selectedTodoForComparison, setSelectedTodoForComparison] = useState<string | null>(null)

	if (!state) {
		return (
			<div className="workflow-panel empty">
				<div className="empty-state">
					<h3>No Active Workflow</h3>
					<p>Start a task to see the LoomCode workflow in action.</p>
				</div>
			</div>
		)
	}

	const _isInProgress = isWorkflowInProgress(state.status)
	const todos = state.todoList?.todos ?? []
	const hasTodos = todos.length > 0

	return (
		<div className="workflow-panel">
			<div className="panel-header">
				<h2>LoomCode Workflow</h2>
				<div className="section-tabs">
					<button
						className={`section-tab ${activeSection === "overview" ? "active" : ""}`}
						onClick={() => setActiveSection("overview")}>
						Overview
					</button>
					{hasTodos && (
						<>
							<button
								className={`section-tab ${activeSection === "todos" ? "active" : ""}`}
								onClick={() => setActiveSection("todos")}>
								TODOs ({state.todoResults.filter((r) => r.status === "completed").length}/{todos.length})
							</button>
							<button
								className={`section-tab ${activeSection === "compare" ? "active" : ""}`}
								onClick={() => setActiveSection("compare")}>
								Compare
							</button>
						</>
					)}
					<button
						className={`section-tab ${activeSection === "logs" ? "active" : ""}`}
						onClick={() => setActiveSection("logs")}>
						Logs ({events.length})
					</button>
				</div>
			</div>

			<div className="panel-content">
				{activeSection === "overview" && (
					<div className="overview-section">
						<WorkflowProgress onCancel={onCancel} state={state} />

						{state.intakeOutput && (
							<div className="task-spec">
								<h3>Task Specification</h3>
								<div className="spec-content">
									<p>
										<strong>Spec:</strong> {state.intakeOutput.spec}
									</p>

									<div className="spec-section">
										<strong>Constraints:</strong>
										<ul>
											{state.intakeOutput.constraints.map((c, i) => (
												<li key={i}>{c}</li>
											))}
										</ul>
									</div>

									<div className="spec-section">
										<strong>Success Criteria:</strong>
										<ul>
											{state.intakeOutput.successCriteria.map((c, i) => (
												<li key={i}>{c}</li>
											))}
										</ul>
									</div>

									{state.intakeOutput.nonGoals.length > 0 && (
										<div className="spec-section">
											<strong>Non-Goals:</strong>
											<ul>
												{state.intakeOutput.nonGoals.map((n, i) => (
													<li key={i}>{n}</li>
												))}
											</ul>
										</div>
									)}
								</div>
							</div>
						)}

						{state.status === "awaiting_approval" && state.combinedDiff && (
							<div className="approval-section">
								<h3>Changes Ready for Approval</h3>
								<div className="combined-diff">
									<pre>{state.combinedDiff}</pre>
								</div>
								<div className="approval-buttons">
									<button className="approve-btn" onClick={onApprove}>
										Approve & Apply
									</button>
									<button className="reject-btn" onClick={onReject}>
										Reject
									</button>
								</div>
							</div>
						)}
					</div>
				)}

				{activeSection === "todos" && hasTodos && (
					<TodoList currentTodoIndex={state.currentTodoIndex} results={state.todoResults} todos={todos} />
				)}

				{activeSection === "compare" && hasTodos && (
					<div className="compare-section">
						<div className="todo-selector">
							<label>Select TODO to compare:</label>
							<select
								onChange={(e) => setSelectedTodoForComparison(e.target.value || null)}
								value={selectedTodoForComparison ?? ""}>
								<option value="">-- Select TODO --</option>
								{todos.map((todo) => (
									<option key={todo.id} value={todo.id}>
										{todo.title}
									</option>
								))}
							</select>
						</div>

						{selectedTodoForComparison && (
							<CandidateComparison
								chosenSource={
									state.todoResults.find((r) => r.todoId === selectedTodoForComparison)?.pickerOutput?.chosen
										.candidateSource
								}
								todoId={selectedTodoForComparison}
								todoTitle={todos.find((t) => t.id === selectedTodoForComparison)?.title ?? ""}
								workerResults={
									state.todoResults.find((r) => r.todoId === selectedTodoForComparison)?.workerResults ?? []
								}
							/>
						)}
					</div>
				)}

				{activeSection === "logs" && (
					<div className="logs-section">
						<div className="logs-list">
							{events
								.slice()
								.reverse()
								.map((event, i) => (
									<div className={`log-entry log-${event.type}`} key={i}>
										<span className="log-time">{new Date(event.timestamp).toLocaleTimeString()}</span>
										<span className="log-type">{event.type}</span>
										{event.nodeType && <span className="log-node">[{event.nodeType}]</span>}
										{event.todoId && <span className="log-todo">[{event.todoId}]</span>}
										{event.workerSource && <span className="log-worker">[{event.workerSource}]</span>}
										<span className="log-message">{event.message}</span>
									</div>
								))}
						</div>
					</div>
				)}
			</div>

			<style>{`
				.workflow-panel {
					display: flex;
					flex-direction: column;
					height: 100%;
					background: var(--vscode-panel-background);
				}

				.workflow-panel.empty {
					justify-content: center;
					align-items: center;
				}

				.empty-state {
					text-align: center;
					color: var(--vscode-descriptionForeground);
				}

				.empty-state h3 {
					margin-bottom: 8px;
				}

				.panel-header {
					padding: 12px 16px;
					border-bottom: 1px solid var(--vscode-panel-border);
					background: var(--vscode-sideBar-background);
				}

				.panel-header h2 {
					margin: 0 0 12px 0;
					font-size: 1.1em;
				}

				.section-tabs {
					display: flex;
					gap: 4px;
				}

				.section-tab {
					padding: 6px 12px;
					background: transparent;
					border: 1px solid var(--vscode-panel-border);
					color: var(--vscode-foreground);
					cursor: pointer;
					border-radius: 2px;
					font-size: 0.85em;
				}

				.section-tab.active {
					background: var(--vscode-button-background);
					color: var(--vscode-button-foreground);
					border-color: var(--vscode-button-background);
				}

				.section-tab:hover:not(.active) {
					background: var(--vscode-list-hoverBackground);
				}

				.panel-content {
					flex: 1;
					overflow: auto;
					padding: 16px;
				}

				.task-spec {
					border: 1px solid var(--vscode-panel-border);
					border-radius: 4px;
					margin-bottom: 16px;
				}

				.task-spec h3 {
					margin: 0;
					padding: 12px;
					background: var(--vscode-sideBar-background);
					border-bottom: 1px solid var(--vscode-panel-border);
					font-size: 0.95em;
				}

				.spec-content {
					padding: 12px;
				}

				.spec-content p {
					margin: 0 0 12px 0;
				}

				.spec-section {
					margin-bottom: 12px;
				}

				.spec-section:last-child {
					margin-bottom: 0;
				}

				.spec-section ul {
					margin: 4px 0 0 0;
					padding-left: 20px;
				}

				.approval-section {
					border: 2px solid var(--vscode-inputValidation-infoBackground);
					border-radius: 4px;
					padding: 16px;
				}

				.approval-section h3 {
					margin: 0 0 12px 0;
				}

				.combined-diff {
					max-height: 300px;
					overflow: auto;
					background: var(--vscode-editor-background);
					border: 1px solid var(--vscode-panel-border);
					border-radius: 2px;
					margin-bottom: 16px;
				}

				.combined-diff pre {
					margin: 0;
					padding: 12px;
					font-size: 0.8em;
					white-space: pre-wrap;
					word-break: break-word;
				}

				.approval-buttons {
					display: flex;
					gap: 12px;
				}

				.approve-btn, .reject-btn {
					padding: 8px 16px;
					border: none;
					border-radius: 2px;
					cursor: pointer;
					font-weight: 500;
				}

				.approve-btn {
					background: var(--vscode-testing-iconPassed);
					color: white;
				}

				.reject-btn {
					background: var(--vscode-testing-iconFailed);
					color: white;
				}

				.compare-section {
					padding: 0;
				}

				.todo-selector {
					margin-bottom: 16px;
					display: flex;
					align-items: center;
					gap: 12px;
				}

				.todo-selector select {
					flex: 1;
					max-width: 300px;
					padding: 6px;
					background: var(--vscode-input-background);
					color: var(--vscode-input-foreground);
					border: 1px solid var(--vscode-input-border);
					border-radius: 2px;
				}

				.logs-section {
					padding: 0;
				}

				.logs-list {
					font-family: var(--vscode-editor-font-family);
					font-size: 0.8em;
				}

				.log-entry {
					display: flex;
					flex-wrap: wrap;
					gap: 8px;
					padding: 4px 0;
					border-bottom: 1px solid var(--vscode-panel-border);
				}

				.log-time {
					color: var(--vscode-descriptionForeground);
					min-width: 80px;
				}

				.log-type {
					color: var(--vscode-symbolIcon-eventForeground);
					min-width: 150px;
				}

				.log-node, .log-todo, .log-worker {
					color: var(--vscode-textLink-foreground);
				}

				.log-message {
					flex: 1;
				}

				.log-workflow_completed .log-type,
				.log-node_completed .log-type,
				.log-todo_completed .log-type {
					color: var(--vscode-testing-iconPassed);
				}

				.log-workflow_failed .log-type,
				.log-node_failed .log-type,
				.log-todo_failed .log-type,
				.log-worker_failed .log-type {
					color: var(--vscode-testing-iconFailed);
				}

				.log-workflow_retrying .log-type {
					color: var(--vscode-editorWarning-foreground);
				}
			`}</style>
		</div>
	)
}
