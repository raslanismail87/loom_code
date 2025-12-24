/**
 * LoomCode Workflow Configuration Manager
 *
 * Manages workflow configuration, integrating with Cline's StateManager
 * for persistent storage while providing workflow-specific functionality.
 */

import { ApiConfiguration } from "@shared/api"
import {
	DEFAULT_WORKFLOW_CONFIG,
	getNodeConfig,
	getNodeTimeout,
	mergeWorkflowConfig,
	validateWorkflowConfig,
	WorkflowConfig,
	WorkflowNodeType,
} from "./types"

// Storage key for workflow config in Cline's global state
export const WORKFLOW_CONFIG_STORAGE_KEY = "loomcodeWorkflowConfig"

/**
 * WorkflowConfigManager provides a unified interface for accessing
 * and modifying workflow configuration.
 */
export class WorkflowConfigManager {
	private config: WorkflowConfig
	private apiConfiguration: ApiConfiguration | undefined
	private onConfigChange?: (config: WorkflowConfig) => void

	constructor(
		initialConfig?: Partial<WorkflowConfig>,
		apiConfiguration?: ApiConfiguration,
		onConfigChange?: (config: WorkflowConfig) => void,
	) {
		this.config = mergeWorkflowConfig(DEFAULT_WORKFLOW_CONFIG, initialConfig ?? {})
		this.apiConfiguration = apiConfiguration
		this.onConfigChange = onConfigChange
	}

	/**
	 * Get the current workflow configuration
	 */
	getConfig(): WorkflowConfig {
		return this.config
	}

	/**
	 * Update the workflow configuration
	 */
	updateConfig(updates: Partial<WorkflowConfig>): void {
		this.config = mergeWorkflowConfig(this.config, updates)
		this.onConfigChange?.(this.config)
	}

	/**
	 * Set the API configuration (from Cline's main settings)
	 */
	setApiConfiguration(apiConfig: ApiConfiguration): void {
		this.apiConfiguration = apiConfig
	}

	/**
	 * Get API configuration for a specific node
	 */
	getApiConfigForNode(nodeType: WorkflowNodeType): {
		provider: string
		modelId: string
		apiConfig: Partial<ApiConfiguration>
	} {
		const nodeConfig = getNodeConfig(this.config, nodeType)

		// If node has specific config, use it
		if (nodeConfig) {
			return {
				provider: nodeConfig.provider,
				modelId: nodeConfig.modelId,
				apiConfig: this.buildApiConfigForProvider(nodeConfig.provider, nodeConfig.modelId),
			}
		}

		// Fallback to main API configuration
		if (this.apiConfiguration) {
			return {
				provider: this.apiConfiguration.actModeApiProvider ?? "anthropic",
				modelId: this.apiConfiguration.actModeApiModelId ?? "",
				apiConfig: this.apiConfiguration,
			}
		}

		// Ultimate fallback
		return {
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
			apiConfig: {},
		}
	}

	/**
	 * Build API configuration for a specific provider and model
	 */
	private buildApiConfigForProvider(provider: string, modelId: string): Partial<ApiConfiguration> {
		const base: Partial<ApiConfiguration> = {
			actModeApiProvider: provider as any,
			actModeApiModelId: modelId,
			planModeApiProvider: provider as any,
			planModeApiModelId: modelId,
		}

		// Merge with main API config to get credentials and base URLs
		if (this.apiConfiguration) {
			// Copy over credentials and base URLs based on provider
			switch (provider) {
				case "anthropic":
					return {
						...base,
						apiKey: this.apiConfiguration.apiKey,
						anthropicBaseUrl: this.apiConfiguration.anthropicBaseUrl,
					}
				case "openai":
					return {
						...base,
						openAiApiKey: this.apiConfiguration.openAiApiKey,
						openAiBaseUrl: this.apiConfiguration.openAiBaseUrl,
						openAiHeaders: this.apiConfiguration.openAiHeaders,
						actModeOpenAiModelId: modelId,
						planModeOpenAiModelId: modelId,
					}
				case "openai-native":
					return {
						...base,
						openAiNativeApiKey: this.apiConfiguration.openAiNativeApiKey,
					}
				case "openrouter":
					return {
						...base,
						openRouterApiKey: this.apiConfiguration.openRouterApiKey,
						actModeOpenRouterModelId: modelId,
						planModeOpenRouterModelId: modelId,
					}
				case "gemini":
					return {
						...base,
						geminiApiKey: this.apiConfiguration.geminiApiKey,
						geminiBaseUrl: this.apiConfiguration.geminiBaseUrl,
					}
				case "bedrock":
					return {
						...base,
						awsAccessKey: this.apiConfiguration.awsAccessKey,
						awsSecretKey: this.apiConfiguration.awsSecretKey,
						awsSessionToken: this.apiConfiguration.awsSessionToken,
						awsRegion: this.apiConfiguration.awsRegion,
						awsAuthentication: this.apiConfiguration.awsAuthentication,
						awsBedrockApiKey: this.apiConfiguration.awsBedrockApiKey,
					}
				case "vertex":
					return {
						...base,
						vertexProjectId: this.apiConfiguration.vertexProjectId,
						vertexRegion: this.apiConfiguration.vertexRegion,
					}
				default:
					// For other providers, include all relevant config
					return {
						...this.apiConfiguration,
						...base,
					}
			}
		}

		return base
	}

	/**
	 * Get timeout for a specific node
	 */
	getNodeTimeout(nodeType: WorkflowNodeType): number {
		return getNodeTimeout(this.config, nodeType)
	}

	/**
	 * Get provider concurrency limit
	 */
	getProviderConcurrencyLimit(provider: string): number {
		return this.config.providerConcurrencyLimits[provider] ?? 5
	}

	/**
	 * Check if workflow is enabled
	 */
	isWorkflowEnabled(): boolean {
		return this.config.enabled
	}

	/**
	 * Get max retries
	 */
	getMaxRetries(): number {
		return this.config.maxRetries
	}

	/**
	 * Get max concurrent TODOs
	 */
	getMaxConcurrentTodos(): number {
		return this.config.maxConcurrentTodos
	}

	/**
	 * Get max concurrent workers per TODO
	 */
	getMaxConcurrentWorkersPerTodo(): number {
		return this.config.maxConcurrentWorkersPerTodo
	}

	/**
	 * Get picker scoring weights
	 */
	getPickerScoringWeights() {
		return this.config.pickerScoringWeights
	}

	/**
	 * Export configuration as JSON (for persistence)
	 */
	toJSON(): string {
		return JSON.stringify(this.config, null, 2)
	}

	/**
	 * Import configuration from JSON
	 */
	fromJSON(json: string): void {
		try {
			const parsed = JSON.parse(json)
			this.config = validateWorkflowConfig(parsed)
			this.onConfigChange?.(this.config)
		} catch (error) {
			throw new Error(`Invalid workflow configuration: ${error}`)
		}
	}

	/**
	 * Reset to default configuration
	 */
	reset(): void {
		this.config = DEFAULT_WORKFLOW_CONFIG
		this.onConfigChange?.(this.config)
	}
}
