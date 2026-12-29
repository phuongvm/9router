# Stage 1A Exploration: Usage Graph Live Animation (System One & Embeddings), `laya` (`p998`) Retirement, and `noAuth` Provider Toggle (`OpenCode Free`)

- **Date**: 2026-12-29
- **Primary `OPENSPEC_ROOT`**: `O:/workspaces/oss/9router/openspec` (Single Target Invariant — zero cross-root mirrors)
- **Track**: Track A — Stage 1A Pre-Proposal Exploration (`openspec/workspace/explorations/` only; no `openspec/changes/<slug>/` scaffolded yet)
- **Secondary Spec Roots (Read-Only Cross-Checked)**:
  - `O:/workspaces/openspec/specs/workstation-9router-parity/spec.md`
  - `O:/workspaces/docker-compose/openspec/specs/centralized-ai-router/spec.md`
  - `O:/workspaces/docker-compose/openspec/specs/laya-service-deployment/spec.md`
  - `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` (`9ROUTER-INV-7`, `9ROUTER-INV-8`, `CASE D`)
- **KB Context (Live Code & On-Disk Specs Authoritative)**: `blueprint-9router-{srs,architecture,manual}`, `workspaces-docs:9router-systemone-hybrid-failover-architecture`
- **Verification Basis**: Every `file:line` below was directly cross-verified on disk in `O:/workspaces/oss/9router` against live source files, baseline fixtures, tests, and canonical specs (`openspec/specs/{laya-provider,smart-router,systemone-dispatch,systemone-usage-logs}/spec.md`).

---

## What We Figured Out

**The problem**:
1. **Usage Graph blindness for System One & Embeddings**: `UsageStats.js` filters topology nodes strictly to `"llm"` providers (excluding `ollaya`, `selfhosted-embedding`, `voyage-ai`, `v1m`, `nace`), and `open-sse/handlers/chatCore.js` is the **sole** caller of `trackPendingRequest()` in the entire codebase. Consequently, `/v1/systemone`, Smart Router (`/internal/smart-router`), and `/v1/embeddings` never emit SSE `event: activity` frames — even on already-visible multi-kind nodes like `openrouter` — and `MIN_ACTIVITY_FLASH_MS = 120`ms is shorter than both the `300ms` node glow transition and the `400–560ms` SVG particle transit.
2. **Legacy `laya` (`p998`) duplication**: Legacy ONNX provider `'Laya System One (Local GPU)'` (`laya`, `p998`, `:8000`) coexists with active `'Ollaya System One (Local GPU)'` (`ollaya`, `p997`, `:11435`). Removing `laya` touches 4 production files, 1 baseline file (`alias-baseline.json` — NOT `providers-baseline.json`), 5 test files, and 4 primary OpenSpec specs, while requiring explicit preservation of `ollama-local` embedding models named `laya*` (false-positive trap).
3. **Un-toggleable `'OpenCode Free'` (`id: "opencode"`) & `noAuth` providers**: Because `noAuth` providers hold zero `providerConnections` rows, `providers/page.js`, `providers/utils.js`, `media-providers/[kind]/page.js`, `UsageStats.js`, `ModelSelectModal.js`, `selectableModels.js`, and `auth.js` unconditionally treat them as active and suppress the `<Toggle>` switch (`stats.total > 0`). Meanwhile, `/api/v1/models/route.js` contains a half-wired `disabledModels["*"]` wildcard check that no UI toggle writes to and no other consumer reads.

**The approach**:
1. **Workstream 1**: Expand topology node inclusion to `llm`, `embedding`, and `systemone` (including enabled `noAuth` providers); wire `trackPendingRequest` into `src/sse/handlers/embeddings.js` (keeping `embeddingsCore.js` and `9ROUTER-INV-8` untouched) and inject an optional `onAttemptStart` callback into `open-sse/handlers/systemoneCore.js` from `src/sse/handlers/systemone.js` and `src/sse/services/systemoneRouter.js` (preserving zero `src/` coupling); increase `MIN_ACTIVITY_FLASH_MS` to `500ms` and fix the `visibleUntil` burst-extension bug.
2. **Workstream 2**: Retire `laya` (`p998`) cleanly across registry, failover config, `alias-baseline.json`, tests, and canonical specs (`retire_capabilities: true` for `laya-provider`), keeping `ollaya` (`p997`), `ollama-local` `laya*` embedding models, and the static-literal ban intact.
3. **Workstream 3**: Introduce a single pure **deep module** (`src/shared/utils/providerAvailability.js`) backed by canonical `settings.disabledProviders` (`PATCH /api/settings`) with read-side backward compatibility for legacy `disabledModels["*"]`. Enforce it uniformly across Providers UI, Media Providers UI, `NoAuthProxyCard`, `UsageStats`, `ModelSelectModal`, `selectableModels`, `/api/v1/models`, `/api/models`, and runtime `auth.js`/`systemone.js`/`systemoneRouter.js` — while proving `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`) remains 100% unaffected.

**Open questions**: 6 dependency-ordered Frontier Questions with `->` recommended defaults are listed in Section 5 for Commander ratification prior to Stage 1B Proposal authoring.

---

## 1. Workstream 1 — Usage Graph Nodes & Live Activity Animation

### 1.1 Verified Root-Cause Matrix (`file:line`)

