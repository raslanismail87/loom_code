/**
 * LoomCode Provider Manager
 *
 * Manages API provider calls with concurrency limiting and timeout handling.
 * Integrates with Cline's existing provider abstraction.
 */

import pLimit from "p-limit"
import { getNodeConfig, getNodeTimeout, NodeModelConfig, WorkflowConfig, WorkflowNodeType } from "../config/types"
import { ProviderCallOptions, ProviderCallResult } from "./types"

/**
 * Manages API provider calls with concurrency limiting
 */
export class ProviderManager {
	private config: WorkflowConfig
	private providerLimiters: Map<string, ReturnType<typeof pLimit>> = new Map()

	constructor(config: WorkflowConfig) {
		this.config = config
		this.initializeLimiters()
	}

	/**
	 * Initialize rate limiters for each provider
	 */
	private initializeLimiters(): void {
		for (const [provider, limit] of Object.entries(this.config.providerConcurrencyLimits)) {
			this.providerLimiters.set(provider, pLimit(limit))
		}
	}

	/**
	 * Get rate limiter for a provider
	 */
	private getLimiter(provider: string): ReturnType<typeof pLimit> {
		if (!this.providerLimiters.has(provider)) {
			// Default limit if not configured
			this.providerLimiters.set(provider, pLimit(5))
		}
		return this.providerLimiters.get(provider)!
	}

	/**
	 * Get configuration for a node type
	 */
	getNodeConfig(nodeType: WorkflowNodeType): NodeModelConfig | undefined {
		return getNodeConfig(this.config, nodeType)
	}

	/**
	 * Get timeout for a node type
	 */
	getNodeTimeout(nodeType: WorkflowNodeType): number {
		return getNodeTimeout(this.config, nodeType)
	}

	/**
	 * Call a provider with concurrency limiting and timeout
	 */
	async callProvider(options: ProviderCallOptions): Promise<ProviderCallResult> {
		const limiter = this.getLimiter(options.provider)

		return limiter(async () => {
			return this.executeProviderCall(options)
		})
	}

	/**
	 * Execute a provider call with timeout
	 */
	private async executeProviderCall(options: ProviderCallOptions): Promise<ProviderCallResult> {
		const timeoutMs = options.timeoutMs ?? 60000

		try {
			const result = await Promise.race([this.makeProviderRequest(options), this.createTimeout(timeoutMs)])

			return result
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error)
			return {
				success: false,
				error: errorMessage,
			}
		}
	}

	/**
	 * Create a timeout promise
	 */
	private createTimeout(ms: number): Promise<ProviderCallResult> {
		return new Promise((_, reject) => {
			setTimeout(() => {
				reject(new Error(`Provider call timed out after ${ms}ms`))
			}, ms)
		})
	}

	/**
	 * Make the actual provider request
	 * This is where we integrate with Cline's API handlers
	 */
	private async makeProviderRequest(options: ProviderCallOptions): Promise<ProviderCallResult> {
		// This will be integrated with Cline's actual API handlers
		// For now, we implement a placeholder that shows the structure

		try {
			// Check for abort
			if (options.abortSignal?.aborted) {
				return { success: false, error: "Request aborted" }
			}

			// In actual implementation, this would:
			// 1. Get the appropriate ApiHandler from Cline's buildApiHandler
			// 2. Create messages in the right format
			// 3. Call createMessage and collect the stream
			// 4. Return the result

			// Placeholder for integration point
			const content = await this.callClineApiHandler(options)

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
	 * Integration point with Cline's API handler system
	 * This will be implemented when integrating with Cline's core
	 */
	private async callClineApiHandler(_options: ProviderCallOptions): Promise<string> {
		// This method will be replaced with actual Cline integration
		// The integration will:
		// 1. Build API configuration from workflow config
		// 2. Create the appropriate handler using buildApiHandler
		// 3. Stream the response and collect it
		// 4. Handle tool calls if needed

		throw new Error(
			"ProviderManager.callClineApiHandler must be implemented with Cline API integration. " +
				"This is a placeholder that will be connected to Cline's buildApiHandler.",
		)
	}

	/**
	 * Make a simple completion call (no tools, just text response)
	 */
	async complete(
		nodeType: WorkflowNodeType,
		systemPrompt: string,
		userPrompt: string,
		abortSignal?: AbortSignal,
	): Promise<ProviderCallResult> {
		const nodeConfig = this.getNodeConfig(nodeType)
		const timeout = this.getNodeTimeout(nodeType)

		if (!nodeConfig) {
			return {
				success: false,
				error: `No configuration found for node type: ${nodeType}`,
			}
		}

		return this.callProvider({
			provider: nodeConfig.provider,
			modelId: nodeConfig.modelId,
			systemPrompt,
			userPrompt,
			maxTokens: nodeConfig.maxTokens,
			temperature: nodeConfig.temperature,
			timeoutMs: nodeConfig.timeoutMs ?? timeout,
			abortSignal,
		})
	}

	/**
	 * Update workflow configuration
	 */
	updateConfig(config: WorkflowConfig): void {
		this.config = config
		this.initializeLimiters()
	}
}
