# Design: Topology Service-Kind Icon & Resolved Leaf Model Flow

## Context

See [proposal.md](./proposal.md) for motivation and capability scope, and [2026-12-29-topology-service-icon-model-flow-exploration.md](./explorations/2026-12-29-topology-service-icon-model-flow-exploration.md) for verified file:line evidence.

Graphify Phase 1 AST (`ac23f5c683`) and direct source inspection establish three central structural hubs for live topology activity:
1. `trackPendingRequest()` in `src/lib/db/repos/usageRepo.js:172-222` (re-exported via `src/lib/db/index.js:61-65` and `src/lib/usageDb.js:2-7`) feeding `src/app/api/usage/stream/route.js:36-43`.
2. `handleChatCore()` in `open-sse/handlers/chatCore.js:363` plus the sibling post-combo handlers in `src/sse/handlers/{embeddings,fetch,search,imageGeneration,tts,stt,videoGeneration}.js` and `src/sse/services/systemoneActivity.js:10-24`.
3. `UsageStats.js:8,338-373,500-509` and `ProviderTopology.js:146-390`.

**Hard Constraints (Non-Negotiable):**
- **Commander-Locked Static Node Set**: `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` (`src/shared/components/UsageStats.js:8`) MUST NOT change.
- **Core Isolation (`9ROUTER-INV-1..9`)**:
  - `open-sse/handlers/embeddingsCore.js` MUST remain untouched (`9ROUTER-INV-8`, zero `src/` imports).
  - `open-sse/handlers/systemoneCore.js` MUST remain untouched (zero `src/` imports, zero provider/model string literals).
  - `open-sse/handlers/{fetch/index,search/index,imageGenerationCore,ttsCore,sttCore,videoCore}.js` MUST remain untouched; all new leaf tracking lives at the `src/sse/handlers/*.js` adapter seam.
- **Leaf Model Guarantee**: Combo names MUST NEVER be passed to `trackPendingRequest`; all tracking calls occur strictly post-combo expansion.

## Goals / Non-Goals

**Goals:**
- Enrich live activity tracking with `(provider, model, serviceKind, count)` across all 11 service kinds (`llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music`/`ttm`, `image`, `imageToText`, `tts`, `stt`, `video`) with zero breaking changes to `getActiveProviders()` or legacy SSE clients.
- Render crisp, upright, pure-SVG theme-adaptive `compact-badge` pills (`rx=6`, `scale(1.15)`) carrying `[service-icon + leaf-model]` looping `9Router -> ProviderNode` (`dur="1.5s"`) on active rendered edges, with `2500ms` readable hold windows, deterministic multi-flow staggering (`[0, 0.5, 1.0]s`), and a static midpoint fallback under `prefers-reduced-motion: reduce`.
- Concentrate service-kind normalization, icon vector paths, model-label truncation, and edge pill layout into deep, unit-testable modules with zero Next.js runtime dependencies.

**Non-Goals:**
- Adding media-only providers (`edge-tts`, `searxng`, `brave-search`, `firecrawl`, `sdwebui`) to the static topology graph.
- Creating a new `/v1/audio/music` or `/v1/images/understanding` HTTP endpoint (only forward-compatible `"music"`/`"ttm"` normalization + icon support and vision detection in `chatCore.js`).
- Changing persistent SQLite usage tables or REST `/api/usage/stats` schemas.

## Architecture Updates

This change updates the live SSE activity telemetry and topology visualization architecture (relevant KB docs for Phase 5 post-archive refresh: `blueprint-9router-srs`, `blueprint-9router-architecture`, `blueprint-9router-manual`; on-disk `openspec/specs/usage-topology-activity/spec.md` remains authoritative).