| Failure Mode | File & Line | Verified Current Behavior | Impact |
| :--- | :--- | :--- | :--- |
| **Graph excludes non-LLM connected providers** | `src/shared/components/UsageStats.js:8-12`, `356-360` | `isLLMProvider(id)` returns `true` only if `!p?.serviceKinds \|\| p.serviceKinds.includes("llm")`. Connections failing `isLLMProvider(c.provider)` are dropped. | Connected `embedding`-only (`selfhosted-embedding`, `voyage-ai`) and `systemone`-only (`v1m`, `nace`) providers never render as graph nodes. (Note: `custom-embedding-*` lacks an `AI_PROVIDERS` entry so `!p?.serviceKinds` incidentally returns `true`.) |
| **Graph excludes non-`FREE_PROVIDERS` `noAuth` providers (`ollaya`)** | `src/shared/components/UsageStats.js:367-369`; `open-sse/providers/registry/ollaya.js:18-29` | Only `Object.values(FREE_PROVIDERS).filter(p => p.noAuth && !p.hidden && !seen.has(p.id) && isLLMProvider(p.id))` are appended as connectionless nodes. `ollaya` has `category: "apikey"`, `noAuth: true`, `serviceKinds: ["systemone"]`. | `ollaya` fails BOTH checks (not in `FREE_PROVIDERS`, no `"llm"` in `serviceKinds`, 0 rows in `providerConnections`) -> never appears on graph. |
| **Zero `trackPendingRequest` callers outside chat** | `open-sse/handlers/chatCore.js:16,363` vs `src/sse/handlers/systemone.js:176-278`, `open-sse/handlers/systemoneCore.js:110-448`, `src/sse/services/systemoneRouter.js:33-227`, `src/sse/handlers/embeddings.js:35-170`, `open-sse/handlers/embeddingsCore.js:51-190` | `chatCore.js:363` is the **only** call site of `trackPendingRequest(model, provider, connectionId, true)` across the entire repository. System One, Smart Router, and Embeddings only invoke `saveRequestUsage()` post-completion. | Even already-rendered nodes (`openrouter`, `ollama-local`) never receive `event: activity` during `/v1/systemone`, `/internal/smart-router`, or `/v1/embeddings` calls — requests only show up in `Recent Requests` afterwards. |
| **Activity flash duration too short for local/fast calls** | `src/shared/components/UsageStats.js:293,435-448` vs `src/app/(dashboard)/dashboard/usage/components/ProviderTopology.js:36,222,233` | `MIN_ACTIVITY_FLASH_MS = 120`ms. Meanwhile `ProviderNode` CSS glow transition is `duration-300` (`300ms`), energy orb `animateMotion` takes `400–560ms` (`0.4 + i * 0.08`s), and spark transit takes `280–330ms`. | Sub-40ms local `ollaya` decisions and ~120ms OpenRouter embeddings extinguish before a single particle finishes traversing the edge or the node glow ramps up. |
| **Rapid-burst flash truncation bug in `showActivity`** | `src/shared/components/UsageStats.js:439-444` | `if (!visibleUntil.has(id)) visibleUntil.set(id, now + MIN_ACTIVITY_FLASH_MS);` only initializes `visibleUntil` on first sight. | If Request 2 starts at `t=100ms` (while `visibleUntil=120ms` is still present) and ends at `t=130ms`, `until <= now` drops `id` immediately with 0ms hold on Request 2. Fix: update `visibleUntil.set(id, Math.max(visibleUntil.get(id) \|\| 0, now + MIN_ACTIVITY_FLASH_MS))` whenever `active` contains `id`. |
| **Unrendered failover target desyncs `activeCount` badge** | `src/app/(dashboard)/dashboard/usage/components/ProviderTopology.js:330,343` | `RouterNode` sets `activeCount: activeSet.size`, while `providers.forEach` only highlights edges for nodes present in `providers`. | If `ollaya` fails over to Hop 2 `opencode-zen/jev-1.13-free` and the user has no `opencode-zen` connection, `RouterNode` shows badge `1` with zero glowing edges unless `UsageStats` transiently merges unknown `activeProviders` into displayed nodes (or counts only matched edges). |

### 1.2 Verified SSE Activity Pipeline & Failover Seam

`usageRepo.js:164-222` already supports connectionless (`noAuth`) providers with zero schema changes:
- `trackPendingRequest(model, provider, connectionId, started, error)` uses `key = JSON.stringify([connectionId, model, provider])` and stores `{ provider, requests: Set<finish> }` in `global._pendingGroups`.
- Line `189` guards `byAccount` with `if (connectionId)`, so passing `connectionId = null` or `undefined` works cleanly for `ollaya` and Hop 2 `opencode-zen`.
- Line `209` (`group.requests.size === 1`) and Line `203` (`!group.requests.size`) synchronously invoke `statsEmitter.emit("activity")`, bypassing the `150ms` `scheduleStatsEvent` debounce (`usageRepo.js:44`).
- `src/app/api/usage/stream/route.js:36-43` immediately flushes `event: activity\ndata: ["ollaya"]\n\n` over SSE without waiting for heavy `getUsageStats()`.
- Passing `finish(true)` on non-abort failure also sets `lastErrorProvider` (`usageRepo.js:194-200`), turning the failed provider's edge red for `ERROR_HIGHLIGHT_MS` (`10s`) — giving live visual feedback when local `ollaya` fails over to `openrouter` or `opencode-zen`!

### 1.3 Architecture & Sequence Diagrams

#### Graph Node Inclusion & Topology Data Flow

```mermaid
flowchart LR
    subgraph Sources["Provider Data Sources"]
        Conn["GET /api/providers\n(active connections)"]
        Reg["AI_PROVIDERS Registry\n(noAuth & !hidden)"]
        Settings["settings.disabledProviders\n(+ legacy disabledModels['*'])"]
        SSE["SSE event: activity\n(activeProviders[])"]
    end

    subgraph Filter["UsageStats Graph Inclusion Filter"]
        KindGate["GRAPH_SERVICE_KINDS\n{'llm', 'embedding', 'systemone'}"]
        AvailGate["!isProviderDisabled(id)\n(providerAvailability.js)"]
        Dedup["Deduplicate by providerId\n+ optional active transient merge"]
    end

    subgraph Graph["ProviderTopology (@xyflow/react)"]
        Router["RouterNode\n(9Router + activeCount)"]
        Edge["TopologyEdge\n(halo + plasma + orbs 400-560ms)"]
        Node["ProviderNode\n(glow + ping dot)"]
    end

    Conn --> KindGate
    Reg --> KindGate
    KindGate --> AvailGate
    Settings --> AvailGate
    AvailGate --> Dedup
    SSE -->|"MIN_ACTIVITY_FLASH_MS >= 500ms"| Dedup
    Dedup --> Router
    Router --> Edge --> Node
```

