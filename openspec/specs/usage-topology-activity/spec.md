# usage-topology-activity Specification

## Purpose

Defines provider node inclusion (`llm`, `embedding`, `systemone`) and real-time SSE `event: activity` edge/node animation tracking across chat, System One, Smart Router, and embeddings on the Usage & Analytics topology graph.

## Requirements

### Requirement: Topology Graph Inclusion of LLM, Embedding, and System One Providers
The Usage & Analytics topology graph SHALL render nodes for all active connected providers and all enabled non-hidden `noAuth` providers whose `serviceKinds` include `"llm"`, `"embedding"`, or `"systemone"` (or omit `serviceKinds`, defaulting to `"llm"`), while excluding `hidden: true` providers and media-only providers limited to `tts`, `stt`, `webSearch`, `webFetch`, `image`, `video`, or `music`.

#### Scenario: Local Ollaya and embedding-only providers appear on the topology graph
- **WHEN** `ollaya` (`serviceKinds: ["systemone"]`, `noAuth: true`) is enabled and `selfhosted-embedding` (`serviceKinds: ["embedding"]`) has an active connection
- **THEN** both `ollaya` and `selfhosted-embedding` render as nodes connected to the central `9Router` node
- **AND** `noAuth` providers limited to `tts`, `stt`, or `webSearch` (such as `edge-tts` and `searxng`) do not appear on the overview topology graph.

#### Scenario: Disabled noAuth provider is excluded from the topology graph
- **WHEN** `'OpenCode Free'` (`opencode`) is listed in `settings.disabledProviders`
- **THEN** `UsageStats` omits `opencode` from the topology `providers` array
- **AND** enabled `ollaya` remains visible on the topology graph.

### Requirement: Real-Time Activity Tracking for System One, Smart Router, and Embeddings
9Router SHALL invoke `trackPendingRequest` on every in-flight `/v1/systemone`, Smart Router (`/internal/smart-router`), and `/v1/embeddings` upstream attempt so `/api/usage/stream` synchronously emits SSE `event: activity` frames for the active provider without waiting for post-completion usage persistence.

#### Scenario: System One and Smart Router emit per-hop activity events across failover
- **WHEN** a `/v1/systemone` or Smart Router request targets `ollaya/pplx-decider:flash-fp16`, local Ollaya fails, and Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` serves the decision
- **THEN** `trackPendingRequest` starts and finishes an active handle for `"ollaya"` (recording error status on non-abort failure) and subsequently starts and finishes an active handle for `"openrouter"`
- **AND** `/api/usage/stream` pushes SSE `event: activity` frames for `"ollaya"` followed by `"openrouter"`.

#### Scenario: Caller abort does not trigger false provider error highlight
- **WHEN** a caller aborts an in-flight `/v1/systemone` or Smart Router evaluation via `AbortSignal`
- **THEN** the active `trackPendingRequest` handle finishes with `failed = false`
- **AND** the provider is not marked as `errorProvider` on the topology graph.

#### Scenario: Embeddings requests emit activity without modifying embeddingsCore
- **WHEN** a client sends `POST /v1/embeddings` targeting `openrouter/perplexity/pplx-embed-v1-0.6b` or `ollama-local/*`
- **THEN** `handleEmbeddings` acquires a `trackPendingRequest` handle before invoking `handleEmbeddingsCore` and releases it in a `finally` block
- **AND** `/api/usage/stream` pushes an SSE `event: activity` frame for that embedding provider while `open-sse/handlers/embeddingsCore.js` retains zero `src/` imports and preserves `9ROUTER-INV-8`.

### Requirement: Sub-Second Activity Flash Hold and Rapid-Burst Extension
The Usage & Analytics client SHALL hold each provider's active edge and node animation for at least `500ms` (`MIN_ACTIVITY_FLASH_MS = 500`) after activity is observed and SHALL extend the hold deadline when a subsequent activity event arrives for an already-visible provider.

#### Scenario: Sub-40ms local Ollaya request remains visibly animated for 500ms
- **WHEN** SSE delivers `event: activity` with `["ollaya"]` followed `30ms` later by `[]`
- **THEN** `UsageStats` keeps `"ollaya"` in `activeProviders` for at least `500ms` from the start event so node glow (`300ms`) and edge energy orbs (`400-560ms`) complete a visible cycle.

#### Scenario: Back-to-back fast requests extend the active flash window
- **WHEN** a second `event: activity` containing `["ollaya"]` arrives `400ms` after the first request while `"ollaya"` is still within its initial `500ms` hold window and finishes `30ms` later
- **THEN** `UsageStats` refreshes `visibleUntil` for `"ollaya"` to `now + 500ms` instead of expiring on the first request's stale deadline.

### Requirement: Static Topology Nodes with Visible Active Count Consistency
`ProviderTopology` SHALL render only the static configured and enabled `noAuth` provider nodes passed in `providers` (without mounting transient failover nodes) and SHALL compute the central `RouterNode` `activeCount` strictly from active provider IDs that match a rendered node.

#### Scenario: Unconfigured failover target does not inflate RouterNode activeCount
- **WHEN** `activeProviders` contains `"opencode-zen"` from a Hop 2 failover while `"opencode-zen"` is not present in the rendered `providers` list
- **THEN** `ProviderTopology` does not mount a transient `"opencode-zen"` node or trigger a layout jump
- **AND** `RouterNode` displays `activeCount` equal to the number of active providers matching rendered nodes (`0` if no rendered node is active).
