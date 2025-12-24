/**
 * LoomCode Workflow Integration
 *
 * Main integration point between the LoomCode workflow system and Cline.
 * Handles workflow execution within Cline's existing task framework.
 */

import { ApiConfiguration } from "@shared/api"
import { v4 as uuidv4 } from "uuid"
import { DEFAULT_WORKFLOW_CONFIG, mergeWorkflowConfig, WorkflowConfig } from "../config/types"
import { WorkflowExecutionOptions, WorkflowExecutionResult, WorkflowState } from "../runner/types"
import { WorkflowRunner } from "../runner/WorkflowRunner"
import { ClineApiAdapter } from "./ClineApiAdapter"
import { WorkflowEventEmitter, WorkflowEventListener } from "./WorkflowEventEmitter"

/**
 * Options for starting a workflow
 */
export interface StartWorkflowOptions {
	task: string
	workspaceRoot: string
	apiConfiguration: ApiConfiguration
	workflowConfig?: Partial<WorkflowConfig>
	onEvent?: WorkflowEventListener
	onApprovalRequired?: (combinedDiff: string, state: WorkflowState) => Promise<boolean>
}

/**
 * Main integration class for LoomCode workflow
 */
export class WorkflowIntegration {
	private currentRunner: WorkflowRunner | null = null
	private eventEmitter: WorkflowEventEmitter
	private workflowConfig: WorkflowConfig

	constructor(config?: Partial<WorkflowConfig>) {
		this.workflowConfig = mergeWorkflowConfig(DEFAULT_WORKFLOW_CONFIG, config ?? {})
		this.eventEmitter = new WorkflowEventEmitter()
	}

	/**
	 * Start a new workflow
	 */
	async startWorkflow(options: StartWorkflowOptions): Promise<WorkflowExecutionResult> {
		// Abort any existing workflow
		if (this.currentRunner) {
			this.currentRunner.abort()
		}

		// Merge configs
		const config = mergeWorkflowConfig(this.workflowConfig, options.workflowConfig ?? {})

		// Generate task ID
		const taskId = uuidv4()

		// Create API adapter
		const _apiAdapter = new ClineApiAdapter(config, options.apiConfiguration)

		// Create execution options
		const executionOptions: WorkflowExecutionOptions = {
			taskId,
			task: options.task,
			config,
			workspaceRoot: options.workspaceRoot,
			onEvent: (event) => {
				this.eventEmitter.emit(event)
				options.onEvent?.(event)
			},
			onApprovalRequired: options.onApprovalRequired,
			onAbort: () => {
				this.eventEmitter.emit({
					type: "workflow_failed",
					taskId,
					timestamp: Date.now(),
					message: "Workflow aborted by user",
				})
			},
		}

		// Create and run the workflow
		this.currentRunner = new WorkflowRunner(executionOptions)

		try {
			const result = await this.currentRunner.execute()
			return result
		} finally {
			this.currentRunner = null
		}
	}

	/**
	 * Abort the current workflow
	 */
	abort(): void {
		if (this.currentRunner) {
			this.currentRunner.abort()
		}
	}

	/**
	 * Get current workflow state
	 */
	getCurrentState(): WorkflowState | null {
		return this.currentRunner?.getState() ?? null
	}

	/**
	 * Check if a workflow is running
	 */
	isRunning(): boolean {
		return this.currentRunner !== null
	}

	/**
	 * Add event listener
	 */
	addEventListener(listener: WorkflowEventListener): void {
		this.eventEmitter.addListener(listener)
	}

	/**
	 * Remove event listener
	 */
	removeEventListener(listener: WorkflowEventListener): void {
		this.eventEmitter.removeListener(listener)
	}

	/**
	 * Update workflow configuration
	 */
	updateConfig(config: Partial<WorkflowConfig>): void {
		this.workflowConfig = mergeWorkflowConfig(this.workflowConfig, config)
	}

	/**
	 * Get current workflow configuration
	 */
	getConfig(): WorkflowConfig {
		return this.workflowConfig
	}

	/**
	 * Check if workflow is enabled
	 */
	isEnabled(): boolean {
		return this.workflowConfig.enabled
	}

	/**
	 * Enable/disable workflow
	 */
	setEnabled(enabled: boolean): void {
		this.workflowConfig.enabled = enabled
	}
}

/**
 * Singleton instance for global access
 */
let globalWorkflowIntegration: WorkflowIntegration | null = null

export function getWorkflowIntegration(): WorkflowIntegration {
	if (!globalWorkflowIntegration) {
		globalWorkflowIntegration = new WorkflowIntegration()
	}
	return globalWorkflowIntegration
}

export function initializeWorkflowIntegration(config?: Partial<WorkflowConfig>): WorkflowIntegration {
	globalWorkflowIntegration = new WorkflowIntegration(config)
	return globalWorkflowIntegration
}