#### Live Activity Animation & Multi-Hop Failover Seam (`onAttemptStart`)

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client / Combo Chat
    participant Handler as src/sse/{handlers/systemone.js,<br/>services/systemoneRouter.js,<br/>handlers/embeddings.js}
    participant Core as open-sse/handlers/<br/>systemoneCore.js (0 src/ imports)
    participant Repo as usageRepo.js<br/>(trackPendingRequest)
    participant Stream as /api/usage/stream<br/>(SSE event: activity)
    participant UI as UsageStats.js -> ProviderTopology.js

    Note over Handler,Core: System One / Smart Router (with multi-hop failover)
    Client->>Handler: POST /v1/systemone or resolveSmartChoice()
    Handler->>Core: handleSystemoneCore({ ..., onAttemptStart })
    rect rgb(245, 240, 255)
        Note right of Core: Attempt 0: ollaya/pplx-decider:flash-fp16
        Core->>Handler: stop0 = onAttemptStart({ provider: "ollaya", model, connectionId: null })
        Handler->>Repo: trackPendingRequest(model, "ollaya", null, true)
        Repo-->>Stream: emit("activity") -> ["ollaya"]
        Stream-->>UI: event: activity ["ollaya"] (edge lights up, hold >= 500ms)
        Core->>Core: fetch(ollaya:11435) -> timeout / ECONNREFUSED / 422 overflow
        Core->>Handler: stop0(failed=true)
        Handler->>Repo: pending.finish(true)
        Repo-->>Stream: emit("activity") -> [] (+ errorProvider="ollaya")
    end
    rect rgb(235, 250, 245)
        Note right of Core: Attempt 1 (Hop 1): openrouter/perplexity/pplx-decider-v1.3:free
        Core->>Handler: stop1 = onAttemptStart({ provider: "openrouter", model, connectionId })
        Handler->>Repo: trackPendingRequest(model, "openrouter", connId, true)
        Repo-->>Stream: emit("activity") -> ["openrouter"]
        Stream-->>UI: event: activity ["openrouter"] (OpenRouter edge lights up!)
        Core->>Core: fetch(openrouter) -> HTTP 200 JSON
        Core->>Handler: stop1(failed=false)
        Handler->>Repo: pending.finish(false)
        Repo-->>Stream: emit("activity") -> []
    end
    Core-->>Handler: { success: true, servedBy: { provider: "openrouter", failover: true } }
    Handler->>Repo: saveRequestUsage(...) -> Recent Requests updated

    Note over Handler,Repo: Embeddings (src-side wrapper; embeddingsCore.js untouched -> 9ROUTER-INV-8 preserved)
    Client->>Handler: POST /v1/embeddings (openrouter/perplexity/pplx-embed-v1-0.6b)
    Handler->>Repo: pending = trackPendingRequest(model, provider, connId, true)
    Repo-->>Stream: emit("activity") -> ["openrouter"]
    Handler->>Handler: handleEmbeddingsCore(...) in try/finally
    Handler->>Repo: pending.finish(failed)
