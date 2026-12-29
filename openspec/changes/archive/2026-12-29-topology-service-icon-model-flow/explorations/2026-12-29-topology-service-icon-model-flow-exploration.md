# Stage 1A Exploration: Topology Service-Kind Icon & Resolved Leaf Model Flow (`topology-service-icon-model-flow`)

- **Date**: 2026-12-29
- **Primary Project**: `9router` (`O:/workspaces/.worktrees/wt-9router-topology-service-flow`)
- **Primary `OPENSPEC_ROOT`**: `O:/workspaces/.worktrees/wt-9router-topology-service-flow/openspec` (Single Target Invariant — zero cross-root mirrors)
- **Active Change**: `openspec/changes/topology-service-icon-model-flow/` (Track A — Stage 1A Exploration)
- **Baseline Canonical Spec**: `openspec/specs/usage-topology-activity/spec.md`
- **Commander-Ratified Invariant**: Static topology node inclusion remains strictly `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` (`src/shared/components/UsageStats.js:8`). Active edges on rendered nodes animate a traveling pill containing the **service-kind icon** (supporting all 11 kinds: `llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music`/`ttm`, `image`, `imageToText`, `tts`, `stt`, `video`) + **exact resolved leaf model name** (never a combo name), looping repeatedly from `9Router` center -> `ProviderNode` until the edge animation completes.
- **Verification Basis**: Every `file:line` citation below was directly verified on disk inside `O:/workspaces/.worktrees/wt-9router-topology-service-flow`. Zero application or test files were modified.

---

## What We Figured Out

**The problem**:
1. **Bare Provider-Only Activity Pipeline**: `usageRepo.js:164-222` tracks `pendingGroups` with only `{ provider, requests }` (`usageRepo.js:182`) and `getActiveProviders()` (`usageRepo.js:164-170`) emits `string[]` over SSE `event: activity` (`src/app/api/usage/stream/route.js:39`). Neither `model` nor `serviceKind` reaches `UsageStats.js` or `ProviderTopology.js`.
2. **Incomplete Service-Handler Instrumentation**: Only 3 of the 9 active runtime handlers call `trackPendingRequest`:
   - `open-sse/handlers/chatCore.js:363` (`llm`, plus chat-routed `imageToText` / `imageGen` / `tts`)
   - `src/sse/handlers/embeddings.js:128` (`embedding`)
   - `src/sse/services/systemoneActivity.js:17` (`systemone`, used by `systemone.js` and `systemoneRouter.js`)
   - The remaining 6 runtime handlers (`fetch.js`, `search.js`, `tts.js`, `stt.js`, `imageGeneration.js`, `videoGeneration.js`) have **zero** `trackPendingRequest` calls — even though many rendered topology nodes (`openai`, `gemini`, `xai`, `openrouter`, `minimax`, `groq`, `codex`, `vertex`, `antigravity`, `ollama-local`) actively serve those capabilities.
   - `imageToText` has no `/v1/images/understanding` route; it routes through `/v1/chat/completions` (`src/app/api/v1/models/info/route.js:11`, `src/app/api/v1/models/route.js:683-685,726-727`) into `chatCore.js`.
   - `music` / `ttm` has no `/v1/audio/music` route yet (metadata-only in `src/shared/constants/providers.js:84`), so it must be supported in the icon/kind registry and chat-model fallback now for forward compatibility.
3. **Sub-Readable Flash Hold & No Traveling Label**: `MIN_ACTIVITY_FLASH_MS = 500` (`src/shared/components/UsageStats.js:338`) was sized for unlabeled `400-560ms` energy orbs (`ProviderTopology.js:222`). A readable traveling `[icon + leaf-model]` pill requires a `1200-1400ms` transit cycle (`dur="1.3s"`) and a matching `MIN_ACTIVITY_FLASH_MS >= 1400ms` hold so fast local `ollaya` or `embedding` calls complete at least one full legible pass.

