/**
 * LoomCode Candidate Comparison Component
 *
 * Displays a side-by-side comparison of worker candidates for a TODO.
 */

import React, { useState } from "react"
import { VerifierOutput, WorkerResult } from "./WorkflowState"

interface CandidateComparisonProps {
	todoId: string
	todoTitle: string
	workerResults: WorkerResult[]
	chosenSource?: string
}

export const CandidateComparison: React.FC<CandidateComparisonProps> = ({ todoId, todoTitle, workerResults, chosenSource }) => {
	const [showDiff, setShowDiff] = useState<string | null>(null)
	const [activeTab, setActiveTab] = useState<"comparison" | "diffs">("comparison")

	const getAverageScores = (reports: VerifierOutput[]) => {
		if (reports.length === 0) {
			return null
		}

		const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length

		return {
			patchQuality: avg(reports.map((r) => r.patchQuality)),
			requirementFit: avg(reports.map((r) => r.requirementFit)),
			safetySecurity: avg(reports.map((r) => r.safetySecurity)),
			maintainability: avg(reports.map((r) => r.maintainability)),
			overall: avg(reports.map((r) => (r.patchQuality + r.requirementFit + r.safetySecurity + r.maintainability) / 4)),
			blockerCount: reports.reduce((sum, r) => sum + r.blockers.length, 0),
		}
	}

	const validResults = workerResults.filter((r) => r.candidate || r.normalizedCandidate)

	if (validResults.length === 0) {
		return (
			<div className="candidate-comparison empty">
				<p>No candidates available for comparison</p>
			</div>
		)
	}

	return (
		<div className="candidate-comparison">
			<div className="comparison-header">
				<h3>Compare Candidates: {todoTitle}</h3>
				<div className="tabs">
					<button
						className={`tab ${activeTab === "comparison" ? "active" : ""}`}
						onClick={() => setActiveTab("comparison")}>
						Scores
					</button>
					<button className={`tab ${activeTab === "diffs" ? "active" : ""}`} onClick={() => setActiveTab("diffs")}>
						Diffs
					</button>
				</div>
			</div>

			{activeTab === "comparison" && (
				<div className="comparison-grid">
					{validResults.map((result) => {
						const candidate = result.normalizedCandidate ?? result.candidate!
						const scores = getAverageScores(result.verifierReports ?? [])
						const isChosen = result.source === chosenSource

						return (
							<div className={`candidate-card ${isChosen ? "chosen" : ""}`} key={result.source}>
								<div className="card-header">
									<span className="source-name">{result.source}</span>
									{isChosen && <span className="chosen-badge">✓ Chosen</span>}
								</div>

								<div className="card-body">
									<div className="summary">{candidate.summary}</div>

									<div className="stats">
										<div className="stat">
											<span className="label">Confidence</span>
											<span className="value">{(candidate.confidence * 100).toFixed(0)}%</span>
										</div>
										<div className="stat">
											<span className="label">Files Changed</span>
											<span className="value">{candidate.touchedFiles.length}</span>
										</div>
										<div className="stat">
											<span className="label">Diff Size</span>
											<span className="value">{candidate.unifiedDiff.length} chars</span>
										</div>
									</div>

									{scores && (
										<div className="scores">
											<h4>Verifier Scores (avg)</h4>
											<div className="score-grid">
												<ScoreBar label="Req. Fit" max={10} value={scores.requirementFit} />
												<ScoreBar label="Quality" max={10} value={scores.patchQuality} />
												<ScoreBar label="Safety" max={10} value={scores.safetySecurity} />
												<ScoreBar label="Maintain." max={10} value={scores.maintainability} />
											</div>
											<div className="overall">
												<span>Overall: {scores.overall.toFixed(1)}/10</span>
												{scores.blockerCount > 0 && (
													<span className="blockers">{scores.blockerCount} blocker(s)</span>
												)}
											</div>
										</div>
									)}

									<div className="files">
										<h4>Files:</h4>
										<ul>
											{candidate.touchedFiles.map((f) => (
												<li key={f}>{f}</li>
											))}
										</ul>
									</div>

									<button
										className="view-diff-btn"
										onClick={() => setShowDiff(showDiff === result.source ? null : result.source)}>
										{showDiff === result.source ? "Hide Diff" : "View Diff"}
									</button>

									{showDiff === result.source && (
										<div className="diff-view">
											<pre>{candidate.unifiedDiff}</pre>
										</div>
									)}
								</div>
							</div>
						)
					})}
				</div>
			)}

			{activeTab === "diffs" && (
				<div className="diffs-view">
					{validResults.map((result) => {
						const candidate = result.normalizedCandidate ?? result.candidate!
						const isChosen = result.source === chosenSource

						return (
							<div className={`diff-section ${isChosen ? "chosen" : ""}`} key={result.source}>
								<h4>
									{result.source}
									{isChosen && <span className="chosen-badge">✓ Chosen</span>}
								</h4>
								<pre className="diff-content">{candidate.unifiedDiff}</pre>
							</div>
						)
					})}
				</div>
			)}

			<style>{`
				.candidate-comparison {
					border: 1px solid var(--vscode-panel-border);
					border-radius: 4px;
					margin-bottom: 16px;
				}

				.candidate-comparison.empty {
					padding: 24px;
					text-align: center;
					color: var(--vscode-descriptionForeground);
				}

				.comparison-header {
					display: flex;
					justify-content: space-between;
					align-items: center;
					padding: 12px;
					border-bottom: 1px solid var(--vscode-panel-border);
					background: var(--vscode-sideBar-background);
				}

				.comparison-header h3 {
					margin: 0;
					font-size: 1em;
				}

				.tabs {
					display: flex;
					gap: 4px;
				}

				.tab {
					padding: 4px 12px;
					background: transparent;
					border: 1px solid var(--vscode-panel-border);
					color: var(--vscode-foreground);
					cursor: pointer;
					border-radius: 2px;
				}

				.tab.active {
					background: var(--vscode-button-background);
					color: var(--vscode-button-foreground);
					border-color: var(--vscode-button-background);
				}

				.comparison-grid {
					display: grid;
					grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
					gap: 16px;
					padding: 16px;
				}

				.candidate-card {
					border: 1px solid var(--vscode-panel-border);
					border-radius: 4px;
					overflow: hidden;
				}

				.candidate-card.chosen {
					border-color: var(--vscode-testing-iconPassed);
					border-width: 2px;
				}

				.card-header {
					display: flex;
					justify-content: space-between;
					align-items: center;
					padding: 8px 12px;
					background: var(--vscode-sideBar-background);
					border-bottom: 1px solid var(--vscode-panel-border);
				}

				.source-name {
					font-weight: 600;
				}

				.chosen-badge {
					color: var(--vscode-testing-iconPassed);
					font-size: 0.85em;
					font-weight: 500;
				}

				.card-body {
					padding: 12px;
				}

				.summary {
					font-size: 0.9em;
					margin-bottom: 12px;
					color: var(--vscode-descriptionForeground);
				}

				.stats {
					display: flex;
					gap: 16px;
					margin-bottom: 12px;
				}

				.stat {
					display: flex;
					flex-direction: column;
				}

				.stat .label {
					font-size: 0.75em;
					color: var(--vscode-descriptionForeground);
				}

				.stat .value {
					font-weight: 500;
				}

				.scores {
					margin-bottom: 12px;
				}

				.scores h4, .files h4 {
					font-size: 0.85em;
					margin: 0 0 8px 0;
					color: var(--vscode-descriptionForeground);
				}

				.score-grid {
					display: flex;
					flex-direction: column;
					gap: 6px;
				}

				.overall {
					margin-top: 8px;
					display: flex;
					justify-content: space-between;
					font-weight: 500;
				}

				.blockers {
					color: var(--vscode-editorWarning-foreground);
				}

				.files ul {
					margin: 0;
					padding-left: 20px;
					font-size: 0.85em;
				}

				.view-diff-btn {
					width: 100%;
					margin-top: 12px;
					padding: 6px;
					background: var(--vscode-button-secondaryBackground);
					color: var(--vscode-button-secondaryForeground);
					border: none;
					border-radius: 2px;
					cursor: pointer;
				}

				.view-diff-btn:hover {
					background: var(--vscode-button-secondaryHoverBackground);
				}

				.diff-view {
					margin-top: 12px;
					max-height: 300px;
					overflow: auto;
					background: var(--vscode-editor-background);
					border: 1px solid var(--vscode-panel-border);
					border-radius: 2px;
				}

				.diff-view pre {
					margin: 0;
					padding: 8px;
					font-size: 0.8em;
					white-space: pre-wrap;
					word-break: break-word;
				}

				.diffs-view {
					padding: 16px;
				}

				.diff-section {
					margin-bottom: 16px;
				}

				.diff-section.chosen h4 {
					color: var(--vscode-testing-iconPassed);
				}

				.diff-section h4 {
					display: flex;
					align-items: center;
					gap: 8px;
					margin: 0 0 8px 0;
				}

				.diff-content {
					margin: 0;
					padding: 12px;
					background: var(--vscode-editor-background);
					border: 1px solid var(--vscode-panel-border);
					border-radius: 2px;
					font-size: 0.8em;
					white-space: pre-wrap;
					word-break: break-word;
					max-height: 400px;
					overflow: auto;
				}
			`}</style>
		</div>
	)
}

