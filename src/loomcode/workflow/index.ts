/**
 * LoomCode Workflow Module
 *
 * Multi-agent workflow system for LoomCode.
 * Implements the workflow graph as defined in the product specification.
 *
 * Workflow Graph:
 * User -> Task Intake -> Orchestrator -> TODO Splitter
 *
 * Per TODO:
 *   -> Worker A (GPT-5.2 Codex) -> A_Out Normalizer -> Verifiers
 *   -> Worker B (Claude Opus)   -> B_Out Normalizer -> Verifiers
 *   -> Picker -> Final Verifier
 *
 * Final Verifier:
 *   - PASS -> Apply changes (with user approval)
 *   - FAIL -> Return to Orchestrator (bounded retries)
 */

// Agents
export * from "./agents"

// Configuration
export * from "./config"
// Integration
export * from "./integration"
// Runner
export * from "./runner"
// Schemas
export * from "./schemas"