```

### 1.4 Architectural Seam Constraints (Workstream 1)

1. **`open-sse/handlers/systemoneCore.js` Zero-`src/` Invariant (`openspec/specs/systemone-dispatch/spec.md:133-138`)**:
   - `tests/unit/ollaya-systemone-provider.test.js:180-198` enforces that `systemoneCore.js` imports **zero** modules from `src/` and contains **zero** provider/model string literals.
   - Injecting `onAttemptStart = null` as a parameter of `handleSystemoneCore({ ..., onAttemptStart })` mirrors the existing `resolveCredentials = null` seam (`systemoneCore.js:114`).
   - Contract: right before `fetch(attemptUrl, ...)`, call `const finishAttempt = typeof onAttemptStart === "function" ? onAttemptStart({ provider: current.provider, model: current.model, connectionId: attemptCredentials?.connectionId ?? null, attemptIndex: i }) : null;`. Wrap the attempt body in `try { ... } finally { finishAttempt?.(attemptFailed); }` where `attemptFailed = false` on success or caller abort (`signal?.aborted`), and `true` only on real upstream failure (so client disconnects never paint a false red error edge!).
   - Both real callers (`src/sse/handlers/systemone.js` and `src/sse/services/systemoneRouter.js`) pass a shared 6-line factory (e.g., `createSystemoneAttemptTracker()` calling `trackPendingRequest(model, provider, connectionId, true)`).
2. **`open-sse/handlers/embeddingsCore.js` Preservation (`9ROUTER-INV-8`)**:
   - `src/sse/handlers/embeddings.js:126-140` already runs the credential/fallback loop and knows `(provider, model, credentials.connectionId)` before calling `handleEmbeddingsCore`.
   - Wrapping `handleEmbeddingsCore` in `try/finally` inside `src/sse/handlers/embeddings.js` emits `event: activity` for every embedding provider (`openrouter`, `ollama-local`, `selfhosted-embedding`, `voyage-ai`, `openai`, etc.) with **zero edits to `embeddingsCore.js`**, preserving `9ROUTER-INV-8` and all `embeddingsCore.test.js` / `ollama-local-embeddings.test.js` unit tests untouched.
   - *(Note on `embeddings.js` telemetry)*: `embeddings.js:143` only calls `saveRequestUsage` when `exactEmbeddingUsage(result.usage)` is non-null, whereas `trackPendingRequest` fires regardless of whether upstream returns exact token usage — so every live embedding call will animate on the graph!
3. **Graph Node Inclusion Scope (`GRAPH_SERVICE_KINDS`)**:
   - Replace `isLLMProvider(id)` (`UsageStats.js:8-12`) with a shared/clear predicate `isGraphProvider(id)` returning `true` when `!p?.serviceKinds || p.serviceKinds.some((k) => GRAPH_SERVICE_KINDS.has(k))` where `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])`.
   - Expand `noAuth` node enumeration (`UsageStats.js:367-370`) from `FREE_PROVIDERS` to `AI_PROVIDERS` filtered by `p.noAuth && !p.hidden && !seen.has(p.id) && isGraphProvider(p.id) && !isProviderDisabled(p.id, availability)`.
   - Verify which `noAuth` providers match `GRAPH_SERVICE_KINDS` after Workstream 2 retires `laya`:
     - `opencode` (`serviceKinds: ["llm", "systemone"]`, `hidden: false`) -> included ONLY when enabled (Workstream 3 toggle!).
     - `ollaya` (`serviceKinds: ["systemone"]`, `hidden: false`) -> **now included** (and toggleable if WS3 covers all `noAuth`!).
     - `mimo-free` & `devin-cli` -> `hidden: true` -> excluded.
     - `edge-tts`, `google-tts`, `coqui`, `tortoise` (`tts`), `local-device` (`stt`), `searxng` (`webSearch`) -> outside `{"llm", "embedding", "systemone"}` -> **not** cluttering the graph!

---

## 2. Workstream 2 — Complete Retirement Blast Radius of `laya` (`p998`)

### 2.1 Active vs. Retired vs. False-Positive Disambiguation

| Entity | Registry / Location | Port / Env / Models | Action |
| :--- | :--- | :--- | :--- |
| **`laya` (`p998`)** — `'Laya System One (Local GPU)'` | `open-sse/providers/registry/laya.js` | `:8000` (`LAYA_SYSTEMONE_URL`), `laya-auto`, `english`, `multilingual`, `typed-decisions`, 1-hop failover to `opencode-zen` | **RETIRE & REMOVE** |
| **`ollaya` (`p997`)** — `'Ollaya System One (Local GPU)'` | `open-sse/providers/registry/ollaya.js` | `:11435` (`OLLAYA_SYSTEMONE_URL`), `pplx-decider:flash-fp16`, `jeb:4b`, `d1:3b`, `d3:mini`, `credence:e4b-calibrated`, 2-hop failover `openrouter -> opencode-zen` | **PRESERVE 100% INTACT** |
| **`ollama-local` embedding models `laya*`** | `open-sse/providers/registry/ollama-local.js:156-161` + `tests/unit/ollama-local-embeddings.test.js:86` | `laya`, `laya:latest`, `laya:421m-english-bf16`, `laya:322m-multilingual-bf16`, `laya:421m-typed-decisions-bf16` (`kind: "embedding"`, `1024d`) | **PRESERVE 100% INTACT (False-Positive Trap!)** |

### 2.2 Complete 100% File-by-File Retirement Inventory

Verified via case-insensitive word-boundary ripgrep (`\blaya\b`) across `src/`, `open-sse/`, `tests/`, `public/`, and `openspec/specs/`. Zero matches exist in `public/providers/` or UI constants.

| Layer | File & Line(s) | Exact Change Required | Notes / Guardrails |
| :--- | :--- | :--- | :--- |
| **Code (Delete)** | `open-sse/providers/registry/laya.js:1-32` | Delete file | Removes `p998` definition |
| **Code (Edit)** | `open-sse/providers/registry/index.js:143,301` | Remove `import p998 from "./laya.js";` and `p998,` export entry | Keep `p997` (`ollaya.js`) immediately adjacent |
| **Code (Edit)** | `open-sse/config/systemoneConfig.js:48,73-79` | Remove `laya` JSDoc bullet and `SYSTEMONE_FAILOVER.laya` block | `SYSTEMONE_FAILOVER.ollaya` stays intact; `systemoneCore.js:161-163` `.next` fallback can remain as harmless single-hop schema compat or be removed (see FQ #4) |
| **Code (Edit)** | `src/sse/handlers/systemone.js:174` | Update comment `// noAuth providers (e.g. local ollaya)` | Cosmetic comment hygiene |
| **Baseline (Edit)** | `tests/__baseline__/alias-baseline.json:230,372` | Remove `"laya": "laya"` (`idToAlias`) and `"laya"` (`modelKeys`) via `node tests/__baseline__/verify-alias.mjs --snapshot` | Verify with `node tests/__baseline__/verify-alias.mjs` (exit 0) |
| **Baseline (No-Op)** | `tests/__baseline__/providers-baseline.json` | **NO CHANGE NEEDED** | Verified: `laya.js` had no `transport` block, so `PROVIDERS` never contained `laya`. `verify-providers.mjs` stays green. |
| **Baseline (No-Op)** | `tests/__baseline__/oauth-urls-baseline.json` | **NO CHANGE NEEDED** | Verified: `laya` has no OAuth config. |
| **Test (Delete)** | `tests/unit/laya-systemone-provider.test.js` | Delete file | Dedicated to retired `p998` |
| **Test (Delete)** | `tests/unit/verify-laya-provider.mjs` | Delete file | Dedicated plain-node verifier for `p998` |
| **Test (Edit)** | `tests/unit/ollaya-systemone-provider.test.js:72-74,93,120-125` | Replace `keeps laya registered` & `SYSTEMONE_FAILOVER.laya` assertions with negative assertions (`expect(REGISTRY.find(e => e.id === "laya")).toBeUndefined()` and `expect(SYSTEMONE_FAILOVER.laya).toBeUndefined()`). | **KEEP `"laya"` in line `186` static-literal ban array** so `systemoneCore.js` never regresses! |
| **Test (Edit)** | `tests/unit/smart-router-noauth.test.js:51-58` | Remove `AI_PROVIDERS.laya` positive checks (or assert `expect(AI_PROVIDERS.laya).toBeUndefined()`), keep `AI_PROVIDERS.ollaya` checks. | Preserves Smart Router `noAuth` coverage |
| **Test (Edit)** | `tests/unit/test-systemone-usage-logic.mjs:34-40,58-59,90-92` | Switch fixture provider/model from `laya` / `laya-auto` to `ollaya` / `pplx-decider:flash-fp16`. | Preserves plain-node usage normalization test |
| **Primary Spec (Retire)** | `openspec/specs/laya-provider/spec.md` | Retire capability via `REMOVED Requirements` delta removing all 4 requirements + `.openspec.yaml` `retire_capabilities: true` (6-condition rule). | Verified: file has only `## Purpose` and `## Requirements`, non-symlinked inside `openspec/specs/`. |
| **Primary Spec (Modify)** | `openspec/specs/smart-router/spec.md:38` | Remove `and laya` from `ModelSelectModal` scenario (`ollaya` remains). | Must preserve scenario header verbatim |
| **Primary Spec (Modify)** | `openspec/specs/systemone-dispatch/spec.md:30,55-56,71,103-104` | Remove `laya` references from abort, ECONNREFUSED, 1-hop failover, and direct-request scenarios; **retain** `"laya"` in line `137` static-literal ban and line `130` notice guard. | Preserves 2-hop `ollaya` & direct `openrouter` requirements |
| **Primary Spec (Modify)** | `openspec/specs/systemone-usage-logs/spec.md:12,21,27,29` | Replace `Laya`/`laya/laya-auto` scenario wording with `ollaya`/`ollaya/pplx-decider:flash-fp16`. | Preserves `input_tokens`/`output_tokens` normalization requirement |
| **Out-of-Repo Skill (Flag)** | `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` | Update `9ROUTER-INV-7` (re-anchor from `laya` `p998` to `ollaya` `p997` + hybrid failover), remove deleted `laya` test commands from Phase 4 & pitfall notes. | Coordinated workspace update outside `oss/9router` repo |
| **Secondary Spec (Flag)** | `O:/workspaces/docker-compose/openspec/specs/laya-service-deployment/spec.md` | Flag to Commander — separate Docker Compose stack (`AGENT-4070:8000`). | Out of scope for `oss/9router` OpenSpec change |
| **Historical SQLite Rows** | `usageHistory`, `usageDaily`, `requestDetails` | **Safe as-is (no destructive migration needed)**. | Historical rows with `provider="laya"` continue rendering safely in `UsageTable` & `ProviderBarChart` via fallback string labels; `ProviderTopology` never renders historical-only providers. |