```mermaid
flowchart LR
    subgraph Handlers["Post-Combo Leaf Adapters (Zero Core Coupling)"]
        Chat["open-sse/handlers/chatCore.js\nclassifyChatServiceKind(body, modelType, model)\nllm / imageToText / image / tts / music"]
        Embed["src/sse/handlers/embeddings.js\nserviceKind='embedding'\n(embeddingsCore.js untouched)"]
        Sys1["src/sse/services/systemoneActivity.js\nserviceKind='systemone'\n(systemoneCore.js untouched)"]
        Media["src/sse/handlers/{fetch,search,imageGeneration,\ntts,stt,videoGeneration}.js\nwebFetch / webSearch / image / tts / stt / video"]
    end

    subgraph Repo["src/lib/db/repos/usageRepo.js (Activity Module)"]
        Normalize["normalizeServiceKind(kind)\nttm -> music, default -> llm"]
        Track["trackPendingRequest(model, provider,\nconnectionId, started, error, serviceKind)"]
        Groups["pendingGroups Map\nkey=[connId, model, provider, serviceKind]"]
        Active["getActiveActivities()\n[{provider, model, serviceKind, count}]"]
        Legacy["getActiveProviders()\nstring[] (backward-compatible)"]
    end

    subgraph Stream["src/app/api/usage/stream/route.js"]
        SSE["SSE event: activity\nJSON(getActiveActivities())"]
    end

    subgraph UI["Dashboard Topology Visualization"]
        Flash["UsageStats.js\ncreateActivityFlashController()\nMIN_ACTIVITY_FLASH_MS = 2500ms\nper-(provider, serviceKind, model) hold"]
        Icons["serviceKindIcons.js (Deep Pure Module)\n11 locked 16x16 SVG icons + ttm alias\ntruncateModelLabel(maxLen=27, tail) + prepareEdgeFlowPills()"]
        Graph["ProviderTopology.js\nGRAPH_SERVICE_KINDS unchanged\nTopologyEdge SVG compact-badge scale(1.15) <animateMotion dur='1.5s'>\n9Router -> ProviderNode (upright badge)\nReduced-motion static midpoint badge"]
    end

    Chat & Embed & Sys1 & Media --> Track
    Track --> Normalize --> Groups
    Groups --> Active --> SSE --> Flash
    Groups --> Legacy
    Flash --> Graph
    Icons --> Graph
```

## Decisions

### 1. Deep-Module & Seam Placement (`codebase-design`)

We organize the design around four deep modules with narrow interfaces and real seams (avoiding shallow wrapper sprawl):

| Module | Seam Location | Interface (Narrow Surface) | Hidden Complexity (Depth) | Testability |
| :--- | :--- | :--- | :--- | :--- |
| **Activity Registry** | `src/lib/db/repos/usageRepo.js` | `normalizeServiceKind(kind)`, `trackPendingRequest(model, provider, connectionId, started, error, serviceKind)`, `getActiveActivities()`, `getActiveProviders()` | Keying `pendingGroups` by `[connId, model, provider, serviceKind]`, aggregating concurrent counts across `connectionId` by `(provider.toLowerCase(), serviceKind, model)`, live `statsEmitter.emit("activity")` on every start/finish, idle timeout & error highlight lifecycle | Direct Node/Vitest import without HTTP/DB mocks |
| **Chat Service-Kind Classifier** | `open-sse/handlers/chatCore.js` | Pure helper `resolveChatServiceKind({ body, modelType, model })` | Evaluates `detectRequiredCapabilities(body).has("vision")` BEFORE `stripUnsupportedModalities` mutates `body`; applies deterministic precedence (`modelType === "imageToText"` -> `image` -> `tts` -> `music` -> vision `imageToText` -> `llm`) so image-editing calls targeting `imageGen` models classify as `image` | Pure unit tests + existing `chatCore` tests |
| **Activity Flash Controller** | `src/shared/components/UsageStats.js` | `normalizeActivityPayload(raw)`, `createActivityFlashController({ onChange, flashMs, nowFn })` | Normalizing legacy `string[]` and enriched `{ provider, model, serviceKind, count }[]`, keying hold deadlines by `${provider.toLowerCase()}|${serviceKind}|${model}`, extending `visibleUntil = Math.max(prev, now + 2500)` on bursts, single-timer expiry scheduling | Deterministic Vitest fake-timer tests |
| **Service-Kind Icon & Pill Formatter** | `src/app/(dashboard)/dashboard/usage/components/serviceKindIcons.js` | `normalizeServiceKind(kind)`, `getServiceKindMeta(kind)`, `truncateModelLabel(model, maxLen)`, `prepareEdgeFlowPills(activities, maxPills)` | 11 locked inline `16×16` (`scale(0.75)` -> `12×12`) vector SVG geometries + accent hex colors + `"ttm"` alias, tail truncation (`MAX_MODEL_LABEL_LEN = 27`, stripping `vendor/` only when `raw.length > 27`), deterministic sort (`serviceKind`, `model`), `MAX_EDGE_PILLS = 3` staggering (`0s`, `0.5s`, `1s`), `×N` count suffix, `+K` overflow math, dynamic `compact-badge` width calculation | Pure JS module importable directly by Vitest (no DOM/JSX harness required) |

