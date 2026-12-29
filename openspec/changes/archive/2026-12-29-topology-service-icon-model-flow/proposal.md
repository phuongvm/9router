# Proposal

## Why

The Usage & Analytics provider topology graph currently transmits only bare provider IDs (`string[]`) over SSE `event: activity` and renders unlabeled `400-560ms` energy orbs with a `500ms` flash hold, leaving operators unable to tell which service kind (`llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music`/`ttm`, `image`, `imageToText`, `tts`, `stt`, `video`) or exact resolved leaf model is executing on an active provider edge. Additionally, six runtime service handlers (`fetch`, `search`, `imageGeneration`, `tts`, `stt`, `videoGeneration`) and vision-bearing chat requests (`imageToText`) do not emit live activity metadata at all.

## What Changes

- **Preserve Static Topology Node Inclusion (Commander-Locked Invariant)**: Keep `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` unchanged so the overview topology graph never mounts media-only or transient failover provider nodes and `RouterNode.activeCount` continues counting strictly rendered nodes.
- **Enriched Activity Tracking Pipeline (`usageRepo.js` + `/api/usage/stream`)**:
  - Extend `trackPendingRequest(model, provider, connectionId, started, error = false, serviceKind = "llm")` with an optional 6th `serviceKind` parameter (normalizing `"ttm"` to `"music"` and empty/unknown values to `"llm"`).
  - Keep `getActiveProviders()` returning `string[]` for backward compatibility, and export `getActiveActivities()` returning deduplicated `{ provider, model, serviceKind, count }[]` entries aggregated across connections.
  - Emit `statsEmitter.emit("activity")` on every request start and finish so concurrent `count` transitions (`×2` -> `×1`) push synchronously on SSE `event: activity`.
  - Update `UsageStats.js` SSE client normalization to accept both enriched `{ provider, model, serviceKind, count }[]` frames and legacy `string[]` frames.
- **Post-Combo Resolved Leaf Instrumentation Across All Service Handlers**:
  - Pass explicit `serviceKind` at existing post-combo leaf sites: `open-sse/handlers/chatCore.js` (`llm`, `imageToText` via `modelType === "imageToText"` or vision input detection after explicit `imageGen`/`tts`/`music` checks, chat-routed `image`, `tts`, and `music`/`ttm`), `src/sse/handlers/embeddings.js` (`embedding`, keeping `open-sse/handlers/embeddingsCore.js` untouched per `9ROUTER-INV-8`), and `src/sse/services/systemoneActivity.js` (`systemone`, keeping `open-sse/handlers/systemoneCore.js` untouched with zero `src/` imports and zero provider literals).
  - Add post-combo `try/finally` leaf tracking in `src/sse/handlers/{fetch,search,imageGeneration,tts,stt,videoGeneration}.js` (`webFetch`, `webSearch`, `image`, `tts`, `stt`, `video`, threading `signal` cleanly into `handleSingleModelTts` and `handleSingleModelImage`), guaranteeing combo names are never emitted on active edges.
- **Readable Activity Flash Hold & Per-Flow Burst Extension (`UsageStats.js`)**:
  - Raise `MIN_ACTIVITY_FLASH_MS` from `500` to `2500` (`1.67×` full readable `1.5s` transit cycles) and track hold deadlines per `(provider, serviceKind, model)` tuple so fast local calls remain clearly legible and rapid bursts extend visibility cleanly.
- **Traveling Service-Kind Icon + Leaf Model Badge on Active Edges (`ProviderTopology.js`)**:
  - Render upright pure-SVG theme-adaptive `compact-badge` pills (`rx=6`, `height=21`, `scale(1.15)`, `var(--color-surface)` + `14%` service-kind accent tint + `1.5px` accent border, `<animateMotion dur="1.5s" repeatCount="indefinite" path={edgePath}>`, upright without `rotate="auto"`) displaying a 12×12 scaled `16×16` vector service-kind icon (all 11 kinds + `"ttm"` alias) and the exact resolved leaf model name (tail-truncated at `maxLen = 27` with full tooltip and optional `×N` concurrency suffix), looping repeatedly from `9Router` center -> `ProviderNode` until the edge animation completes.
  - Support up to `3` staggered concurrent badges per edge (`0s`, `0.5s`, `1.0s` offsets plus `+K` overflow indicator) and a static midpoint badge fallback (`labelX, labelY`) with zero `<animateMotion>` elements when `prefers-reduced-motion: reduce` is active.

## Capabilities

### New Capabilities

_(None — all requirements extend the cohesive `usage-topology-activity` capability.)_

### Modified Capabilities

- `usage-topology-activity`: Upgrade real-time SSE activity tracking from bare provider IDs to post-combo resolved `{ provider, model, serviceKind, count }` leaf records across all 11 service kinds; replace the `500ms` sub-second flash hold requirement with a `2500ms` readable per-flow hold and burst extension; add traveling upright SVG `compact-badge` service-kind icon + resolved leaf model edge animation (`dur="1.5s"`) looping `9Router -> ProviderNode` (with `[0, 0.5, 1.0]s` concurrency staggering and reduced-motion static fallback) while preserving static `GRAPH_SERVICE_KINDS = {"llm", "embedding", "systemone"}` node inclusion and `activeCount` consistency.

## Impact

- **Backend Activity & Handlers**: `src/lib/db/repos/usageRepo.js`, `src/lib/db/index.js`, `src/lib/usageDb.js`, `src/app/api/usage/stream/route.js`, `open-sse/handlers/chatCore.js`, `src/sse/handlers/embeddings.js`, `src/sse/services/systemoneActivity.js`, and `src/sse/handlers/{fetch,search,imageGeneration,tts,stt,videoGeneration}.js`.
- **Dashboard UI**: `src/shared/components/UsageStats.js`, `src/app/(dashboard)/dashboard/usage/components/ProviderTopology.js`, and new pure SVG icon/formatting helper `src/app/(dashboard)/dashboard/usage/components/serviceKindIcons.js`.
- **Tests**: Extend `tests/unit/usage-topology-activity.test.js` (and keep `tests/unit/embeddingsCore.test.js`, `tests/unit/ollama-local-embeddings.test.js`, and `tests/unit/ollaya-systemone-provider.test.js` green).
- **Invariants Preserved (`9ROUTER-INV-1..9`)**: Zero changes to `open-sse/handlers/embeddingsCore.js` (`9ROUTER-INV-8`, zero `src/` imports) or `open-sse/handlers/systemoneCore.js` (zero `src/` imports, zero provider literals); zero new routes for `music`/`ttm` or `imageToText`; backward compatibility maintained for `getActiveProviders()` (`string[]`) and legacy SSE `string[]` frames.
- **Knowledge Base Blast-Radius Docs (Phase 5 Post-Archive Refresh)**: `blueprint-9router-srs`, `blueprint-9router-architecture`, `blueprint-9router-manual` (on-disk `openspec/specs/usage-topology-activity/spec.md` and live source remain authoritative).