---

## 3. Workstream 3 — Unified Deep-Module Toggle Seam for `'OpenCode Free'` (`opencode`) & `noAuth` Providers

### 3.1 Critical Provider Identity & `noAuth` Registry Inventory

A common source of confusion is `'OpenCode Free'` vs `'OpenCode Zen'`. Live registry files prove they are completely distinct providers:

| Display Name | `id` | `alias` | `category` | `noAuth` | `serviceKinds` | `hidden` | File |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **OpenCode Free** | `opencode` | `oc` | `free` | **`true`** | `["llm", "systemone"]` | `false` | `open-sse/providers/registry/opencode.js` |
| **OpenCode Zen** | `opencode-zen` | `ocz` | `apikey` | **`false`** (`oauth`/`apikey`) | `["llm", "systemone"]` | `false` | `open-sse/providers/registry/opencode-zen.js` |
| **Ollaya System One (Local GPU)** | `ollaya` | `ollaya` | `apikey` | **`true`** (`authType: "none"`) | `["systemone"]` | `false` | `open-sse/providers/registry/ollaya.js` |
| MiMo Free / Devin CLI | `mimo-free`, `devin-cli` | `mmf`, `dv` | `free` | `true` | `["llm"]` | **`true`** | `mimo-free.js`, `devin-cli.js` |
| Edge/Google/Coqui/Tortoise TTS | `edge-tts`, `google-tts`, `coqui`, `tortoise` | same | `freeTier`/`apikey` | `true` | `["tts"]` | `false` | `*-tts.js`, `coqui.js`, `tortoise.js` |
| Local Device STT | `local-device` | `local-device` | `freeTier` | `true` | `["stt"]` | `false` | `local-device.js` |
| SearXNG | `searxng` | `searxng` | `freeTier` | `true` | `["webSearch"]` | `false` | `searxng.js` |

> **Key takeaway**: `opencode` (`'OpenCode Free'`) is the **only** visible `FREE_PROVIDERS` `noAuth` provider, while `ollaya`, TTS/STT, and `searxng` are visible non-LLM `noAuth` providers across `/dashboard/media-providers/*`.

### 3.2 Verified Root-Cause Table Across All Toggle Surfaces (`file:line`)

| Surface | File & Line | Why `'OpenCode Free'` / `noAuth` Cannot Be Toggled Today | Required Seam Behavior When Disabled |
| :--- | :--- | :--- | :--- |
| **Providers Grid UI** | `src/app/(dashboard)/dashboard/providers/page.js:158-213,581-604` | `ProviderCard` renders `<Toggle>` only when `stats.total > 0` (`:595`). `noAuth` has `0` connections -> always shows green `Ready` badge (`:581`) and no toggle; `handleToggleProvider` (`:196-213`) only PUTs `/api/providers/:id`. | Show `<Toggle>` when `stats.total > 0 \|\| isNoAuth`; compute `isDisabled = isNoAuth ? disabledSet.has(providerId) : stats.allDisabled`; show `Disabled` badge + `opacity-50`; dispatch `PATCH /api/settings` (`disabledProviders`) for `isNoAuth`. |
| **Providers Filter & Sort Utils** | `src/app/(dashboard)/dashboard/providers/utils.js:10-27`; `tests/unit/providers-status-filter.test.js:35-39` | `getConnectionStatus(stats, isNoAuth)` unconditionally returns `"active"` when `isNoAuth === true` (`:11`), even if disabled. `sortProviderCards` checks `!stats.allDisabled && Boolean(info.noAuth \|\| ...)`. | Pass `allDisabled: true` on `stats` for disabled `noAuth` providers (or pass `isDisabled` flag) so `getConnectionStatus` returns `"inactive"` when `stats?.allDisabled`, and `sortProviderCards` naturally demotes disabled `noAuth` cards. Update unit test to cover both enabled & disabled `noAuth`. |
| **NoAuth Detail Page Card** | `src/shared/components/NoAuthProxyCard.js:16-134` (mounted at `providers/[id]/page.js:1645` & `media-providers/[kind]/[id]/page.js:162`) | Already fetches and patches `/api/settings`, but only manages `providerStrategies[providerId]` (proxy pool & rotation) with static `"No authentication required / ready to use"` copy. | Add a clean enable/disable `<Toggle>` in the `NoAuthProxyCard` header bound to `settings.disabledProviders` so users can toggle on both the grid card AND the provider detail page. |
| **Media & Web Providers Grids** | `src/app/(dashboard)/dashboard/media-providers/[kind]/page.js:23-85`, `src/app/(dashboard)/dashboard/media-providers/web/page.js:18-78` | Both `MediaProviderCard` and web `ProviderCard` check `if (isNoAuth) return Ready` BEFORE `if (allDisabled)` (`:36-37`, `:30-31`), and hide `<Toggle>` when `total === 0` (`:76`, `:69`). | Mirror the same `isNoAuth` toggle & `allDisabled`-before-`Ready` precedence so `ollaya`, `edge-tts`, `searxng`, etc. share one consistent UX. |
| **Usage & Analytics Graph** | `src/shared/components/UsageStats.js:343-373` | Unconditionally appends `FREE_PROVIDERS` with `noAuth && !hidden` (`:367-370`) without checking any disabled state. | Exclude disabled `noAuth` providers from the topology node list via `isProviderDisabled(p.id, availability)`. |
| **Model Picker & Selectable Models** | `src/shared/components/ModelSelectModal.js:168-194,356-365`; `src/shared/utils/selectableModels.js:228-255,415-425`; `src/shared/utils/connectionStatus.js:14-29` | Both compute `NO_AUTH_PROVIDER_IDS` unconditionally, only exclude `deactivatedProviderIds` (providers with `>=1` inactive connection), and filter `disabledModels` by exact `m.id` — **never checking `"*"` or `disabledProviders`**. | Filter `noAuthIds` (and all provider groups) through `isProviderDisabled(providerId, { disabledProviders, disabledModels })` so disabled `opencode` (and `ollaya`) models vanish from Combo pickers, Chat pickers, and "Add All Active Models". |
| **`/api/v1/models` & `/api/models`** | `src/app/api/v1/models/route.js:465-470,495-503,580-584`; `src/app/api/models/route.js:12-20` | `/api/v1/models` checks `disabledByAlias[alias].includes("*")` (`v1-models-perf-6201.test.js:125`) — skipping live fetches for disabled `opencode` — while `/api/models` (`:16-19`) only checks `list.includes(m.model)` (ignores `"*"` and `disabledProviders`). | Route both endpoints through `isProviderDisabled(providerId, { disabledProviders, disabledModels })` BEFORE appending `noAuth` virtual connections or triggering `LIVE_MODEL_RESOLVERS`. |
| **Runtime Dispatch (`chat` / `auth` / `systemone` / `smart-router`)** | `src/sse/services/auth.js:80-104`; `src/sse/handlers/systemone.js:175-204`; `src/sse/services/systemoneRouter.js:70-82` | `auth.js:80` unconditionally returns `{ id: "noauth", isActive: true, accessToken: "public" }` for `FREE_PROVIDERS[providerId]?.noAuth`. `systemone.js:176` and `systemoneRouter.js:71` bypass `getProviderCredentials` for any `noAuth` provider without checking disabled state. | In `auth.js:80` (which already calls `await getSettings()` at line `81`!): if `isProviderDisabled(providerId, { disabledProviders: settings.disabledProviders })`, return `null` (so `chat.js` / `embeddings.js` returns 400 `Provider disabled / No credentials` and combos fall through cleanly!). In `systemone.js:176` (already has `settings` at line `107`!) and `systemoneRouter.js:71`: reject / return `null` if the directly requested `noAuth` provider is disabled. |