### 2. Backward-Compatible Activity Schema & Single Atomic SSE Frame
- **Choice**: Extend `trackPendingRequest` with optional 6th parameter `serviceKind = "llm"`; keep `getActiveProviders()` returning `string[]`; add `getActiveActivities()` returning `{ provider, model, serviceKind, count }[]` and re-export it through `src/lib/db/index.js` and `src/lib/usageDb.js`; emit `getActiveActivities()` on SSE `event: activity` in `src/app/api/usage/stream/route.js`.
- **Rationale**: Single atomic SSE frame avoids 1-frame UI tearing (edge lighting up before pill metadata arrives) and keeps synchronous push latency zero. Keeping `getActiveProviders()` untouched preserves all existing tests and callers. Normalizing both `string[]` and enriched object arrays in `UsageStats.js` prevents transient client errors during rolling upgrades.
- **Alternative Rejected**: Adding a second SSE event (`event: activity_detail`) — rejected because two separate frames introduce race/tearing states and double SSE serialization overhead.

### 3. Post-Combo Leaf Wiring & Resolved Frontier Decisions
- **Existing tracked handlers**:
  - `open-sse/handlers/chatCore.js`: compute `const serviceKind = resolveChatServiceKind({ body, modelType, model })` BEFORE `stripUnsupportedModalities(body, ...)` at line `174`, then pass `serviceKind` as the 6th arg to `trackPendingRequest(model, provider, connectionId, true, false, serviceKind)` at line `363`. Note: `detectRequiredCapabilities` lives in `open-sse/services/combo.js`, keeping `open-sse/` self-contained.
  - `src/sse/handlers/embeddings.js:128`: pass `"embedding"` as the 6th arg (`open-sse/handlers/embeddingsCore.js` untouched, preserving `9ROUTER-INV-8`).
  - `src/sse/services/systemoneActivity.js:17`: pass `"systemone"` as the 6th arg (`open-sse/handlers/systemoneCore.js` untouched, zero `src/` imports, zero provider literals).