interface ScoreBarProps {
	label: string
	value: number
	max: number
}

const ScoreBar: React.FC<ScoreBarProps> = ({ label, value, max }) => {
	const percentage = (value / max) * 100
	const getColor = () => {
		if (percentage >= 80) {
			return "var(--vscode-testing-iconPassed)"
		}
		if (percentage >= 60) {
			return "var(--vscode-charts-yellow)"
		}
		return "var(--vscode-testing-iconFailed)"
	}

	return (
		<div className="score-bar">
			<div className="score-bar-header">
				<span className="score-label">{label}</span>
				<span className="score-value">{value.toFixed(1)}</span>
			</div>
			<div className="score-bar-track">
				<div className="score-bar-fill" style={{ width: `${percentage}%`, backgroundColor: getColor() }} />
			</div>
			<style>{`
				.score-bar {
					display: flex;
					flex-direction: column;
					gap: 2px;
				}

				.score-bar-header {
					display: flex;
					justify-content: space-between;
					font-size: 0.8em;
				}

				.score-label {
					color: var(--vscode-descriptionForeground);
				}

				.score-bar-track {
					height: 4px;
					background: var(--vscode-progressBar-background);
					border-radius: 2px;
					overflow: hidden;
				}

				.score-bar-fill {
					height: 100%;
					transition: width 0.3s ease;
				}
			`}</style>
		</div>
	)
}
