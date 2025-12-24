/**
 * LoomCode Base Agent
 *
 * Abstract base class for all workflow agents.
 * Provides common functionality for JSON parsing, validation, and retry logic.
 */

import { z } from "zod"
import { WorkflowNodeType } from "../config/types"
import { ProviderManager } from "../runner/ProviderManager"
import { NodeExecutionContext, NodeResult } from "../runner/types"
import { validateWithSchema } from "../schemas"

/**
 * Abstract base class for workflow agents
 */
export abstract class BaseAgent<TInput, TOutput> {
	protected providerManager: ProviderManager
	protected abstract nodeType: WorkflowNodeType
	protected abstract outputSchema: z.ZodSchema<TOutput>

	constructor(providerManager: ProviderManager) {
		this.providerManager = providerManager
	}

	/**
	 * Execute the agent's task
	 */
	abstract execute(input: TInput, context: NodeExecutionContext): Promise<NodeResult<TOutput>>

	/**
	 * Build the system prompt for this agent
	 */
	protected abstract buildSystemPrompt(input: TInput, context: NodeExecutionContext): string

	/**
	 * Build the user prompt for this agent
	 */
	protected abstract buildUserPrompt(input: TInput, context: NodeExecutionContext): string

	/**
	 * Call the provider and parse the response
	 */
	protected async callAndParse(input: TInput, context: NodeExecutionContext): Promise<NodeResult<TOutput>> {
		const systemPrompt = this.buildSystemPrompt(input, context)
		const userPrompt = this.buildUserPrompt(input, context)

		// First attempt
		let result = await this.providerManager.complete(this.nodeType, systemPrompt, userPrompt, context.abortSignal)

		if (!result.success) {
			return { success: false, error: result.error }
		}

		// Try to parse the response
		let parseResult = this.parseResponse(result.content!)

		// If parsing failed, retry with JSON-only instruction
		if (!parseResult.success) {
			context.log(`${this.nodeType}: First parse failed, retrying with JSON-only instruction`)

			const retryPrompt = this.buildRetryPrompt(result.content!, parseResult.error!)
			result = await this.providerManager.complete(this.nodeType, systemPrompt, retryPrompt, context.abortSignal)

			if (!result.success) {
				return { success: false, error: result.error }
			}

			parseResult = this.parseResponse(result.content!)
		}

		if (parseResult.success) {
			return {
				success: true,
				data: parseResult.data,
				wasRepaired: parseResult.wasRepaired,
			}
		}

		return {
			success: false,
			error: parseResult.error,
		}
	}

	/**
	 * Parse the response and validate against schema
	 */
	protected parseResponse(content: string): NodeResult<TOutput> {
		try {
			// Try to extract JSON from the response
			const jsonContent = this.extractJson(content)

			if (!jsonContent) {
				return {
					success: false,
					error: "No valid JSON found in response",
				}
			}

			// Parse JSON
			const parsed = JSON.parse(jsonContent)

			// Validate against schema
			const validation = validateWithSchema(this.outputSchema, parsed, this.nodeType)

			if (validation.success) {
				return {
					success: true,
					data: validation.data,
					wasRepaired: jsonContent !== content,
				}
			}

			return {
				success: false,
				error: validation.error,
			}
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error)
			return {
				success: false,
				error: `JSON parse error: ${errorMessage}`,
			}
		}
	}

	/**
	 * Extract JSON from a response that may contain other text
	 */
	protected extractJson(content: string): string | null {
		// Try to find JSON in code blocks first
		const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/)
		if (codeBlockMatch) {
			return codeBlockMatch[1].trim()
		}

		// Try to find JSON object or array
		const jsonMatch = content.match(/(\{[\s\S]*\}|\[[\s\S]*\])/)
		if (jsonMatch) {
			return jsonMatch[1].trim()
		}

		// Return trimmed content if it looks like JSON
		const trimmed = content.trim()
		if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
			return trimmed
		}

		return null
	}

	/**
	 * Build a retry prompt asking for JSON-only response
	 */
	protected buildRetryPrompt(previousResponse: string, error: string): string {
		return `Your previous response could not be parsed as valid JSON.

Previous response:
${previousResponse}

Error: ${error}

RETURN JSON ONLY matching the required schema. Do not include any explanatory text, markdown formatting, or code blocks. Output ONLY the raw JSON object.`
	}

	/**
	 * Get the JSON schema description for prompts
	 */
	protected getSchemaDescription(): string {
		// Get Zod schema shape for documentation
		try {
			const shape = (this.outputSchema as any)._def?.shape?.()
			if (shape) {
				const fields = Object.entries(shape).map(([key, value]: [string, any]) => {
					const desc = value?._def?.description ?? "no description"
					return `  "${key}": ${desc}`
				})
				return `{\n${fields.join(",\n")}\n}`
			}
		} catch {
			// Fall through to default
		}
		return "See schema definition in the system prompt."
	}
}
