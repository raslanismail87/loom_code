/**
 * LoomCode Workflow Configuration Tests
 */

import { describe, expect, it } from "vitest"
import {
	DEFAULT_WORKFLOW_CONFIG,
	getNodeConfig,
	getNodeTimeout,
	mergeWorkflowConfig,
	validateWorkflowConfig,
	WorkflowConfigSchema,
	WorkflowNodeType,
} from "../config/types"

describe("WorkflowConfigSchema", () => {
	it("should validate default config", () => {
		const result = WorkflowConfigSchema.safeParse(DEFAULT_WORKFLOW_CONFIG)
		expect(result.success).toBe(true)
	})

	it("should accept partial config with defaults", () => {
		const partial = {
			enabled: true,
			maxRetries: 3,
		}

		const result = WorkflowConfigSchema.safeParse(partial)
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.maxRetries).toBe(3)
			expect(result.data.maxConcurrentTodos).toBe(3) // Default
		}
	})

	it("should reject maxRetries out of range", () => {
		const invalid = {
			...DEFAULT_WORKFLOW_CONFIG,
			maxRetries: 15, // Max is 10
		}

		const result = WorkflowConfigSchema.safeParse(invalid)
		expect(result.success).toBe(false)
	})

	it("should validate node configs", () => {
		const config = {
			...DEFAULT_WORKFLOW_CONFIG,
			nodeConfigs: {
				workerA: {
					provider: "openai-native",
					modelId: "gpt-5.2-codex",
				},
				workerB: {
					provider: "anthropic",
					modelId: "claude-sonnet-4-20250514",
				},
			},
		}

		const result = WorkflowConfigSchema.safeParse(config)
		expect(result.success).toBe(true)
	})
})

describe("mergeWorkflowConfig", () => {
	it("should merge base and overrides", () => {
		const base = DEFAULT_WORKFLOW_CONFIG
		const overrides = {
			maxRetries: 5,
			maxConcurrentTodos: 5,
		}

		const merged = mergeWorkflowConfig(base, overrides)

		expect(merged.maxRetries).toBe(5)
		expect(merged.maxConcurrentTodos).toBe(5)
		expect(merged.enabled).toBe(true) // From base
	})

	it("should deeply merge node configs", () => {
		const base = DEFAULT_WORKFLOW_CONFIG
		const overrides = {
			nodeConfigs: {
				workerA: {
					provider: "openai",
					modelId: "gpt-4",
				},
			},
		}

		const merged = mergeWorkflowConfig(base, overrides)

		expect(merged.nodeConfigs.workerA.provider).toBe("openai")
		expect(merged.nodeConfigs.workerA.modelId).toBe("gpt-4")
		// WorkerB should be unchanged
		expect(merged.nodeConfigs.workerB.provider).toBe("anthropic")
	})

	it("should deeply merge picker scoring weights", () => {
		const base = DEFAULT_WORKFLOW_CONFIG
		const overrides = {
			pickerScoringWeights: {
				requirementFit: 0.5,
			},
		}

		const merged = mergeWorkflowConfig(base, overrides)

		expect(merged.pickerScoringWeights.requirementFit).toBe(0.5)
		expect(merged.pickerScoringWeights.patchQuality).toBe(0.25) // From base
	})
})

describe("validateWorkflowConfig", () => {
	it("should return valid config", () => {
		const config = validateWorkflowConfig(DEFAULT_WORKFLOW_CONFIG)
		expect(config.enabled).toBe(true)
	})

	it("should throw on invalid config", () => {
		expect(() => validateWorkflowConfig({ invalid: true })).toThrow()
	})
})

describe("getNodeConfig", () => {
	it("should return config for existing node", () => {
		const config = getNodeConfig(DEFAULT_WORKFLOW_CONFIG, WorkflowNodeType.WORKER_A)
		expect(config).toBeDefined()
		expect(config?.provider).toBe("openai-native")
	})

	it("should return undefined for unconfigured node", () => {
		const config = getNodeConfig(DEFAULT_WORKFLOW_CONFIG, WorkflowNodeType.TASK_INTAKE)
		expect(config).toBeUndefined()
	})

	it("should return fallback if provided", () => {
		const fallback = { provider: "anthropic", modelId: "claude-3" }
		const config = getNodeConfig(DEFAULT_WORKFLOW_CONFIG, WorkflowNodeType.TASK_INTAKE, fallback)
		expect(config).toBe(fallback)
	})
})

describe("getNodeTimeout", () => {
	it("should return configured timeout", () => {
		const timeout = getNodeTimeout(DEFAULT_WORKFLOW_CONFIG, WorkflowNodeType.WORKER_A)
		expect(timeout).toBe(300000) // 5 minutes for workers
	})

	it("should return default timeout for unknown node", () => {
		const timeout = getNodeTimeout(DEFAULT_WORKFLOW_CONFIG, "unknown" as any)
		expect(timeout).toBe(60000) // Default fallback
	})
})

describe("DEFAULT_WORKFLOW_CONFIG", () => {
	it("should have correct worker model defaults", () => {
		expect(DEFAULT_WORKFLOW_CONFIG.nodeConfigs.workerA.provider).toBe("openai-native")
		expect(DEFAULT_WORKFLOW_CONFIG.nodeConfigs.workerA.modelId).toBe("gpt-5.2-codex")

		expect(DEFAULT_WORKFLOW_CONFIG.nodeConfigs.workerB.provider).toBe("anthropic")
		expect(DEFAULT_WORKFLOW_CONFIG.nodeConfigs.workerB.modelId).toBe("claude-sonnet-4-20250514")
	})

	it("should have correct verifier model defaults", () => {
		expect(DEFAULT_WORKFLOW_CONFIG.nodeConfigs.verifier2.provider).toBe("anthropic")
		expect(DEFAULT_WORKFLOW_CONFIG.nodeConfigs.verifier2.modelId).toBe("claude-sonnet-4-20250514")
	})

	it("should have correct retry defaults", () => {
		expect(DEFAULT_WORKFLOW_CONFIG.maxRetries).toBe(2)
	})

	it("should have correct picker scoring weights", () => {
		const weights = DEFAULT_WORKFLOW_CONFIG.pickerScoringWeights
		expect(weights.requirementFit).toBe(0.35)
		expect(weights.patchQuality).toBe(0.25)
		expect(weights.safetySecurity).toBe(0.25)
		expect(weights.maintainability).toBe(0.15)

		// Weights should sum to 1
		const sum = weights.requirementFit + weights.patchQuality + weights.safetySecurity + weights.maintainability
		expect(sum).toBe(1.0)
	})
})