**The approach**:
1. **Backward-Compatible Enriched Activity Pipeline (`usageRepo.js` + `/api/usage/stream`)**: Add optional 6th parameter `serviceKind = "llm"` to `trackPendingRequest(model, provider, connectionId, started, error = false, serviceKind = "llm")`, store `{ provider, model, serviceKind, requests }` in `pendingGroups`, keep `getActiveProviders()` returning `string[]` for backward compatibility, and export `getActiveActivities()` returning `{ provider, model, serviceKind, count }[]`. Emit `getActiveActivities()` on SSE `event: activity` while having `UsageStats.js` normalize both legacy `string[]` and enriched object arrays.
2. **Post-Combo Leaf Instrumentation Across All Handlers**: Wire `trackPendingRequest(..., serviceKind)` strictly at the post-combo resolved leaf seam in all 6 uninstrumented `src/sse/handlers/*.js` files (`fetch`, `search`, `tts`, `stt`, `imageGeneration`, `videoGeneration`), pass `serviceKind` from `chatCore.js`, `embeddings.js`, and `systemoneActivity.js`, and preserve `9ROUTER-INV-8` (`embeddingsCore.js` untouched) and `systemoneCore.js` isolation (zero `src/` imports, zero provider literals).
3. **SVG `<animateMotion repeatCount="indefinite">` Service Pill on `TopologyEdge`**: Render pure SVG traveling pills (`<g>` with inline 12x12 vector service-kind icon + truncated leaf model name, `rotate="0"` so text stays upright) looping from `9Router` (`source`) -> `ProviderNode` (`target`) along `edgePath`, with staggered `begin` offsets for up to `3` concurrent flows (`count > 1` folded into `×N`, overflow `+K`), `MIN_ACTIVITY_FLASH_MS = 1400`, and a static midpoint pill fallback (`labelX, labelY`) under `prefers-reduced-motion: reduce`.

**Open questions**: 3 concise design decisions (Section 6) with evidence-backed `->` recommended defaults for Stage 1B (`designer-2`).

---

## 1. End-to-End Architecture & Data Flow

```mermaid
flowchart LR
    subgraph Handlers["Post-Combo Leaf Handlers (Never Combo Name)"]
        Chat["open-sse/handlers/chatCore.js:363\nllm / imageToText / image / tts / music"]
        Embed["src/sse/handlers/embeddings.js:128\nembedding (9ROUTER-INV-8 intact)"]
        Sys1["src/sse/services/systemoneActivity.js:17\nsystemone (per-hop failover)"]
        Media["src/sse/handlers/{fetch,search,tts,stt,\nimageGeneration,videoGeneration}.js\nwebFetch / webSearch / tts / stt / image / video"]
    end

    subgraph Repo["src/lib/db/repos/usageRepo.js"]
        Track["trackPendingRequest(model, provider,\nconnectionId, started, error, serviceKind)"]
        Groups["pendingGroups Map\nkey=[connId, model, provider, kind]"]
        Active["getActiveActivities()\n[{provider, model, serviceKind, count}]"]
        Legacy["getActiveProviders()\nstring[] (backward-compat)"]
    end

    subgraph Stream["src/app/api/usage/stream/route.js:39"]
        SSE["SSE event: activity\nJSON(getActiveActivities())"]
    end

    subgraph UI["UsageStats.js -> ProviderTopology.js"]
        Flash["createActivityFlashController\nMIN_ACTIVITY_FLASH_MS = 1400ms\nper-(provider,kind,model) hold + burst extend"]
        StaticFilter["Static Node Filter UNCHANGED\nGRAPH_SERVICE_KINDS = {llm, embedding, systemone}"]
        Edge["TopologyEdge SVG\n<animateMotion dur='1.3s' repeatCount='indefinite'>\n[service-icon + leaf-model] (9Router -> ProviderNode)\nReduced-Motion: static midpoint pill"]
    end

    Chat & Embed & Sys1 & Media --> Track --> Groups
    Groups --> Active --> SSE --> Flash
    Groups --> Legacy
    StaticFilter --> Edge
    Flash --> Edge
```

---

## 2. Exhaustive Service Handler Matrix (Post-Combo Resolved Leaf Seams)