- **Newly instrumented post-combo handlers (`try/finally` around upstream dispatch, threading `signal = request?.signal` into `handleSingleModelTts` and `handleSingleModelImage` so `failed = signal?.aborted ? false : attemptFailed` never references out-of-scope `request`)**:
  - `src/sse/handlers/fetch.js` (`noAuth` & credentialed loops): `serviceKind = "webFetch"`, virtual leaf `model = "fetch"` (never emits target URLs or PII).
  - `src/sse/handlers/search.js` (`noAuth` & credentialed loops): `serviceKind = "webSearch"`, leaf `model = resolvedProvider.searchViaChat?.defaultModel || "search"`, attributed to canonical `providerId` (**Frontier Decision #1 -> Option A**: preserves telemetry parity with `byProvider`/`usageHistory`; multi-kind nodes like `openai`, `gemini`, `xai`, `antigravity`, `kimi`, `minimax` already share their canonical `providerId`).
  - `src/sse/handlers/imageGeneration.js` (`noAuth` & credentialed loops): `serviceKind = "image"`, exact resolved leaf `model` (pass `signal: request?.signal` into `handleSingleModelImage`).
  - `src/sse/handlers/tts.js` (`noAuth`, `ollama-local` fallback, & credentialed loops): `serviceKind = "tts"`, exact resolved leaf `model` (pass `signal: request?.signal` into `handleSingleModelTts`).
  - `src/sse/handlers/stt.js` (`noAuth` & credentialed loops, spanning 401 refresh retry): `serviceKind = "stt"`, exact resolved leaf `model`.
  - `src/sse/handlers/videoGeneration.js` (`handleVideoCreate` `noAuth` & credentialed loops only): `serviceKind = "video"`, exact resolved leaf `model || action || "video"` (**Frontier Decision #2 -> Option A**: omit `handleVideoGet` polls to prevent repetitive `2.5s` flashing on every poll tick).
- **Legacy 5-arg finish fallback in `usageRepo.js`**: When `!started` is called without a handle (legacy 4/5-arg stop), match by `[connectionId, model, provider, normalizedKind]` first, and if absent and `serviceKind` was omitted, fall back to the first matching `(connectionId, model, provider)` entry so legacy stop callers never leak stale groups.

### 4. Commander-Locked Visual Spec: Flash Window (`2500ms`), Theme-Adaptive `compact-badge` (`scale(1.15)`), & `1.5s` Motion
- **Timing & Motion**: Set `MIN_ACTIVITY_FLASH_MS = 2500` (`src/shared/components/UsageStats.js:338`, `1.67×` full transit cycles) and animate traveling badges with `<animateMotion dur="1.5s" repeatCount="indefinite" path={edgePath} begin={`${beginSec}s`} />` (`calcMode="linear"`, explicitly omitting `rotate="auto"` so text stays horizontal and upright on all edge angles).
- **Paint Order (**Frontier Decision #3 -> Option A**)**: Retain the full underlying halo, mid plasma, hot white core, 3 energy orbs, and 2 sparks (`beamIntensity = "full"`), and render `<g className="topology-flow-pill">` LAST in SVG paint order so the badge floats crisply above the beam.
- **Exact `compact-badge` Geometry & Zero-JS Theme Adaptation**:
  - Unscaled box (`transform="scale(1.15)"` on the badge body `<g>`, scaling visually to `~24.15px` tall): `height = 21` (`y = -10.5`), `rx = 6`, `padX = 6.5`, `iconSize = 12` (`16×16` icon group transformed via `translate(cursorX, -6) scale(0.75)`), `iconToTextGap = 5` (`0` when `model === ""`), `fontSize = 11.5`, `fontWeight = 600`, monospace (`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`), `dominantBaseline="central"`, `y = 0.5`, `charWidthEstimate = 0.62 * 11.5` (`~7.13px`/char).
  - Theme-adaptive SVG rects using 9Router CSS variables (`globals.css` `--color-surface` `#ffffff` light / `#262626` dark, `--color-text-main` `#0a0a0a` light / `#ededed` dark):
    1. Outer surface `<rect>`: `fill="var(--color-surface)"`, `stroke={accentColor}`, `strokeWidth={1.5}`, `rx={6}`.
    2. Inner service tint `<rect>`: inset `0.75px` (`width - 1.5`, `height - 1.5`), `fill={accentColor}`, `fillOpacity={0.14}`, `rx={5}`.
    3. Label `<text>`: `fill="var(--color-text-main)"`; group drop shadow `filter: drop-shadow(0 1px 5px rgba(0,0,0,0.28))`.
  - Count (`×N` when `count > 1`) & Overflow (`+K` when `flows.length > 3`, or `+N` on reduced-motion midpoint badge when `flows.length > 1`) sub-chips: `badgeGap = 5`, `height = 16` (`y = -8`), `rx = 8`, `fontSize = 11`, `fontWeight = 700` (`countBadge`: `fill={accentColor}` `fillOpacity={0.24}` `stroke={accentColor}` `strokeWidth={0.9}` text `fill="var(--color-text-main)"`; `overflowBadge`: `fill="#e56a4a"` `fillOpacity={0.92}` text `fill="#ffffff"`).
- **Tail Truncation (`MAX_MODEL_LABEL_LEN = 27`)**: If `raw.length <= 27`, return `raw`; else if `raw.includes("/")`, take `tail = raw.slice(raw.lastIndexOf("/") + 1)` and return `tail` when `tail.length <= 27` or `${tail.slice(0, maxLen - 1)}…`; else `${raw.slice(0, maxLen - 1)}…`. Always emit `<title>` with the full untruncated leaf model name.
- **Locked 11-Service `16×16` Vector Icon Registry & Accent Palette (`ttm -> music`)**:
  - `llm` (`#3B82F6`): 4-point sparkle + corner plus (`M8 1.8l1.45 4.05L13.5 7.3l-4.05 1.45L8 12.8l-1.45-4.05L2.5 7.3l4.05-1.45Z` + `M12.7 2.2v2.2M11.6 3.3h2.2`)
  - `embedding` (`#14B8A6`): matrix brackets `M4.8 3H3v10h1.8M11.2 3H13v10h-1.8` + 4 dots `(6.4,6), (9.6,6), (6.4,10), (9.6,10)` (`r=1.05`)
  - `systemone` (`#818CF8`): fast System-1 bolt `M9.1 1.6L3.4 9h4.4l-.9 5.4L12.6 7H8.2l.9-5.4Z`
  - `webFetch` (`#06B6D4`): globe circle `r=5.6` + equator/meridians `M2.6 8h10.8M8 2.4c1.65 1.55 2.45 3.45 2.45 5.6S9.65 12.05 8 13.6C6.35 12.05 5.55 10.15 5.55 8S6.35 3.95 8 2.4Z`
  - `webSearch` (`#0EA5E9`): lens `(7,7,r=4.3)` + handle `M10.2 10.2L13.7 13.7` + center dot `(7,7,r=1.2)`
  - `music` / `ttm` (`#EC4899`): beamed eighth notes `M6.2 11.6V4.2l6.8-1.5v7.4` + noteheads `(4.5,11.6,r=1.75)` & `(11.3,10.1,r=1.75)`
  - `image` (`#F59E0B`): frame `(2.2,3.2,11.6×9.6,rx=1.6)` + mountain `M2.5 10.8l3.1-3 2.5 2.4 2.1-1.9 3.3 2.8` + sun `(10.8,6.1,r=1)`
  - `imageToText` (`#A855F7`): viewfinder corners `M2 5V3.1h2M12 3.1h2V5M14 11v1.9h-2M4 12.9H2V11` + eye `M3.9 8s1.7-2.6 4.1-2.6S12.1 8 12.1 8s-1.7 2.6-4.1 2.6S3.9 8 3.9 8Z` + pupil `(8,8,r=1.15)`
  - `tts` (`#10B981`): speaker `M2.6 6.2h2.5L8.6 3.5v9L5.1 9.8H2.6Z` + waves `M10.9 5.8a3.1 3.1 0 0 1 0 4.4M12.7 4a5.6 5.6 0 0 1 0 8`
  - `stt` (`#F97316`): mic capsule `(6,2.2,4×6.8,rx=2)` + stand `M3.8 7.5a4.2 4.2 0 0 0 8.4 0M8 11.7v2.1M5.7 13.8h4.6`
  - `video` (`#EF4444`): camera body `(2,4,8.6×8,rx=1.5)` + lens `M10.6 6.8l3.4-2v6.4l-3.4-2`
- **Concurrency & Overflow**: `prepareEdgeFlowPills(activities, 3)` sorts deterministically by `(serviceKind, model)`, formats up to `3` staggered badges (`begin = 0s, 0.5s, 1s`, `dur = 1.5s`), appends `×N` when `count > 1`, and exposes `overflowCount = Math.max(0, sorted.length - 3)` appended as `+K` on the 3rd badge (or static midpoint badge under reduced motion).
- **Reduced Motion**: Destructure `[edgePath, labelX, labelY] = getBezierPath(...)`; when `reduceMotion === true` and `activities.length > 0`, suppress all `<animateMotion>` tags and render a single static `<g transform={`translate(${labelX}, ${labelY}) scale(1.15)`}>` `compact-badge` showing the primary flow's icon + leaf model (and `+N` if `sorted.length > 1`).
- **Props Compatibility**: `ProviderTopology` accepts `activeActivities = []` alongside legacy `activeProviders = []`, deriving `activeSet` from both so existing callers passing only `activeProviders` continue working unchanged.

## Risks / Trade-offs

- **Risk: High-frequency `statsEmitter.emit("activity")` under heavy concurrent bursts** -> Mitigation: `event: activity` carries only compact `{ provider, model, serviceKind, count }` objects (no DB query, zero stats recalculation), and `UsageStats.js` updates React state strictly via `createActivityFlashController` with deduplicated per-flow keys while `ProviderTopology` caps rendered SVG pills at `3` per edge.
- **Risk: Vision payloads stripped before `serviceKind` detection in `chatCore.js`** -> Mitigation: Compute `resolveChatServiceKind` before `stripUnsupportedModalities` (line `174`) and unit-test multimodal image payloads explicitly.
- **Risk: Leaked pending handles on thrown upstream errors or 401 token-refresh retries in new handlers** -> Mitigation: Acquire handle strictly around each upstream attempt inside `try { ... } finally { pending?.finish(failed); }` with `failed = request?.signal?.aborted ? false : attemptFailed`, verified with unit tests covering success, upstream failure, and `AbortSignal` abort.
- **Risk: Pill text overlap on short/narrow viewports or long OpenRouter model IDs** -> Mitigation: Tail-truncate leaf model names cleanly (`maxLen = 27`, stripping `vendor/` prefix only when `raw.length > 27` and keeping full string in SVG `<title>`) and stagger `begin` offsets evenly across `1.5s` (`0s`, `0.5s`, `1.0s`).

## Migration Plan

1. Zero database migrations, zero environment variable changes, and zero new HTTP routes.
2. Backward compatibility during rolling dashboard/server reloads is guaranteed by preserving `getActiveProviders()` (`string[]`) and normalizing both legacy `string[]` and enriched object arrays in `UsageStats.js` and `ProviderTopology.js`.
3. Rollback is a clean git revert of the isolated feature commits with zero state cleanup required.
