import { LoomCodeWorkflowConfig } from "@shared/loomcode/workflow"

export const DEFAULT_LOOMCODE_WORKFLOW_CONFIG: LoomCodeWorkflowConfig = {
	taskIntake: { provider: "openai", modelId: "gpt-5-codex" },
	orchestrator: { provider: "openai", modelId: "gpt-5-codex" },
	todoSplitter: { provider: "openai", modelId: "gpt-5-codex" },
	workerA: { provider: "openai", modelId: "gpt-5-codex" },
	workerB: { provider: "anthropic", modelId: "claude-opus-4-1-20250805" },
	workerAOutput: { provider: "anthropic", modelId: "claude-opus-4-1-20250805" },
	workerBOutput: { provider: "openai", modelId: "gpt-5-codex" },
	verifier1: { provider: "openai", modelId: "gpt-5-codex" },
	verifier2: { provider: "anthropic", modelId: "claude-opus-4-1-20250805" },
	picker: { provider: "openai", modelId: "gpt-5-codex" },
	finalVerifier: { provider: "openai", modelId: "gpt-5-codex" },
	maxRetries: 2,
	maxConcurrentTodos: 2,
	maxConcurrentWorkersPerTodo: 2,
	perProviderConcurrency: {},
	perNodeTimeoutMs: {},
	pickerWeights: {
		requirementFit: 0.35,
		patchQuality: 0.3,
		safetySecurity: 0.2,
		maintainability: 0.15,
	},
}
