/**
 * LoomCode Workflow Configuration Types
 *
 * Defines the configuration structure for the multi-agent workflow,
 * including model routing for each node.
 */

import { z } from "zod"

// ============================================================================
// Workflow Node Types
// ============================================================================

export const WorkflowNodeType = {
	TASK_INTAKE: "taskIntake",
	ORCHESTRATOR: "orchestrator",
	TODO_SPLITTER: "todoSplitter",
	WORKER_A: "workerA",
	WORKER_B: "workerB",
	OUTPUT_NORMALIZER_A: "outputNormalizerA",
	OUTPUT_NORMALIZER_B: "outputNormalizerB",
	VERIFIER_1: "verifier1",
	VERIFIER_2: "verifier2",
	PICKER: "picker",
	FINAL_VERIFIER: "finalVerifier",
} as const

export type WorkflowNodeType = (typeof WorkflowNodeType)[keyof typeof WorkflowNodeType]

// ============================================================================
// Node Model Configuration
// ============================================================================

export const NodeModelConfigSchema = z.object({
	provider: z.string().describe("API provider ID (e.g., 'anthropic', 'openai', 'openai-native')"),
	modelId: z.string().describe("Model ID for this provider"),
	// Optional overrides
	maxTokens: z.number().optional().describe("Max tokens for this node"),
	temperature: z.number().min(0).max(2).optional().describe("Temperature for this node"),
	timeoutMs: z.number().optional().describe("Timeout in milliseconds for this node"),
})

export type NodeModelConfig = z.infer<typeof NodeModelConfigSchema>

// ============================================================================
// Picker Scoring Weights
// ============================================================================

export const PickerScoringWeightsSchema = z.object({
	requirementFit: z.number().min(0).max(1).default(0.35),
	patchQuality: z.number().min(0).max(1).default(0.25),
	safetySecurity: z.number().min(0).max(1).default(0.25),
	maintainability: z.number().min(0).max(1).default(0.15),
})

export type PickerScoringWeights = z.infer<typeof PickerScoringWeightsSchema>

// ============================================================================
// Workflow Configuration
// ============================================================================

export const WorkflowConfigSchema = z.object({
	// Enable/disable the multi-agent workflow
	enabled: z.boolean().default(true),

	// Retry configuration
	maxRetries: z.number().min(0).max(10).default(2),

	// Concurrency limits
	maxConcurrentTodos: z.number().min(1).max(10).default(3),
	maxConcurrentWorkersPerTodo: z.number().min(2).max(10).default(2),

	// Per-provider concurrency limits
	providerConcurrencyLimits: z.record(z.string(), z.number()).default({
		anthropic: 5,
		openai: 5,
		"openai-native": 5,
	}),

	// Picker scoring weights
	pickerScoringWeights: PickerScoringWeightsSchema.default({
		requirementFit: 0.35,
		patchQuality: 0.25,
		safetySecurity: 0.25,
		maintainability: 0.15,
	}),

	// Node-specific model configurations
	nodeConfigs: z.object({
		// Task Intake - uses main configured model by default
		taskIntake: NodeModelConfigSchema.optional(),

		// Orchestrator - uses main configured model by default
		orchestrator: NodeModelConfigSchema.optional(),

		// TODO Splitter - shares config with orchestrator by default
		todoSplitter: NodeModelConfigSchema.optional(),

		// Worker A - Default: GPT-5.2 Codex (OpenAI-compatible)
		workerA: NodeModelConfigSchema.default({
			provider: "openai-native",
			modelId: "gpt-5.2-codex",
		}),

		// Worker B - Default: Claude Opus (Anthropic)
		workerB: NodeModelConfigSchema.default({
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		}),

		// Output Normalizer A - Default: GPT-5.2 Codex (per diagram: A_Out uses GPT-5.2 Codex)
		outputNormalizerA: NodeModelConfigSchema.default({
			provider: "openai-native",
			modelId: "gpt-5.2-codex",
		}),

		// Output Normalizer B - Default: Claude Opus (per diagram: B_Out uses Claude Opus)
		outputNormalizerB: NodeModelConfigSchema.default({
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		}),

		// Verifier 1 - Configurable, default to strong verifier
		verifier1: NodeModelConfigSchema.default({
			provider: "openai-native",
			modelId: "gpt-5.2-codex",
		}),

		// Verifier 2 - Default: Claude Opus (per diagram)
		verifier2: NodeModelConfigSchema.default({
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		}),

		// Picker - uses a fast model for decision making
		picker: NodeModelConfigSchema.default({
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		}),

		// Final Verifier - configurable, default to strong verifier
		finalVerifier: NodeModelConfigSchema.default({
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		}),
	}),

	// Default timeouts for each node type
	nodeTimeouts: z
		.object({
			taskIntake: z.number().default(60000),
			orchestrator: z.number().default(60000),
			todoSplitter: z.number().default(60000),
			workerA: z.number().default(300000),
			workerB: z.number().default(300000),
			outputNormalizerA: z.number().default(60000),
			outputNormalizerB: z.number().default(60000),
			verifier1: z.number().default(120000),
			verifier2: z.number().default(120000),
			picker: z.number().default(60000),
			finalVerifier: z.number().default(120000),
		})
		.default({}),
})

