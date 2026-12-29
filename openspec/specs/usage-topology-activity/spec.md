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
9Router SHALL invoke `trackPendingRequest` with the resolved leaf model and explicit `serviceKind` (`"systemone"` or `"embedding"`) on every in-flight `/v1/systemone`, Smart Router (`/internal/smart-router`), and `/v1/embeddings` upstream attempt so `/api/usage/stream` synchronously emits enriched SSE `event: activity` frames without modifying core isolation boundaries.

#### Scenario: System One and Smart Router emit per-hop activity events across failover
- **WHEN** a `/v1/systemone` or Smart Router request targets `ollaya/pplx-decider:flash-fp16`, local Ollaya fails, and Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` serves the decision
- **THEN** `trackPendingRequest` starts and finishes an active handle for `"ollaya"` with `model = "pplx-decider:flash-fp16"` and `serviceKind = "systemone"` (recording error status on non-abort failure) and subsequently starts and finishes an active handle for `"openrouter"` with `model = "perplexity/pplx-decider-v1.3:free"` and `serviceKind = "systemone"`
- **AND** `/api/usage/stream` pushes enriched SSE `event: activity` frames for `"ollaya"` followed by `"openrouter"` while `open-sse/handlers/systemoneCore.js` retains zero `src/` imports and zero provider literals.

#### Scenario: Caller abort does not trigger false provider error highlight
- **WHEN** a caller aborts an in-flight `/v1/systemone` or Smart Router evaluation via `AbortSignal`
- **THEN** the active `trackPendingRequest` handle finishes with `failed = false`
- **AND** the provider is not marked as `errorProvider` on the topology graph.

#### Scenario: Embeddings requests emit activity without modifying embeddingsCore
- **WHEN** a client sends `POST /v1/embeddings` targeting `openrouter/perplexity/pplx-embed-v1-0.6b` or `ollama-local/*`
- **THEN** `handleEmbeddings` acquires a `trackPendingRequest` handle with `serviceKind = "embedding"` and the resolved leaf model before invoking `handleEmbeddingsCore` and releases it in a `finally` block
- **AND** `/api/usage/stream` pushes an enriched SSE `event: activity` frame for that embedding provider while `open-sse/handlers/embeddingsCore.js` retains zero `src/` imports and preserves `9ROUTER-INV-8`.

### Requirement: Static Topology Nodes with Visible Active Count Consistency
`ProviderTopology` SHALL render only the static configured and enabled `noAuth` provider nodes passed in `providers` (strictly `GRAPH_SERVICE_KINDS = {"llm", "embedding", "systemone"}`, without mounting transient failover or media-only nodes) and SHALL compute the central `RouterNode` `activeCount` strictly from active provider IDs matching a rendered node.

#### Scenario: Unconfigured failover target does not inflate RouterNode activeCount
- **WHEN** active SSE activity contains `"opencode-zen"` from a Hop 2 failover while `"opencode-zen"` is not present in the rendered `providers` list
- **THEN** `ProviderTopology` does not mount a transient `"opencode-zen"` node or trigger a layout jump
- **AND** `RouterNode` displays `activeCount` equal to the number of active providers matching rendered nodes (`0` if no rendered node is active).

#### Scenario: Active media-only provider activity does not mount transient nodes or inflate activeCount
- **WHEN** SSE emits an enriched activity frame for a media-only provider excluded from `GRAPH_SERVICE_KINDS` (such as `edge-tts` with `serviceKind: "tts"` or `searxng` with `serviceKind: "webSearch"`)
- **THEN** `ProviderTopology` does not mount a transient node for that provider
- **AND** `RouterNode` `activeCount` ignores that provider while rendered multi-kind nodes (such as `openai` or `gemini` serving `tts`, `image`, or `webSearch`) animate normally.

### Requirement: Enriched Post-Combo Leaf Activity Tracking Across All Service Handlers
9Router SHALL record each active upstream request at its post-combo resolved leaf seam with exact resolved leaf model, canonical provider ID, normalized serviceKind (`llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music`, `image`, `imageToText`, `tts`, `stt`, `video`; normalizing `ttm` to `music`), and concurrency count, streaming enriched activity frames over SSE while keeping `getActiveProviders()` backward compatible.

#### Scenario: Combo resolution emits exact leaf model and never combo name
- **WHEN** a client sends a request targeting a combo (such as `my-smart-combo`) that resolves to leaf provider `"openrouter"` and leaf model `"anthropic/claude-sonnet-4-6"`
- **THEN** `trackPendingRequest` is invoked after combo expansion with `provider = "openrouter"`, `model = "anthropic/claude-sonnet-4-6"`, and the resolved `serviceKind`
- **AND** `/api/usage/stream` emits `event: activity` containing `{ provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 1 }` and never emits `"my-smart-combo"`.

#### Scenario: Vision and chat-routed media requests classify serviceKind accurately
- **WHEN** a `/v1/chat/completions`, `/v1/messages`, or `/v1/responses` request carries image/vision input blocks or targets a model classified as `imageToText`, `imageGen`/`image`, `tts`, or `music`/`ttm`
- **THEN** `handleChatCore` classifies `serviceKind` before modality stripping using deterministic precedence (`modelType === "imageToText"` -> `image` -> `tts` -> `music` -> vision input `imageToText` -> `llm`)
- **AND** `getActiveActivities()` emits that exact `serviceKind` paired with the resolved leaf model.

#### Scenario: Dedicated media, search, fetch, audio, and video handlers track leaf activity
- **WHEN** a client sends requests to `/v1/web/fetch`, `/v1/search`, `/v1/images/generations`, `/v1/audio/speech`, `/v1/audio/transcriptions`, or `POST /v1/videos/{generations,edits,extensions}`
- **THEN** each handler acquires a `trackPendingRequest` handle at its post-combo leaf dispatch site with the matching `serviceKind` (`webFetch`, `webSearch`, `image`, `tts`, `stt`, or `video`) and releases it in a `finally` block (with `failed = false` on caller abort)
- **AND** `/v1/web/fetch` uses virtual leaf model `"fetch"` (never leaking URLs/PII), `/v1/search` uses `searchViaChat.defaultModel || "search"` under canonical `providerId`, and `GET /v1/videos/[id]` polling does not emit repetitive activity flashes.

#### Scenario: Music alias ttm normalizes to music and concurrent requests update count live
- **WHEN** two concurrent in-flight requests share the same `(provider, serviceKind, model)` tuple or pass `serviceKind = "ttm"`
- **THEN** `trackPendingRequest` normalizes `"ttm"` to `"music"` and empty or unknown kinds to `"llm"`
- **AND** `statsEmitter` emits `"activity"` on every request start and finish so `getActiveActivities()` updates `count` live (`1 -> 2 -> 1 -> 0`) aggregated across connections.

#### Scenario: Enriched SSE stream preserves getActiveProviders backward compatibility
- **WHEN** active requests are tracked via `trackPendingRequest`
- **THEN** `getActiveProviders()` continues returning a deduplicated `string[]` of active provider IDs
- **AND** `/api/usage/stream` synchronously emits `event: activity` containing `JSON.stringify(getActiveActivities())`.

### Requirement: Readable Activity Flash Hold and Per-Flow Burst Extension
The Usage & Analytics client SHALL hold each active `(provider, serviceKind, model)` flow visible for at least `2500ms` (`MIN_ACTIVITY_FLASH_MS = 2500`), extend the hold deadline when repeated activity arrives for that flow, and normalize both enriched activity objects and legacy `string[]` SSE frames.

#### Scenario: Sub-40ms local Ollaya request remains visibly animated for 2500ms
- **WHEN** SSE delivers `event: activity` with `[{ provider: "ollaya", model: "pplx-decider:flash-fp16", serviceKind: "systemone", count: 1 }]` followed `30ms` later by `[]`
- **THEN** `UsageStats` keeps that `(ollaya, systemone, pplx-decider:flash-fp16)` flow visible for at least `2500ms` from the start event so a `1.5s` traveling badge completes at least one full legible pass.

#### Scenario: Back-to-back fast requests extend the active per-flow flash window
- **WHEN** a second `event: activity` for the same `(provider, serviceKind, model)` flow arrives `2000ms` after the first request while still inside the initial `2500ms` window and finishes `30ms` later
- **THEN** `UsageStats` extends `visibleUntil` for that flow to `now + 2500ms` instead of expiring on the first request's stale deadline.

#### Scenario: Legacy string-array SSE activity frames normalize cleanly
- **WHEN** SSE delivers a legacy `event: activity` payload formatted as `["ollaya"]`
- **THEN** `UsageStats` normalizes it to `{ provider: "ollaya", model: "", serviceKind: "llm", count: 1 }` and animates the `"ollaya"` edge without errors.

### Requirement: Traveling Service-Kind Icon and Leaf Model Pill Edge Animation
Active edges on rendered `ProviderTopology` nodes SHALL animate upright theme-adaptive SVG `compact-badge` pills (`rx=6`, `scale(1.15)`) containing a service-kind vector icon and tail-truncated leaf model name (`maxLen = 27`, plus `×N` badge when `count > 1`), looping repeatedly from `9Router` center to `ProviderNode` (`dur="1.5s"`) until edge animation completes, with staggered multi-flow display and reduced-motion static midpoint fallback.

#### Scenario: Active edge loops upright service-kind icon and leaf model pill from 9Router to ProviderNode
- **WHEN** a rendered provider node has an active flow `{ provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 2 }` and reduced motion is disabled
- **THEN** `TopologyEdge` renders a theme-adaptive pure-SVG `compact-badge` (`fill="var(--color-surface)"`, `14%` service accent tint, `strokeWidth=1.5`, `rx=6`, `scale(1.15)`) above the beam containing the `llm` vector icon and tail-truncated leaf model label (`maxLen = 27`) with `×2` (plus full `<title>` tooltip)
- **AND** animates the badge along `edgePath` (`9Router` -> `ProviderNode`) via `<animateMotion dur="1.5s" repeatCount="indefinite">` without `rotate="auto"` so text stays upright in every direction.

#### Scenario: All eleven service kinds and ttm alias resolve distinct vector icons
- **WHEN** `TopologyEdge` renders active flows for `llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music`, `ttm`, `image`, `imageToText`, `tts`, `stt`, and `video`
- **THEN** the icon registry resolves a valid 12×12 scaled `16×16` inline SVG vector icon and locked accent hex color for each of the 11 service kinds (mapping `ttm` to `music` and unknown values to `llm`)
- **AND** an empty `model` string renders an icon-only compact badge without broken spacing.

#### Scenario: Concurrent flows on one provider edge stagger pills and summarize overflow
- **WHEN** four distinct `(serviceKind, model)` flows are simultaneously active on the same rendered provider edge
- **THEN** `TopologyEdge` deterministically sorts flows, renders at most `3` animated badges with evenly staggered `begin` offsets across the `1.5s` cycle (`0s`, `0.5s`, `1s`), and surfaces a `+1` overflow indicator so no concurrency signal is lost.

#### Scenario: Reduced-motion mode renders static midpoint pill with zero animateMotion tags
- **WHEN** `prefers-reduced-motion: reduce` is active and a rendered provider node has active flows
- **THEN** `TopologyEdge` emits zero `<animateMotion>` elements
- **AND** renders a static upright `compact-badge` positioned at the bezier midpoint `(labelX, labelY)` (`scale(1.15)`) showing the primary flow's service-kind icon and leaf model label (plus `+N` if additional flows are active).