### 3.3 `codebase-design` Deep-Module Seam Comparison Table

Evaluating candidate persistence + interface seams strictly using `codebase-design` principles (**Module**, **Interface**, **Implementation**, **Depth**, **Seam**, **Adapter**, **Leverage**, **Locality**, **Deletion Test**):

| Design Criterion | **Option A (Recommended): `settings.disabledProviders` + `providerAvailability.js` Deep Module** | **Option B: Reuse `disabledModels[alias] = ["*"]` as Write Seam** | **Option C (Rejected): Synthetic SQLite `providerConnections` Row for `noAuth`** |
| :--- | :--- | :--- | :--- |
| **Module & Seam Location** | Pure shared **Module** `src/shared/utils/providerAvailability.js` backed by `settings.disabledProviders: string[]` (canonical provider IDs) via `settingsRepo.js` + `PATCH /api/settings`, with read-side fallback to `disabledModels["*"]`. | Spread across `disabledModelsRepo.js` (`kv` scope `disabledModels`), `/api/models/disabled`, and every caller checking `["*"]`. | Mutates `providerConnections` table + `connectionsRepo.js` + `auth.js` + `test-batch`. |
| **Interface Surface** | Tiny, pure, zero-I/O **Interface**:<br/>1. `isProviderDisabled(id, state)`<br/>2. `toggleDisabledProvider(list, id, enabled)`<br/>3. `filterEnabledNoAuthIds(ids, state)` | Callers must know alias-vs-ID key quirks (`oc` vs `opencode`), wildcard sentinel `"*"`, and must NOT call `DELETE /api/models/disabled?providerAlias=X` without `id=*` or user's per-model disables are wiped. | Callers must distinguish synthetic `id="noauth"` rows from real credentials everywhere (`test-batch`, `ConnectionsCard`, quota refresh, slim-DB backup). |
| **Depth & Leverage** | **High Depth / High Leverage**: Hides canonical ID resolution (`resolveProviderId`), legacy `disabledModels["*"]` compat, deduplication, and alias lookup behind 3 pure functions reused across 10+ client & server callers and unit tests. | **Shallow / Leaky**: Every caller re-implements alias/ID dual lookup and `"*"` special-casing; `ModelsCard` disabled-count badges break unless patched to filter `"*"`. | **Negative Depth**: Leaks fake connection state into unrelated subsystems. |
| **Locality & Deletion Test** | **Passes Deletion Test**: Deleting `providerAvailability.js` causes canonical ID normalization + `disabledProviders` + legacy `"*"` checks to spill across 10+ files. Fixing a key bug fixes all 10+ callers at once. | **Fails Locality**: Alias vs ID split-brain (`oc` vs `opencode`) already exists between `ModelsCard` and `v1-models-perf-6201.test.js:125`. | **Severe Blast Radius**: Breaks `workstation-9router-parity` slim-DB counts and `"Ready"` vs `"1 Connected"` UX. |
| **Runtime Hot-Path Cost & Existing Adapters** | **Zero new DB reads** on hot paths: `auth.js:81`, `systemone.js:107`, `chat.js:102`, and `NoAuthProxyCard.js:27` ALREADY read `settings`. Two real persistence adapters (`settings.disabledProviders` + legacy `disabledModels["*"]` read-compat) justify the seam. | Forces hot runtime paths (`auth.js`, `systemone.js`, `systemoneRouter.js`) to add a brand-new `getDisabledModels()` SQLite query per request. | Requires schema/migration guard across every connection query. |
| **Per-Model Disable Preservation** | **100% Preserved**: Disabling & re-enabling `opencode` leaves user's per-model disables in `disabledModels` untouched. | **Fragile**: Requires special `id=*` surgical delete; accidental full clear wipes per-model settings. | Preserved, but at unacceptable coupling cost. |
| **Backward Compatibility (`v1-models-perf-6201.test.js`)** | **100% Green**: `isProviderDisabled` honors BOTH `disabledProviders` AND `disabledModels[idOrAlias].includes("*")`. | Green. | Requires separate compat shim. |

