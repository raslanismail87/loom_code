/**
 * LoomCode Branding Constants
 *
 * Central location for all LoomCode branding strings and assets.
 * This file should be used whenever displaying the product name
 * or related branding elements.
 *
 * Note: Cline attribution is maintained as required by Apache-2.0 license.
 */

export const LOOMCODE_BRANDING = {
	// Product name
	productName: "LoomCode",
	productNameShort: "LoomCode",

	// Tagline
	tagline: "Multi-agent autonomous coding with intelligent verification",

	// Description
	description:
		"LoomCode enhances Cline with a multi-agent workflow system that uses parallel workers, multiple verifiers, and intelligent picking to produce higher quality code changes.",

	// Based on attribution
	basedOn: "Based on Cline (https://github.com/cline/cline)",

	// Version info
	version: "1.0.0",

	// Workflow description
	workflowDescription: `
LoomCode Workflow:
1. Task Intake: Analyzes and structures user requests
2. Orchestrator: Breaks tasks into actionable TODOs
3. Parallel Workers: Multiple AI models work on each TODO
4. Output Normalization: Ensures consistent diff formatting
5. Dual Verification: Two verifiers score each candidate
6. Intelligent Picker: Selects the best solution based on scores
7. Final Verification: Validates the combined solution
8. User Approval: Changes are applied only after explicit approval
`,

	// Default model assignments
	defaultModels: {
		workerA: "GPT-5.2 Codex (OpenAI)",
		workerB: "Claude Opus (Anthropic)",
		verifier1: "Configurable (default: strong verifier)",
		verifier2: "Claude Opus (Anthropic)",
		finalVerifier: "Configurable (default: strong verifier)",
	},

	// Feature highlights
	features: [
		"Multi-agent parallel processing for faster, more diverse solutions",
		"Dual verification system catches more issues",
		"Intelligent picking with weighted scoring and tie-breaking",
		"Retry loop with structured feedback for self-healing",
		"Full user approval required before any changes",
		"Detailed audit logging of all workflow steps",
		"Configurable model routing for each agent role",
	],

	// License notice
	licenseNotice: `
LoomCode is based on Cline, licensed under Apache-2.0.
Copyright (c) Cline Bot Inc.
See LICENSE file for full license text.
`,
} as const

export type LoomCodeBranding = typeof LOOMCODE_BRANDING