Every runtime service kind was traced from its HTTP route (`src/app/api/v1/**`) through combo expansion to the exact post-combo leaf dispatch site. **Invariant**: No handler ever passes a combo name to `trackPendingRequest`; combo expansion always resolves to a concrete leaf `(provider, model)` first.

| # | `serviceKind` | HTTP Endpoint(s) (`src/app/api/v1/**`) | Combo Expansion Seam | Exact Post-Combo Leaf `(provider, model)` Seam (`file:line`) | `trackPendingRequest` Status & Target Wiring | Leaf `model` Value Guaranteed | Core Isolation Invariant |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `llm` | `POST /v1/chat/completions`, `/v1/messages`, `/v1/responses`, `/v1/api/chat` | `src/sse/handlers/chat.js:135-136` -> `handleChatCombo` (`chat.js:163-242`) -> `handleSingleModelChat` (`chat.js:244-258`) | `open-sse/handlers/chatCore.js:54-55` (`{ provider, model } = modelInfo`), `chatCore.js:363` | **Wired (needs `serviceKind`)**: pass resolved `serviceKind` (default `"llm"`) at `chatCore.js:363` | Exact leaf model (e.g. `claude-sonnet-4-6`, `gpt-5.4`) | `chatCore.js` already imports `trackPendingRequest` from `@/lib/usageDb.js:16` |
| 2 | `imageToText` | Routed via `POST /v1/chat/completions` (`src/app/api/v1/models/info/route.js:11`, `models/route.js:683-685,726-727`). **No `/v1/images/understanding` route exists.** | Same as `llm` (`chat.js:135-258`, including vision capacity adapter `chat.js:140-156`) | `open-sse/handlers/chatCore.js:141,363` (`modelType = getModelType(alias, model)` + `detectRequiredCapabilities(body).has("vision")` from `open-sse/services/combo.js:185-250`) | **Wire inside `chatCore.js:363`**: resolve `serviceKind = "imageToText"` when `modelType === "imageToText"` OR incoming `body` contains image/vision inputs (`detectRequiredCapabilities(body).has("vision")`) | Exact leaf vision model (e.g. `gemini-2.5-flash`, `gpt-4o`) | Zero new routes; detects vision requests on already-rendered LLM nodes |
| 3 | `embedding` | `POST /v1/embeddings` (`src/app/api/v1/embeddings/route.js`) | None (`embeddings.js:81` resolves directly via `getModelInfo`) | `src/sse/handlers/embeddings.js:81-87` (`{ provider, model }`), `embeddings.js:126-153` | **Wired (needs `serviceKind`)**: pass `"embedding"` at `embeddings.js:128` | Exact leaf embedding model (e.g. `perplexity/pplx-embed-v1-0.6b`) | **`9ROUTER-INV-8` preserved**: `open-sse/handlers/embeddingsCore.js` untouched (0 `src/` imports) |
| 4 | `systemone` | `POST /v1/systemone` (`src/app/api/v1/systemone/route.js`) & in-process Smart Router (`/internal/smart-router`) | Smart Router evaluates combo candidates (`src/sse/services/systemoneRouter.js:35-65`) using resolved `routerModel` (`systemoneRouter.js:66-72`); per-hop failover in `systemoneCore.js:200-325` | `src/sse/handlers/systemone.js:183,245` & `src/sse/services/systemoneRouter.js:149` -> `open-sse/handlers/systemoneCore.js:311-320` (`onAttemptStart`) -> `src/sse/services/systemoneActivity.js:10-24` | **Wired (needs `serviceKind`)**: pass `"systemone"` at `src/sse/services/systemoneActivity.js:17` | Exact primary or failover hop leaf model (e.g. `pplx-decider:flash-fp16`, `perplexity/pplx-decider-v1.3:free`) | **`systemoneCore.js` invariant preserved**: 0 `src/` imports, 0 provider/model string literals |
| 5 | `webFetch` | `POST /v1/web/fetch` (`src/app/api/v1/web/fetch/route.js`) | `src/sse/handlers/fetch.js:94-114` (`handleComboChat` -> `handleSingleProviderFetch`) | `src/sse/handlers/fetch.js:123-124` (`providerId = resolveProviderId(providerInput)`), `noAuth` at `fetch.js:149-163`, credentialed loop at `fetch.js:199-216` | **MISSING -> ADD** `try/finally` `trackPendingRequest(fetchModel, providerId, connId, true, false, "webFetch")` at `fetch.js:149` and `fetch.js:199` | Virtual leaf `"fetch"` (matching `models/info/route.js:67-71`; never leaks URL/PII, never combo name) | `open-sse/handlers/fetch/index.js` untouched |
| 6 | `webSearch` | `POST /v1/search` (`src/app/api/v1/search/route.js`) | `src/sse/handlers/search.js:75-96` (`handleComboChat` -> `handleSingleProviderSearch`) | `src/sse/handlers/search.js:103-104` (`providerId = resolveProviderId(providerInput)`), `noAuth` at `search.js:144-152`, credentialed loop at `search.js:207-227` | **MISSING -> ADD** `try/finally` `trackPendingRequest(searchModel, providerId, connId, true, false, "webSearch")` at `search.js:144` and `search.js:207` | `resolvedProvider.searchViaChat?.defaultModel || "search"` (e.g. `"gpt-4o-mini"`, `"gemini-2.5-flash"`, or `"search"` per `models/info/route.js:61-66`) | `open-sse/handlers/search/index.js` untouched |
| 7 | `image` | `POST /v1/images/generations` (`src/app/api/v1/images/generations/route.js`) + chat-routed `imageGen` models | `src/sse/handlers/imageGeneration.js:58-73` (`handleComboChat` -> `handleSingleModelImage`) | `src/sse/handlers/imageGeneration.js:79-82` (`{ provider, model }`), `noAuth` at `imageGeneration.js:91-106`, credentialed loop at `imageGeneration.js:140-163`; chat-routed at `chatCore.js:142,363` | **MISSING -> ADD** `try/finally` `trackPendingRequest(model, provider, connId, true, false, "image")` at `imageGeneration.js:96` and `imageGeneration.js:140`; also map `isImageGenModel` in `chatCore.js:363` to `"image"` | Exact leaf image model (e.g. `dall-e-3`, `gpt-image-1`, `imagen-3`) | `open-sse/handlers/imageGenerationCore.js` untouched |
| 8 | `tts` | `POST /v1/audio/speech` (`src/app/api/v1/audio/speech/route.js`) + chat-routed `tts` models | `src/sse/handlers/tts.js:55-70` (`handleComboChat` -> `handleSingleModelTts`) | `src/sse/handlers/tts.js:76-79` (`{ provider, model }`), `noAuth` at `tts.js:83-91`, `ollama-local` fallback at `tts.js:110-114`, credentialed loop at `tts.js:122-128`; chat-routed at `chatCore.js:266,363` | **MISSING -> ADD** `try/finally` `trackPendingRequest(model, provider, connId, true, false, "tts")` at `tts.js:88`, `tts.js:111`, and `tts.js:122`; also map `modelType === "tts"` in `chatCore.js:363` to `"tts"` | Exact leaf voice/TTS model (e.g. `tts-1`, `gpt-4o-mini-tts`) | `open-sse/handlers/ttsCore.js` untouched |
| 9 | `stt` | `POST /v1/audio/transcriptions` (`src/app/api/v1/audio/transcriptions/route.js`) | None (`stt.js:64` resolves directly via `getModelInfo`) | `src/sse/handlers/stt.js:64-67` (`{ provider, model }`), `noAuth` at `stt.js:79-87`, credentialed loop at `stt.js:112-135` | **MISSING -> ADD** `try/finally` `trackPendingRequest(model, provider, connId, true, false, "stt")` at `stt.js:84` and `stt.js:112` (covering 401 token-refresh retry; `request.signal?.aborted ? false : attemptFailed`) | Exact leaf STT model (e.g. `whisper-1`, `transcribe`) | `open-sse/handlers/sttCore.js` untouched |
| 10 | `video` | `POST /v1/videos/{generations,edits,extensions}` & `GET /v1/videos/[id]` (`src/app/api/v1/videos/**`) | Combos rejected (`videoGeneration.js:82`) | `src/sse/handlers/videoGeneration.js:115-117` (`{ provider, model }`), `noAuth` at `videoGeneration.js:138-156`, credentialed loop at `videoGeneration.js:179-203`, `GET` poll at `videoGeneration.js:237-262` | **MISSING -> ADD** `try/finally` `trackPendingRequest(model \|\| action \|\| "video", provider, connId, true, false, "video")` at `videoGeneration.js:144` and `videoGeneration.js:179` (and optionally `handleVideoGet` at `videoGeneration.js:237` — see FQ #2) | Exact leaf video model (e.g. `grok-imagine-video`) or `action`/`"video"` for opaque multipart bodies (`videoGeneration.js:77`) | `open-sse/handlers/videoCore.js` untouched |
| 11 | `music` / `ttm` | **No route exists yet** (`src/shared/constants/providers.js:84` defines metadata `{ id: "music", icon: "music_note", endpoint: { path: "/v1/audio/music" } }`; `validate/route.js:60,64` references `musicConfig`) | N/A until `/v1/audio/music` is added | `open-sse/handlers/chatCore.js:141,363` (if a chat-routed model declares `kind/type: "music"` or `"ttm"`) + `ProviderTopology.js` icon registry | Map `modelType === "music" \|\| modelType === "ttm"` -> `"music"` in `chatCore.js`, and normalize `"ttm" -> "music"` in `usageRepo.js` + `ProviderTopology.js` icon map | Exact leaf model when chat-routed or from future `/v1/audio/music` | Zero dead routes invented; forward-compatible icon & normalization ready |

### Verified `chatCore.js` Service-Kind Precedence Helper
In `open-sse/handlers/chatCore.js`, `detectRequiredCapabilities` (`open-sse/services/combo.js:185-250`) can be imported cleanly (already inside `open-sse/services/`) and evaluated on the raw incoming `body` before translation (so `stripUnsupportedModalities` at `chatCore.js:174` hasn't removed image blocks yet):
1. `modelType === "imageToText"` OR `detectRequiredCapabilities(body).has("vision")` -> `"imageToText"`
2. `isImageGenModel` (`modelType === "imageGen"` || `modelType === "image"` || `/image|imagen|image-generation/i.test(model)`) -> `"image"`
3. `modelType === "tts"` -> `"tts"`
4. `modelType === "music"` || `modelType === "ttm"` -> `"music"`
5. Default -> `"llm"`

*(Note: `chatCore.js:363` also runs for `POST /v1/responses` and `POST /v1/messages` because `src/app/api/v1/responses/route.js:27` and `src/app/api/v1/messages/route.js:31` both delegate to `handleChat` -> `handleChatCore`.)*

---

## 3. `usageRepo.js` & `/api/usage/stream` Activity Schema Analysis

### 3.1 Current Implementation (`file:line`)
- `src/lib/db/repos/usageRepo.js:164-170`: `getActiveProviders()` iterates `pendingGroups.values()` and returns deduplicated `string[]` of `group.provider`.
- `src/lib/db/repos/usageRepo.js:172-222`: `trackPendingRequest(model, provider, connectionId, started, error = false)` keys `pendingGroups` by `JSON.stringify([connectionId, model, provider])` (`usageRepo.js:173`) and stores `{ provider, requests: new Set() }` (`usageRepo.js:182`).
  - **Subtle emission gap today**: Line `209` emits `"activity"` only when `group.requests.size === 1` and line `203` emits `"activity"` only when `!group.requests.size`. That is already per-`(connectionId, model, provider)` group! However, if two requests with the **same** `(connectionId, model, provider, serviceKind)` run concurrently, `count` transitions `1 -> 2 -> 1` without emitting `"activity"` unless we also emit when `count` changes (or emit on every add/delete so `×2` badge updates live!).
- `src/lib/db/index.js:61-65` & `src/lib/usageDb.js:2-7`: Barrel re-exports (`getActiveProviders` is exported from `src/lib/db/index.js:62`; `getActiveActivities` should be exported from `usageRepo.js`, `src/lib/db/index.js`, and `src/lib/usageDb.js`).
- `src/app/api/usage/stream/route.js:36-43`:
  ```js
  controller.enqueue(encoder.encode(`event: activity\ndata: ${JSON.stringify(getActiveProviders())}\n\n`));
  ```

### 3.2 Recommended Enriched Schema & Backward Compatibility

1. **Signature (`usageRepo.js:172`)**:
   ```js
   export function trackPendingRequest(model, provider, connectionId, started, error = false, serviceKind = "llm")
   ```
   - Normalize `serviceKind`: trim/canonicalize (`"ttm"` -> `"music"`, empty/unknown -> `"llm"`).
   - `pendingGroups` key: `JSON.stringify([connectionId, model, provider, normalizedKind])`.
   - `group` shape: `{ provider, model: model || "", serviceKind: normalizedKind, requests: new Set() }`.
   - Emit `statsEmitter.emit("activity")` on every start (`group.requests.add(finish)`) and every finish (`group.requests.delete(finish)`), so concurrent `count` increments/decrements (`×2` -> `×1`) and multi-model transitions push immediately.
2. **Dual Exports (`usageRepo.js`)**:
   - `getActiveProviders()` -> **UNCHANGED `string[]`** (preserves 100% compatibility with existing unit tests like `tests/unit/usage-topology-activity.test.js:262` and any external callers).
   - `getActiveActivities()` -> returns deduplicated array aggregated across `connectionId` by `(provider.toLowerCase(), serviceKind, model)`:
     ```js
     [
       { provider: "ollaya", model: "pplx-decider:flash-fp16", serviceKind: "systemone", count: 1 },
       { provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 2 }
     ]
     ```
3. **SSE Wire Contract (`src/app/api/usage/stream/route.js:39`)**:
   - Emit `event: activity\ndata: ${JSON.stringify(getActiveActivities())}\n\n`.
   - **Why single enriched array over a second SSE event**: Single atomic frame prevents 1-frame UI tearing where an edge lights up before its pill metadata arrives, and preserves immediate synchronous flush (zero 150ms debounce).
   - **Client backward-compatibility (`UsageStats.js:500-509`)**: Normalize incoming `event: activity` payloads so both legacy `string[]` (mapped to `{ provider: id, model: "", serviceKind: "llm", count: 1 }`) and enriched `{ provider, model, serviceKind, count }[]` are accepted cleanly.

---

## 4. `UsageStats.js` Flash Hold Duration & Burst Extension

### 4.1 Current Behavior (`src/shared/components/UsageStats.js`)
- `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` (`UsageStats.js:8`) — **MUST REMAIN UNCHANGED**.
- `MIN_ACTIVITY_FLASH_MS = 500` (`UsageStats.js:338`).
- `createActivityFlashController` (`UsageStats.js:340-373`) tracks `visibleUntil: Map<providerId, number>` and invokes `onChange([...visibleUntil.keys()])`.
- SSE listener (`UsageStats.js:500-509`) currently rejects non-string elements: `providers.every((id) => typeof id === "string")`.

### 4.2 Required Upgrade for Readable Traveling Pill
- **Hold Duration**: Increase `MIN_ACTIVITY_FLASH_MS` from `500` to **`1400`** (`>= 1` full readable transit of `1300ms` + `100ms` margin).
  - *Justification*: A pill reading `[brain] pplx-decider:flash-fp16` moving across a ~340px edge in `500ms` (~680px/s) is unreadable motion blur; at `1300ms` (~260px/s) it is crisp and immediately legible, and a `1400ms` floor guarantees even a `30ms` local `ollaya` or `80ms` embedding call completes at least one full `9Router -> ProviderNode` pass.
- **Per-Flow Tracking in `createActivityFlashController`**:
  - Key entries by `${provider.toLowerCase()}|${serviceKind}|${model}`.
  - Store `{ provider, model, serviceKind, count, visibleUntil }`.
  - On each `showActivity(input)` call:
    - Normalize `input` (supports `Set<string>`, `string[]`, or `{ provider, model, serviceKind, count }[]`).
    - For each currently active item: set `visibleUntil = Math.max(prev?.visibleUntil || 0, now + flashMs)` and update `count = item.count || 1` (preserves rapid-burst deadline extension!).
    - For previously seen items not in the current active set: keep them with `count = prev.count` until `visibleUntil <= now`, then delete.
    - Schedule the next timeout for `Math.max(0, minPendingUntil - now)`.
  - Emit enriched array (`activeActivities`) to `UsageStats` state (and pass to `MemoProviderTopology`), while keeping backward-compatible `activeProviders` derivation (`[...new Set(activeActivities.map(a => a.provider))]`) if any consumer/prop expects `activeProviders`.

---

## 5. `ProviderTopology.js` `TopologyEdge` SVG Animation, Concurrency & Reduced-Motion

### 5.1 Current Implementation (`src/app/(dashboard)/dashboard/usage/components/ProviderTopology.js`)
- `TopologyEdge` (`ProviderTopology.js:146-254`) computes `[edgePath] = getBezierPath(...)` (`ProviderTopology.js:158-165`), where `source` is always `"router"` and `target` is always `provider-${p.provider}` (`ProviderTopology.js:368-378`). Thus `edgePath` ALWAYS runs `9Router -> ProviderNode`.
- `KAME_PARTICLE_COUNT = 3` (`ProviderTopology.js:20`) and `SPARK_COUNT = 2` (`ProviderTopology.js:21`) animate `<circle>` elements along `edgePath` via `<animateMotion repeatCount="indefinite" path={edgePath} ... />` (`ProviderTopology.js:222,233`).
- `usePrefersReducedMotion()` (`ProviderTopology.js:84-96`) passes `reduceMotion` into `edge.data` (`ProviderTopology.js:376`), which suppresses `<animateMotion>` and CSS edge animations (`src/app/globals.css:621-631`).
- `countVisibleActiveProviders(providers, activeSet)` (`ProviderTopology.js:293-301`) ensures `RouterNode`'s `activeCount` counts strictly rendered nodes (`ProviderTopology.js:322-329`).

### 5.2 Traveling Service-Kind Icon + Leaf Model Pill Design

1. **Pure SVG Pill (Zero `<foreignObject>`, Zero Font-Ligature Drift)**:
   - Render each traveling flow inside `<g className="topology-flow-pill">` with:
     - `<animateMotion dur="1.3s" repeatCount="indefinite" path={edgePath} begin={`${beginSec}s`} />` (explicitly NO `rotate="auto"` so text stays horizontal and legible on left, right, top, and bottom edges!).
     - Rounded pill backdrop `<rect x={-pillW/2} y={-11} width={pillW} height={22} rx={11} />` with high-contrast dark/surface fill and service-kind accent stroke.
     - Crisp inline 12×12 SVG `<path>` icon for the `serviceKind` (single pure helper module, e.g. `src/app/(dashboard)/dashboard/usage/components/serviceKindIcons.js` or inline pure exports so unit tests can verify all 11 kinds + `"ttm"` alias without DOM rendering!).
     - `<text>` displaying the truncated leaf model name (e.g. `truncateModelLabel(model, 22)` — preserving OpenRouter `vendor/model` suffixes where possible, or end-ellipsis with `<title>{`${serviceKind}: ${model}`}</title>`).
     - Optional `×N` suffix when `activity.count > 1` (e.g. `gpt-5.4 ×2`).
2. **All 11 Service Kinds + `"ttm"` Alias Coverage**:
   - `llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music` (alias `ttm`), `image`, `imageToText`, `tts`, `stt`, `video`.
   - Unknown/empty `serviceKind` falls back cleanly to `llm` icon.
   - Empty `model` (e.g. legacy `string[]` SSE frame) renders icon-only compact pill (no broken empty spacing).
3. **Concurrent Multi-Request Handling on One Edge**:
   - Group edge activities for `p.provider.toLowerCase()` deterministically (sorted by `serviceKind`, `model`).
   - Cap simultaneous animated pills per edge to `MAX_EDGE_PILLS = 3` with evenly staggered `begin` offsets (`0s`, `0.43s`, `0.86s` across the `1.3s` cycle) so pills travel in a clean convoy without overlapping.
   - If more than `3` distinct `(serviceKind, model)` flows are active on the same edge simultaneously, append a `+K` indicator to the 3rd pill (or render a compact static `+K` badge at the midpoint) so no concurrency signal is lost without visual clutter.
   - Note: Keep the existing subtle halo/plasma/core edge glow (and optionally reduce or keep energy orbs subtle so the traveling icon+model pill is the clear focal point).
4. **`prefers-reduced-motion: reduce` Fallback**:
   - Destructure `[edgePath, labelX, labelY] = getBezierPath(...)` (`ProviderTopology.js:158`).
   - When `reduceMotion === true` and `activities.length > 0`, render **zero** `<animateMotion>` tags and instead render a static `<g transform={`translate(${labelX}, ${labelY})`}>` pill showing the primary active `serviceKind` icon + leaf model name (plus `+N` if multiple concurrent distinct flows are active).
5. **Static Node & `activeCount` Invariant Preserved**:
   - `buildLayout(providers, activeSet, errorSet, reduceMotion, activitiesByProvider)` keeps `providers` strictly static (`GRAPH_SERVICE_KINDS = {"llm","embedding","systemone"}`).
   - If a media-only provider (e.g. `edge-tts`, `searxng`, `brave-search`, `firecrawl`, `sdwebui`) emits an `activity` frame, it is NOT mounted as a transient node and does NOT inflate `RouterNode.activeCount`.

---

## 6. Frontier Design Decisions for Stage 1B (`designer-2`)

| # | Decision | Options | Recommended Default (`->`) |
| :--- | :--- | :--- | :--- |
| **1** | **WebSearch `credentialFallback` provider attribution** (`src/sse/handlers/search.js:167-186`, e.g. `ollama-search` reusing `ollama`, `zai-search` reusing `glm`) | (A) Track under `providerId` (canonical search provider id); (B) Track under `credentialProviderId` when falling back so the rendered LLM node animates | **-> (A) `providerId`** for canonical telemetry integrity in `usageRepo` (matches `byProvider`/`usageHistory`). Multi-kind providers (`openai`, `gemini`, `xai`, `antigravity`, `kimi`, `minimax`, `vercel-ai-gateway`) already use their own rendered `providerId` directly. |
| **2** | **`GET /v1/videos/[id]` poll activity** (`src/sse/handlers/videoGeneration.js:221-262`) | (A) Track only `handleVideoCreate` (`POST /v1/videos/{generations,edits,extensions}`); (B) Also track `handleVideoGet` polls with `model = "video-poll"` | **-> (A) Track `handleVideoCreate` only** (avoids repetitive 1.4s edge flashing on every poll tick while still animating every video generation/edit/extension creation with the exact leaf video model). |
| **3** | **Energy orbs (`KAME_PARTICLE_COUNT`) alongside traveling service pill** (`ProviderTopology.js:20-21,213-236`) | (A) Keep energy orbs + sparks alongside the pill; (B) Keep halo/plasma/core glow + traveling pill and tone down/omit overlapping sparks when pills are present | **-> (A) Keep existing halo/plasma/core + subtle orbs beneath the pill** (`<g className="topology-flow-pill">` rendered last in SVG paint order so the pill always floats crisply on top of the beam). |

---

## 7. Verification & Test Seams Inventory

- **Existing test suite to extend**: `tests/unit/usage-topology-activity.test.js` (already uses `transformWithOxc` + `loadJsxModule` to unit-test `UsageStats.js` and `ProviderTopology.js` without Next.js runtime, plus `statsEmitter` / `handleSystemone` / `resolveSmartChoice` / `handleEmbeddings`).
- **Invariants to keep green**:
  - `9ROUTER-INV-8`: `open-sse/handlers/embeddingsCore.js` has 0 `src/` imports (`tests/unit/embeddingsCore.test.js`, `tests/unit/ollama-local-embeddings.test.js`).
  - `systemoneCore.js` isolation: 0 `src/` imports and 0 provider/model string literals (`tests/unit/ollaya-systemone-provider.test.js`).
  - Static topology node inclusion: `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` (`tests/unit/usage-topology-activity.test.js`).