### 3.4 Proof of `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`) Safety

Disabling `'OpenCode Free'` (`id: "opencode"`) **cannot** degrade or block the `ollaya` hybrid cloud failover safety net (`openrouter -> opencode-zen/jev-1.13-free`). Proof by direct code trace:

```mermaid
flowchart TD
    subgraph UserToggle["User Disables 'OpenCode Free'"]
        Set["settings.disabledProviders = ['opencode']"]
    end

    subgraph DirectFree["Direct Requests to OpenCode Free (id: 'opencode', alias: 'oc')"]
        D1["POST /v1/chat/completions\nmodel: oc/big-pickle"] --> Auth["src/sse/services/auth.js:80\nFREE_PROVIDERS['opencode']?.noAuth"]
        Auth -->|"isProviderDisabled('opencode') === true"| Reject1["Returns null -> HTTP 400\n(or Combo falls through)"]
        D2["POST /v1/systemone\nmodel: opencode/jev-1.13-free"] --> SysH["src/sse/handlers/systemone.js:176\nresolvedProvider.noAuth"]
        SysH -->|"isProviderDisabled('opencode') === true"| Reject2["HTTP 400 Provider disabled"]
    end

    subgraph Failover["Ollaya System One / Smart Router Failover Ladder"]
        Oll["POST /v1/systemone or resolveSmartChoice()\nmodel: ollaya/pplx-decider:flash-fp16"] --> Core["open-sse/handlers/systemoneCore.js:167-237"]
        Core -->|"Attempt 0 fails (5s timeout / ECONNREFUSED / 422)"| Hop1["Hop 1: openrouter/perplexity/pplx-decider-v1.3:free\n(requiresCredentials: true -> resolveCredentials)"]
        Hop1 -->|"Hop 1 fails or no key"| Hop2["Hop 2: SYSTEMONE_FAILOVER.ollaya.hops[1]\nprovider: 'opencode-zen' (!= 'opencode')\nmodel: 'jev-1.13-free'\nrequiresCredentials: false\ncredentials: { accessToken: 'public' }"]
        Hop2 -->|"Bypasses auth.js & disabledProviders completely"| Ok["POST https://opencode.ai/zen/v1/systemone\nHTTP 200 Decision Returned!"]
    end

    Set -.->|"Blocks"| Auth
    Set -.->|"Blocks"| SysH
    Set -.->|"ZERO coupling"| Hop2
```

**5-Point Code Verification**:
1. Distinct IDs: `'OpenCode Free'` is `id: "opencode"` (`open-sse/providers/registry/opencode.js:2`); `'OpenCode Zen'` is `id: "opencode-zen"` (`open-sse/providers/registry/opencode-zen.js:4`).
2. `SYSTEMONE_FAILOVER.ollaya.hops[1]` (`open-sse/config/systemoneConfig.js:65-70`) explicitly sets `provider: "opencode-zen"`, `model: "jev-1.13-free"`, `credentials: { accessToken: "public" }` with `requiresCredentials` omitted (`false`).
3. `open-sse/handlers/systemoneCore.js:183,210` checks `if (current.requiresCredentials)` — which is `false` for Hop 2 — so `resolveCredentials` and `src/sse/services/auth.js` are **never called** for Hop 2.
4. `systemoneCore.js:239` resolves `PROVIDER_MEDIA["opencode-zen"].systemoneConfig` (`https://opencode.ai/zen/v1/systemone`) directly from static registry metadata, independent of `settings.disabledProviders`.
5. Even in `src/sse/handlers/systemone.js:176` and `src/sse/services/systemoneRouter.js:71`, the `disabledProviders` guard runs only against the *directly requested* `provider` (`"ollaya"`), never against internal failover hops configured in `SYSTEMONE_FAILOVER`.

---

## 4. Cross-Workstream Integration Notes & Edge Cases

1. **Zero Extra HTTP Waterfall for `disabledProviders` in Client Components**:
   - `UsageStats.js`, `providers/page.js`, `media-providers/[kind]/page.js`, `media-providers/web/page.js`, and `ModelSelectModal.js` all fetch `/api/providers` on mount/open.
   - Either (a) add `disabledProviders: settings.disabledProviders || []` as an additive field on `GET /api/providers` (`src/app/api/providers/route.js:50-85`, zero breaking change to callers reading `d.connections` and zero extra round-trips), OR (b) fetch `/api/settings` in parallel inside each component's existing `Promise.all(...)`. Option (a) + `/api/settings` read in `NoAuthProxyCard` minimizes latency and guarantees `ModelSelectModal` / `UsageStats` / `providers/page.js` always get a single atomic snapshot.
2. **Interaction Between Workstream 1 & Workstream 3**:
   - When Workstream 1 expands `UsageStats.js` graph nodes to include `noAuth` providers matching `{"llm", "embedding", "systemone"}`, `ollaya` automatically appears on the graph alongside `opencode`.
   - When Workstream 3 disables `opencode`, `'OpenCode Free'` immediately vanishes from the graph while `ollaya` stays visible and animates on every Smart Router / `/v1/systemone` call.