export type WorkflowConfig = z.infer<typeof WorkflowConfigSchema>

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_WORKFLOW_CONFIG: WorkflowConfig = WorkflowConfigSchema.parse({
	enabled: true,
	maxRetries: 2,
	maxConcurrentTodos: 3,
	maxConcurrentWorkersPerTodo: 2,
	providerConcurrencyLimits: {
		anthropic: 5,
		openai: 5,
		"openai-native": 5,
	},
	pickerScoringWeights: {
		requirementFit: 0.35,
		patchQuality: 0.25,
		safetySecurity: 0.25,
		maintainability: 0.15,
	},
	nodeConfigs: {
		workerA: {
			provider: "openai-native",
			modelId: "gpt-5.2-codex",
		},
		workerB: {
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		},
		outputNormalizerA: {
			provider: "openai-native",
			modelId: "gpt-5.2-codex",
		},
		outputNormalizerB: {
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		},
		verifier1: {
			provider: "openai-native",
			modelId: "gpt-5.2-codex",
		},
		verifier2: {
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		},
		picker: {
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		},
		finalVerifier: {
			provider: "anthropic",
			modelId: "claude-sonnet-4-20250514",
		},
	},
	nodeTimeouts: {
		taskIntake: 60000,
		orchestrator: 60000,
		todoSplitter: 60000,
		workerA: 300000,
		workerB: 300000,
		outputNormalizerA: 60000,
		outputNormalizerB: 60000,
		verifier1: 120000,
		verifier2: 120000,
		picker: 60000,
		finalVerifier: 120000,
	},
})

// ============================================================================
// Configuration Helpers
// ============================================================================

export function getNodeConfig(
	config: WorkflowConfig,
	nodeType: WorkflowNodeType,
	fallbackConfig?: NodeModelConfig,
): NodeModelConfig | undefined {
	const nodeConfigs = config.nodeConfigs as Record<string, NodeModelConfig | undefined>
	return nodeConfigs[nodeType] ?? fallbackConfig
}

export function getNodeTimeout(config: WorkflowConfig, nodeType: WorkflowNodeType): number {
	const timeouts = config.nodeTimeouts as Record<string, number>
	return timeouts[nodeType] ?? 60000
}

export function validateWorkflowConfig(config: unknown): WorkflowConfig {
	return WorkflowConfigSchema.parse(config)
}

export function mergeWorkflowConfig(base: WorkflowConfig, overrides: Partial<WorkflowConfig>): WorkflowConfig {
	return WorkflowConfigSchema.parse({
		...base,
		...overrides,
		nodeConfigs: {
			...base.nodeConfigs,
			...(overrides.nodeConfigs ?? {}),
		},
		nodeTimeouts: {
			...base.nodeTimeouts,
			...(overrides.nodeTimeouts ?? {}),
		},
		providerConcurrencyLimits: {
			...base.providerConcurrencyLimits,
			...(overrides.providerConcurrencyLimits ?? {}),
		},
		pickerScoringWeights: {
			...base.pickerScoringWeights,
			...(overrides.pickerScoringWeights ?? {}),
		},
	})
}
