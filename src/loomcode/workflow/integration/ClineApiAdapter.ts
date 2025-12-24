/**
 * LoomCode Cline API Adapter
 *
 * Integrates the workflow system with Cline's existing API handlers.
 * Provides the actual provider call implementation.
 */

import { ApiHandler, buildApiHandler } from "@core/api"
import { ApiConfiguration } from "@shared/api"
import { ClineStorageMessage } from "@shared/messages/content"
import { getNodeConfig, WorkflowConfig, WorkflowNodeType } from "../config/types"
import { ProviderCallOptions, ProviderCallResult } from "../runner/types"

/**
 * Adapter that connects LoomCode workflow to Cline's API handlers
 */
export class ClineApiAdapter {
	private config: WorkflowConfig
	private apiConfiguration: ApiConfiguration

	constructor(config: WorkflowConfig, apiConfiguration: ApiConfiguration) {
		this.config = config
		this.apiConfiguration = apiConfiguration
	}

	/**
	 * Make an API call using Cline's handler system
	 */
	async callProvider(options: ProviderCallOptions): Promise<ProviderCallResult> {
		try {
			// Build API configuration for the specific provider/model
			const providerConfig = this.buildProviderConfig(options.provider, options.modelId)

			// Create the handler
			const handler = buildApiHandler(providerConfig, "act")

			// Build messages
			const messages = this.buildMessages(options.systemPrompt, options.userPrompt)

			// Create abort handling
			const abortPromise = options.abortSignal
				? new Promise<never>((_, reject) => {
						options.abortSignal!.addEventListener("abort", () => {
							handler.abort?.()
							reject(new Error("Request aborted"))
						})
					})
				: null

			// Create timeout handling
			const timeoutPromise = new Promise<never>((_, reject) => {
				setTimeout(() => {
					handler.abort?.()
					reject(new Error(`Request timed out after ${options.timeoutMs ?? 60000}ms`))
				}, options.timeoutMs ?? 60000)
			})

			// Execute the API call
			const apiCallPromise = this.executeApiCall(handler, options.systemPrompt, messages)

			// Race with abort and timeout
			const promises = [apiCallPromise, timeoutPromise]
			if (abortPromise) {
				promises.push(abortPromise)
			}

			const content = await Promise.race(promises)

			return {
				success: true,
				content,
			}
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error)
			return {
				success: false,
				error: errorMessage,
			}
		}
	}

	/**
	 * Execute the API call and collect the streamed response
	 */
	private async executeApiCall(handler: ApiHandler, systemPrompt: string, messages: ClineStorageMessage[]): Promise<string> {
		const stream = handler.createMessage(systemPrompt, messages, undefined, false)

		let content = ""
		let _inputTokens = 0
		let _outputTokens = 0

		for await (const chunk of stream) {
			if (chunk.type === "text") {
				content += chunk.text
			} else if (chunk.type === "usage") {
				_inputTokens = chunk.inputTokens
				_outputTokens = chunk.outputTokens
			}
		}

		return content
	}

	/**
	 * Build API configuration for a specific provider and model
	 */
	private buildProviderConfig(provider: string, modelId: string): ApiConfiguration {
		// Start with the base configuration
		const config: ApiConfiguration = {
			...this.apiConfiguration,
			actModeApiProvider: provider as any,
			actModeApiModelId: modelId,
			planModeApiProvider: provider as any,
			planModeApiModelId: modelId,
		}

		// Set provider-specific model IDs
		switch (provider) {
			case "openai":
				config.actModeOpenAiModelId = modelId
				config.planModeOpenAiModelId = modelId
				break
			case "openrouter":
				config.actModeOpenRouterModelId = modelId
				config.planModeOpenRouterModelId = modelId
				break
			case "ollama":
				config.actModeOllamaModelId = modelId
				config.planModeOllamaModelId = modelId
				break
			case "lmstudio":
				config.actModeLmStudioModelId = modelId
				config.planModeLmStudioModelId = modelId
				break
			case "litellm":
				config.actModeLiteLlmModelId = modelId
				config.planModeLiteLlmModelId = modelId
				break
			case "together":
				config.actModeTogetherModelId = modelId
				config.planModeTogetherModelId = modelId
				break
			case "fireworks":
				config.actModeFireworksModelId = modelId
				config.planModeFireworksModelId = modelId
				break
			case "groq":
				config.actModeGroqModelId = modelId
				config.planModeGroqModelId = modelId
				break
			// For anthropic, gemini, openai-native, bedrock, vertex:
			// actModeApiModelId is used directly
		}

		return config
	}

	/**
	 * Build messages array for API call
	 */
	private buildMessages(_systemPrompt: string, userPrompt: string): ClineStorageMessage[] {
		return [
			{
				role: "user",
				content: [{ type: "text", text: userPrompt }],
			},
		]
	}

	/**
	 * Update the workflow configuration
	 */
	updateConfig(config: WorkflowConfig): void {
		this.config = config
	}

	/**
	 * Update the API configuration
	 */
	updateApiConfiguration(apiConfiguration: ApiConfiguration): void {
		this.apiConfiguration = apiConfiguration
	}

	/**
	 * Get handler for a specific node type
	 */
	getHandlerForNode(nodeType: WorkflowNodeType): {
		provider: string
		modelId: string
		handler: ApiHandler
	} | null {
		const nodeConfig = getNodeConfig(this.config, nodeType)
		if (!nodeConfig) {
			return null
		}

		const providerConfig = this.buildProviderConfig(nodeConfig.provider, nodeConfig.modelId)
		const handler = buildApiHandler(providerConfig, "act")

		return {
			provider: nodeConfig.provider,
			modelId: nodeConfig.modelId,
			handler,
		}
	}
}