3. **Other Media `noAuth` Handlers (`tts.js`, `stt.js`, `search.js`, `fetch.js`, `imageGeneration.js`, `videoGeneration.js`)**:
   - Verified via ripgrep: `tts.js:81`, `stt.js:77`, `search.js:140`, `fetch.js:145`, `imageGeneration.js:90`, `videoGeneration.js:140` also have `if (resolvedProvider.noAuth)` branches. If Workstream 3 enables toggling ALL `noAuth` providers across `/dashboard/media-providers/*`, enforcing `isProviderDisabled` in those handlers too keeps UI toggle state and runtime dispatch 100% consistent (see Frontier Question #5).

---

## 5. Frontier Questions (For Commander Ratification Before Stage 1B Proposal)

Ordered by dependency (upstream scope & UX contracts before implementation details). **Silence is not acceptance** — confirm or override each `->` recommended default before proceeding to `/openspec-propose`:

1. **Q1 — Packaging Scope (Single Change vs. Split Changes)**:
   Should all 3 workstreams ship in a **single cohesive OpenSpec change** inside `O:/workspaces/oss/9router/openspec` (e.g., `usage-graph-activity-laya-retirement-noauth-toggle`), or be split into 2–3 sequential changes?
   - `->` **Recommended Default**: **Single coordinated change** in `O:/workspaces/oss/9router/openspec` with 3 cleanly separated task groups — because Workstream 1 (adding `systemone`/`embedding` `noAuth` nodes to `UsageStats.js`) directly intersects Workstream 2 (removing `laya` so it doesn't newly appear on the graph!) and Workstream 3 (filtering disabled `opencode` out of the exact same `UsageStats.js` node builder).

2. **Q2 — Activity Flash Hold Duration (`MIN_ACTIVITY_FLASH_MS`) & Transient Failover Node Behavior**:
   In `UsageStats.js` + `ProviderTopology.js`:
   - (a) Bump `MIN_ACTIVITY_FLASH_MS` from `120ms` to **`500ms`** (matching one full `400–560ms` energy-orb transit and `300ms` glow transition) and fix the `visibleUntil` rapid-burst extension bug?
   - (b) When an active SSE `event: activity` arrives for a failover provider that has no configured node on the graph (e.g., Hop 2 `opencode-zen` when no `opencode-zen` connection is configured), should `ProviderTopology` **keep static nodes and count only visible active nodes in `activeCount`**, OR **temporarily mount a transient node for that failover provider during the flash**?
   - `->` **Recommended Default**: **(a) `500ms` + burst fix**, and **(b) count only visible active nodes by default (zero layout jump / `fitView` thrash)** while documenting transient failover node mounting as an optional future enhancement. *(Alternative: mount transient node if Commander wants Hop 2 `opencode-zen` visually visible even when unconfigured.)*

3. **Q3 — Topology Graph Service-Kind Scope (`GRAPH_SERVICE_KINDS`)**:
   Confirm expanding `UsageStats.js` topology nodes from `{"llm"}` to **`{"llm", "embedding", "systemone"}`** (surfaces `ollaya`, `selfhosted-embedding`, `voyage-ai`, `v1m`, `nace`, while keeping `tts`/`stt`/`webSearch`/`webFetch`/`image` providers off the main overview graph to prevent visual crowding).
   - `->` **Recommended Default**: **Yes — `{"llm", "embedding", "systemone"}`**, including enabled `noAuth` providers (`ollaya`, `opencode`) and excluding `hidden: true` providers (`mimo-free`, `devin-cli`).

4. **Q4 — `laya` (`p998`) Cleanup Boundaries**:
   Confirm:
   - (a) Retire `openspec/specs/laya-provider/spec.md` (`retire_capabilities: true`), update `openspec/specs/{smart-router,systemone-dispatch,systemone-usage-logs}/spec.md`, delete `laya.js` + `laya` tests, re-snapshot `alias-baseline.json`, and keep `ollama-local` `laya*` embedding models + `ollaya` (`p997`) 100% intact.
   - (b) Leave `O:/workspaces/docker-compose/openspec/specs/laya-service-deployment/spec.md` untouched in this change (handled separately if/when the `AGENT-4070:8000` Docker container is decommissioned), and update `9ROUTER-INV-7` in `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` in the post-archive/follow-up step so daily upstream syncs do not break on deleted `laya` test files.
   - `->` **Recommended Default**: **Yes to both (a) and (b)** (with `9ROUTER-INV-7` skill sync explicitly tracked as a post-merge operational task so daily sync watchdog stays green).

5. **Q5 — `noAuth` Toggle Scope (`OpenCode Free` Only vs. All Visible `noAuth` Providers)**:
   Should the `settings.disabledProviders` + `providerAvailability.js` toggle apply uniformly to **all visible `noAuth` providers** across `/dashboard/providers` (`opencode`), `/dashboard/media-providers/[kind]` (`ollaya`, `edge-tts`, `google-tts`, `coqui`, `tortoise`, `local-device`), and `/dashboard/media-providers/web` (`searxng`) — including runtime enforcement in `auth.js`, `systemone.js`, `systemoneRouter.js`, and media `noAuth` handlers — or strictly to `FREE_PROVIDERS` (`opencode`)?
   - `->` **Recommended Default**: **All visible `noAuth` providers uniformly** via the single `providerAvailability.js` deep module (same `<Toggle>` on `ProviderCard`, `MediaProviderCard`, web `ProviderCard`, and `NoAuthProxyCard`). Zero extra UI complexity, lets Commander disable `opencode` today AND toggle `ollaya` or `edge-tts` if ever desired, while keeping `SYSTEMONE_FAILOVER` Hop 2 `opencode-zen/jev-1.13-free` unconditionally protected.

6. **Q6 — Client Delivery Seam for `disabledProviders`**:
   Should `GET /api/providers` include additive `disabledProviders: string[]` alongside `connections` (zero extra HTTP requests in `UsageStats`, `ModelSelectModal`, `providers/page.js`, and `media-providers/*`), or should each client component add a parallel `fetch("/api/settings")` call?
   - `->` **Recommended Default**: **Include additive `disabledProviders` in `GET /api/providers`** (and keep `GET`/`PATCH /api/settings` as the canonical settings endpoint used by `NoAuthProxyCard` and toggle writes) — backwards-compatible with every existing consumer while avoiding extra round-trips on modal open and dashboard mount.

---

## Hard Exit Gate

Stage 1A Exploration is complete and persisted strictly under Primary `O:/workspaces/oss/9router/openspec/workspace/explorations/`. No source files, tests, `openspec/config.yaml`, or `openspec/changes/` files were modified.

**Next Step**: Once Commander confirms or adjusts Frontier Questions #1–#6, proceed to Stage 1B (`/openspec-propose` under Primary `O:/workspaces/oss/9router/openspec`) and relocate/link this exploration snapshot into `openspec/changes/<slug>/explorations/`.
