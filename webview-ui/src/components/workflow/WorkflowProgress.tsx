/**
 * LoomCode Workflow Progress Component
 *
 * Displays the overall workflow progress and status.
 */

import { VSCodeProgressRing } from "@vscode/webview-ui-toolkit/react"
import React from "react"
import { getStatusLabel, isWorkflowInProgress, WorkflowStateUI } from "./WorkflowState"

interface WorkflowProgressProps {
	state: WorkflowStateUI
	onCancel?: () => void
}

export const WorkflowProgress: React.FC<WorkflowProgressProps> = ({ state, onCancel }) => {
	const isInProgress = isWorkflowInProgress(state.status)
	const statusLabel = getStatusLabel(state.status)

	const completedTodos = state.todoResults.filter((r) => r.status === "completed").length
	const totalTodos = state.todoList?.todos.length ?? 0

	return (
		<div className="workflow-progress">
			<div className="workflow-progress-header">
				<div className="workflow-status">
					{isInProgress && <VSCodeProgressRing />}
					<span className={`status-label status-${state.status}`}>{statusLabel}</span>
					{state.retryCount > 0 && (
						<span className="retry-count">
							(Attempt {state.retryCount + 1}/{state.maxRetries + 1})
						</span>
					)}
				</div>
				{isInProgress && onCancel && (
					<button className="cancel-button" onClick={onCancel}>
						Cancel
					</button>
				)}
			</div>

			{state.status === "processing_todos" && totalTodos > 0 && (
				<div className="todo-progress">
					<div className="progress-bar">
						<div className="progress-fill" style={{ width: `${(completedTodos / totalTodos) * 100}%` }} />
					</div>
					<span className="progress-text">
						{completedTodos}/{totalTodos} TODOs completed
					</span>
				</div>
			)}

			{state.status === "failed" && (
				<div className="workflow-error">
					<span className="error-icon">⚠️</span>
					<span>Workflow failed after {state.retryCount + 1} attempt(s)</span>
				</div>
			)}

			{state.status === "completed" && (
				<div className="workflow-success">
					<span className="success-icon">✓</span>
					<span>Workflow completed successfully</span>
				</div>
			)}

			<style>{`
				.workflow-progress {
					padding: 12px;
					border: 1px solid var(--vscode-panel-border);
					border-radius: 4px;
					margin-bottom: 16px;
					background: var(--vscode-editor-background);
				}

				.workflow-progress-header {
					display: flex;
					justify-content: space-between;
					align-items: center;
				}

				.workflow-status {
					display: flex;
					align-items: center;
					gap: 8px;
				}

				.status-label {
					font-weight: 600;
				}

				.status-completed { color: var(--vscode-testing-iconPassed); }
				.status-failed { color: var(--vscode-testing-iconFailed); }
				.status-retrying { color: var(--vscode-editorWarning-foreground); }

				.retry-count {
					color: var(--vscode-descriptionForeground);
					font-size: 0.9em;
				}

				.cancel-button {
					background: transparent;
					border: 1px solid var(--vscode-button-border);
					color: var(--vscode-button-foreground);
					padding: 4px 12px;
					border-radius: 2px;
					cursor: pointer;
				}

				.cancel-button:hover {
					background: var(--vscode-button-hoverBackground);
				}

				.todo-progress {
					margin-top: 12px;
				}

				.progress-bar {
					height: 4px;
					background: var(--vscode-progressBar-background);
					border-radius: 2px;
					overflow: hidden;
				}

				.progress-fill {
					height: 100%;
					background: var(--vscode-progressBar-foreground);
					transition: width 0.3s ease;
				}

				.progress-text {
					display: block;
					margin-top: 4px;
					font-size: 0.85em;
					color: var(--vscode-descriptionForeground);
				}

				.workflow-error, .workflow-success {
					margin-top: 12px;
					display: flex;
					align-items: center;
					gap: 8px;
				}

				.workflow-error {
					color: var(--vscode-testing-iconFailed);
				}

				.workflow-success {
					color: var(--vscode-testing-iconPassed);
				}
			`}</style>
		</div>
	)
}
