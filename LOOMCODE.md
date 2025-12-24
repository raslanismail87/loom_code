# LoomCode

> Multi-agent autonomous coding with intelligent verification

LoomCode enhances [Cline](https://github.com/cline/cline) with a sophisticated multi-agent workflow system that uses parallel workers, multiple verifiers, and intelligent picking to produce higher quality code changes.

## How It Works

LoomCode replaces Cline's single-agent task execution with a multi-stage workflow:

```mermaid
graph LR
    User([User]) --> Intake[Agent 1: Task Intake]
    Intake --> Orchestrator[Orchestrator]
    Orchestrator --> Todo[Break into TODO list]

    subgraph Processing_Loop [Per TODO Item]
        Todo -->|each TODO| WorkerB[Worker B <br/> Model: Claude Opus]
        Todo -->|each TODO| WorkerA[Worker A <br/> Model: GPT-5.2 Codex]

        WorkerB --> B_Out[Worker B Output <br/> Model: GPT-5.2 Codex]
        WorkerA --> A_Out[Worker A Output <br/> Model: Claude Opus]

        B_Out --> Verifier2[Verifier 2: Verify all worker outputs <br/> Model: Claude Opus]
        B_Out --> Verifier1[Verifier 1: Verify all worker outputs]

        A_Out --> Verifier2
        A_Out --> Verifier1

        Verifier2 --> Picker[Picker: Choose best result]
        Verifier1 --> Picker
    end

    Picker --> FinalVer[Final Verifier]

    FinalVer -->|fail| Orchestrator
    FinalVer -->|pass| Write[Write/apply result to codebase]
```

## Workflow Stages

### 1. Task Intake
Analyzes user requests and produces a structured specification:
- **Spec**: Clear description of what needs to be done
- **Constraints**: Technical and business constraints
- **Success Criteria**: Measurable criteria for completion
- **Non-Goals**: Explicit scope boundaries

### 2. Orchestrator
Breaks the task specification into actionable TODO items:
- Each TODO is independently implementable
- Includes acceptance checks for verification
- Orders by dependency

### 3. Parallel Workers
For each TODO, multiple workers generate candidates in parallel:
- **Worker A**: Uses GPT-5.2 Codex (OpenAI-native) by default
- **Worker B**: Uses Claude Opus (Anthropic) by default
- Each produces a complete implementation with unified diffs

### 4. Output Normalization
Each worker's output goes through a normalization step:
- **A_Out**: Normalizes Worker A output (uses GPT-5.2 Codex)
- **B_Out**: Normalizes Worker B output (uses Claude Opus)
- Ensures strict JSON schema compliance
- Validates unified diff formatting

### 5. Dual Verification
Two independent verifiers score each candidate:
- **Verifier 1**: Configurable model
- **Verifier 2**: Claude Opus by default

Each verifier scores on:
- **Patch Quality** (0-10): Code quality of changes
- **Requirement Fit** (0-10): How well it meets requirements
- **Safety/Security** (0-10): Security considerations
- **Maintainability** (0-10): Long-term code health
- **Blockers**: Critical issues that must be fixed

### 6. Picker
Selects the best candidate using weighted scoring:

| Metric | Default Weight |
|--------|---------------|
| Requirement Fit | 35% |
| Patch Quality | 25% |
| Safety/Security | 25% |
| Maintainability | 15% |

**Tie-breakers** (in order):
1. Fewer blockers
2. Smaller diff size
3. Higher requirement fit

### 7. Final Verifier
Evaluates the combined solution:
- **PASS**: Changes proceed to user approval
- **FAIL**: Returns to Orchestrator with structured feedback

### 8. User Approval
Before any changes are applied:
- Combined diff is presented to user
- Explicit approval required
- Original Cline safety model preserved

## Configuration

LoomCode is configured through the workflow configuration system:

```typescript
import { WorkflowConfig, DEFAULT_WORKFLOW_CONFIG } from './loomcode/workflow/config';

const config: Partial<WorkflowConfig> = {
  // Enable/disable the workflow
  enabled: true,

  // Retry configuration
  maxRetries: 2,

  // Concurrency limits
  maxConcurrentTodos: 3,
  maxConcurrentWorkersPerTodo: 2,

  // Per-provider concurrency limits
  providerConcurrencyLimits: {
    anthropic: 5,
    openai: 5,
    "openai-native": 5,
  },

  // Picker scoring weights (must sum to 1.0)
  pickerScoringWeights: {
    requirementFit: 0.35,
    patchQuality: 0.25,
    safetySecurity: 0.25,
    maintainability: 0.15,
  },

  // Node-specific model configurations
  nodeConfigs: {
    workerA: {
      provider: "openai-native",
      modelId: "gpt-5.2-codex",
    },
    workerB: {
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
    finalVerifier: {
      provider: "anthropic",
      modelId: "claude-sonnet-4-20250514",
    },
  },

  // Timeouts per node (ms)
  nodeTimeouts: {
    taskIntake: 60000,
    orchestrator: 60000,
    workerA: 300000,
    workerB: 300000,
    verifier1: 120000,
    verifier2: 120000,
    finalVerifier: 120000,
  },
};
```

## Extending the Workflow

### Adding More Workers

The system is designed to support additional workers:

1. Add new worker configuration to `nodeConfigs`:
```typescript
workerC: {
  provider: "gemini",
  modelId: "gemini-2.0-flash",
},
```

2. Add corresponding normalizer:
```typescript
outputNormalizerC: {
  provider: "gemini",
  modelId: "gemini-2.0-flash",
},
```

3. Update the workflow runner to include the new worker in parallel execution.

### Custom Verifiers

Add specialized verifiers by:

1. Extending the `VerifierAgent` class
2. Adding custom scoring logic
3. Registering in the workflow configuration

## Data Contracts

All node boundaries are enforced with strict Zod schemas:

### Task Intake Output
```typescript
{
  spec: string,
  constraints: string[],
  successCriteria: string[],
  nonGoals: string[]
}
```

### TODO List
```typescript
{
  todos: [{
    id: string,
    title: string,
    acceptanceChecks: string[]
  }]
}
```

### Worker Candidate
```typescript
{
  summary: string,
  unifiedDiff: string,
  touchedFiles: string[],
  validationSteps: string[],
  confidence: number,  // 0..1
  assumptions?: string[],
  risks?: string[]
}
```

### Verifier Report
```typescript
{
  validity: {
    buildsLikely: boolean,
    testsSuggested: string[],
    risks: string[]
  },
  patchQuality: number,      // 0..10
  requirementFit: number,    // 0..10
  safetySecurity: number,    // 0..10
  maintainability: number,   // 0..10
  blockers: string[],
  notes: string[]
}
```

### Picker Output
```typescript
{
  chosen: {
    candidateSource: "WorkerA" | "WorkerB",
    finalDiff: string,
    rationale: string
  },
  rejected: [{
    candidateSource: "WorkerA" | "WorkerB",
    reason: string
  }]
}
```

### Final Verifier Output
```typescript
{
  pass: boolean,
  reasons: string[],
  redoTodoIds: string[]
}
```

## UI Components

LoomCode adds workflow visualization components:

- **WorkflowProgress**: Overall status and progress
- **TodoList**: Interactive TODO items with status
- **CandidateComparison**: Side-by-side candidate comparison
- **WorkflowPanel**: Main container with tabs for overview, TODOs, comparison, and logs

## Testing

Run the workflow tests:

```bash
npm run test:unit -- src/loomcode/workflow
```

Tests cover:
- Schema validation
- Picker scoring and tie-breaking
- Configuration merging
- Retry handling

## Architecture

```
src/loomcode/
├── workflow/
│   ├── schemas/          # Zod schemas for all data contracts
│   ├── config/           # Configuration types and management
│   ├── runner/           # Workflow execution engine
│   │   ├── WorkflowRunner.ts
│   │   ├── ProviderManager.ts
│   │   └── types.ts
│   ├── agents/           # Agent implementations
│   │   ├── BaseAgent.ts
│   │   ├── TaskIntakeAgent.ts
│   │   ├── OrchestratorAgent.ts
│   │   ├── WorkerAgent.ts
│   │   ├── OutputNormalizerAgent.ts
│   │   ├── VerifierAgent.ts
│   │   ├── PickerAgent.ts
│   │   └── FinalVerifierAgent.ts
│   ├── integration/      # Cline integration
│   │   ├── ClineApiAdapter.ts
│   │   ├── WorkflowIntegration.ts
│   │   └── WorkflowEventEmitter.ts
│   └── __tests__/        # Tests
└── branding.ts           # LoomCode branding constants

webview-ui/src/components/workflow/
├── WorkflowState.ts      # UI state types
├── WorkflowProgress.tsx  # Progress display
├── TodoList.tsx          # TODO list display
├── CandidateComparison.tsx # Candidate comparison
└── WorkflowPanel.tsx     # Main container
```

## License

LoomCode is based on Cline, licensed under Apache-2.0.
Copyright (c) Cline Bot Inc.

See [LICENSE](LICENSE) for full license text.

## Attribution

LoomCode is a fork of [Cline](https://github.com/cline/cline). We maintain all original attribution and license notices as required by the Apache-2.0 license.
