# Design: Usage Graph Live Activity, `laya` (`p998`) Retirement, and Unified `noAuth` Provider Toggle

## Context

This design implements the Commander-ratified Stage 1A Exploration (`explorations/2026-12-29-usage-graph-systemone-embeddings-exploration.md`) inside isolated §9 worktree `O:/workspaces/.worktrees/wt-9router-usage-graph-noauth` under Primary `OPENSPEC_ROOT`.

- **Graphify Phase 1 AST Grounding** (HEAD `43068de0b66dd8c6d12043bfd7bc62283a254b1a`):
  - Hubs: `proxyAwareFetch()`, `handleChatCore()`, `DefaultExecutor`
  - Verified edges: `handleSystemone() -> persistSystemoneTelemetry(), resolveSystemoneHopCredentials()`; `handleSystemoneCore() -> SYSTEMONE_OPENCODE_PROVIDERS, isSystemoneContextOverflowError(), buildSystemoneUrl()`; `handleEmbeddingsCore() -> buildEmbeddingProxyOptions(), shouldUseProxyFetch()`
- **KB Context Cross-Checked (Live Code Authoritative)**: `blueprint-9router-{srs,architecture,manual}`, `workspaces-docs:9router-systemone-hybrid-failover-architecture`
- **Secondary Spec Roots (Read-Only)**: `workstation-9router-parity/spec.md`, `centralized-ai-router/spec.md`, `laya-service-deployment/spec.md`, and `9router-upstream-sync/SKILL.md` (`9ROUTER-INV-7`, `9ROUTER-INV-8`).

## Goals / Non-Goals

**Goals:**
1. Surface `llm`, `embedding`, and `systemone` providers (including enabled `noAuth` providers like `ollaya` and `opencode`) on the Usage & Analytics topology graph while excluding `hidden: true` and unrelated media-only providers (`tts`, `stt`, `webSearch`, `webFetch`, `image`, `video`, `music`).
2. Emit live SSE `event: activity` frames via `trackPendingRequest` for `/v1/systemone`, Smart Router (`/internal/smart-router`), and `/v1/embeddings` — including per-hop failover visualization for `ollaya -> openrouter -> opencode-zen` — with `MIN_ACTIVITY_FLASH_MS = 500`ms, rapid-burst deadline extension, and visible-only `activeCount` consistency.
3. Cleanly retire `'Laya System One (Local GPU)'` (`laya`, `p998`) across registry, failover config, `alias-baseline.json`, unit tests, and canonical specs (`retire_capabilities: true`) while keeping `ollaya` (`p997`) and `ollama-local` `laya*` embedding models 100% intact.
4. Provide a single pure deep-module availability seam (`providerAvailability.js` + `settings.disabledProviders`) so all visible `noAuth` providers (`opencode`, `ollaya`, `edge-tts`, `google-tts`, `coqui`, `tortoise`, `local-device`, `searxng`) can be toggled cleanly across dashboard grids, `NoAuthProxyCard`, topology graph, model pickers, catalog endpoints, and runtime handlers without breaking `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`).

**Non-Goals:**
- Modifying `open-sse/handlers/embeddingsCore.js` (`9ROUTER-INV-8` remains untouched).
- Mounting transient failover nodes on `ProviderTopology` for unconfigured failover targets (ratified: static nodes only, zero `fitView` layout thrash).
- Decommissioning the separate `AGENT-4070:8000` Docker Compose stack (`O:/workspaces/docker-compose/openspec/specs/laya-service-deployment/spec.md`) or mutating out-of-repo workspace skills in this PR.
- Backfilling or deleting historical SQLite rows in `usageHistory` / `usageDaily` / `requestDetails` referencing `provider = "laya"`.

## Decisions

### Decision 1: Pure Deep Module `src/shared/utils/providerAvailability.js` Backed by `settings.disabledProviders`

- **Module & Interface**: Create `src/shared/utils/providerAvailability.js` (zero I/O, shared by both Next.js client components and Node/SSE handlers) exporting a narrow, deep interface:
  - `normalizeDisabledProviders(list)`: resolves every entry via `resolveProviderId(id)`, deduplicates, and returns a canonical sorted `string[]`.
  - `isProviderDisabled(providerId, { disabledProviders = [], disabledModels = null } = {})`: returns `true` when canonical `resolveProviderId(providerId)` appears in `disabledProviders` **OR** when legacy `disabledModels` contains `"*"` under any of `providerId`, canonical ID, or `getProviderAlias(providerId)`.
  - `toggleDisabledProvider(disabledProviders, providerId, enabled)`: immutable pure updater returning the next canonical `disabledProviders` array for `PATCH /api/settings`.
  - `filterEnabledNoAuthProviderIds(providerIds, availability)`: filters a `noAuth` provider ID list through `!isProviderDisabled(...)`.
- **Persistence & Delivery Seam**:
  - Add `disabledProviders: []` to `DEFAULT_SETTINGS` in `src/lib/db/repos/settingsRepo.js` and sanitize/normalize `body.disabledProviders` inside `PATCH /api/settings` (`src/app/api/settings/route.js`) if provided (must be array of non-empty strings -> canonicalized).
  - Return additive `disabledProviders: settings.disabledProviders || []` on `GET /api/providers` (`src/app/api/providers/route.js`) so `UsageStats.js`, `ModelSelectModal.js`, `providers/page.js`, `media-providers/[kind]/page.js`, and `media-providers/web/page.js` receive connections and disabled state in one atomic fetch with zero extra HTTP waterfall.
- **Why over alternatives**:
  - *Rejected `disabledModels["*"]` write path*: suffers from alias-vs-ID split-brain (`oc` vs `opencode`), collides with per-model disable/enable (`DELETE /api/models/disabled?providerAlias=...` without `id`), and would force hot SSE dispatch handlers (`auth.js`, `systemone.js`) to add a second SQLite query when they already read `getSettings()`. Read-side `"*"` compatibility in `providerAvailability.js` preserves `tests/unit/v1-models-perf-6201.test.js:125` with zero regressions.
  - *Rejected synthetic `providerConnections` DB rows*: leaks fake connection records into `test-batch`, `ConnectionsCard`, quota refresh, and `workstation-9router-parity` slim-DB parity counts.
- **Deletion Test**: Deleting `providerAvailability.js` spills canonical ID normalization, `disabledProviders` checks, and legacy `"*"` wildcard handling across 12+ files (`providers/page.js`, `providers/utils.js`, `NoAuthProxyCard.js`, `media-providers/[kind]/page.js`, `media-providers/web/page.js`, `UsageStats.js`, `ModelSelectModal.js`, `selectableModels.js`, `api/v1/models/route.js`, `api/models/route.js`, `auth.js`, `systemone.js`, `systemoneRouter.js`, and media `noAuth` handlers).

### Decision 2: `onAttemptStart` Dependency-Injection Seam in `systemoneCore.js` & `embeddings.js` Wrapper

```mermaid
sequenceDiagram
    participant Caller as systemone.js / systemoneRouter.js
    participant Core as open-sse/handlers/systemoneCore.js
    participant Repo as usageRepo.js (trackPendingRequest)
    participant SSE as /api/usage/stream -> UsageStats -> ProviderTopology

    Caller->>Core: handleSystemoneCore({ ..., onAttemptStart })
    loop Each attempt i (0: ollaya, 1: openrouter, 2: opencode-zen)
        Core->>Caller: finish = onAttemptStart({ provider, model, connectionId, attemptIndex })
        Caller->>Repo: pending = trackPendingRequest(model, provider, connectionId, true)
        Repo-->>SSE: emit("activity") -> [provider] (hold >= 500ms)
        Core->>Core: fetch(attemptUrl)
        Core->>Caller: finally: finish(failed = !ok && !signal?.aborted)
        Caller->>Repo: pending.finish(failed)
        Repo-->>SSE: emit("activity") -> [] (+ errorProvider if failed)
    end
```

- **Zero `src/` Coupling in `open-sse/`**: `open-sse/handlers/systemoneCore.js` MUST import zero modules from `src/` and contain zero provider/model string literals (`openspec/specs/systemone-dispatch/spec.md:133-138`, pinned by `tests/unit/ollaya-systemone-provider.test.js:180-198`).
- **Seam Contract**:
  - `handleSystemoneCore` accepts optional `onAttemptStart = null`.
  - Immediately before `fetch(attemptUrl, ...)`, invoke `const onAttemptEnd = typeof onAttemptStart === "function" ? onAttemptStart({ provider: current.provider, model: current.model, connectionId: attemptCredentials?.connectionId ?? null, attemptIndex: i }) : null;`.
  - Track `let attemptFailed = true;` inside the attempt `try`, set `attemptFailed = false;` on caller abort (`signal?.aborted`) or successful JSON parse, and invoke `if (typeof onAttemptEnd === "function") onAttemptEnd(attemptFailed);` in `finally` (guarding against callback exceptions so telemetry can never break dispatch).
  - Create a small reusable helper `createSystemoneAttemptTracker()` in `src/sse/services/systemoneActivity.js` (wrapping `trackPendingRequest(model, provider, connectionId, true)` -> `(failed) => pending?.finish(Boolean(failed))`) and inject it from both `src/sse/handlers/systemone.js` (noAuth and credentialed branches) and `src/sse/services/systemoneRouter.js`.
- **Embeddings Seam (`9ROUTER-INV-8` Untouched)**:
  - In `src/sse/handlers/embeddings.js` around `handleEmbeddingsCore(...)`, acquire `const pending = trackPendingRequest(model, provider, credentials.connectionId, true);` and call `pending?.finish(failed)` in `finally` (`failed = !result?.success`). Zero changes to `open-sse/handlers/embeddingsCore.js`.

### Decision 3: Usage Graph Inclusion, `MIN_ACTIVITY_FLASH_MS = 500`, Burst Fix, and Visible `activeCount`

- **Topology Node Inclusion (`UsageStats.js`)**:
  - Replace `isLLMProvider(id)` with `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` and `isGraphProvider(id)` (returns `true` if `!p?.serviceKinds || p.serviceKinds.some((k) => GRAPH_SERVICE_KINDS.has(k))`).
  - Extract a pure exported helper `buildGraphProviders({ connections, nodes, disabledProviders, disabledModels })` (easily unit-testable without DOM rendering) that:
    1. Deduplicates active non-hidden connections passing `isGraphProvider(c.provider)` and `!isProviderDisabled(c.provider, availability)`.
    2. Appends non-hidden `AI_PROVIDERS` entries where `p.noAuth && !seen.has(p.id) && isGraphProvider(p.id) && !isProviderDisabled(p.id, availability)`.
- **Flash Hold & Burst Extension (`UsageStats.js`)**:
  - Raise `MIN_ACTIVITY_FLASH_MS` from `120` to `500` (exceeding both `ProviderNode` `300ms` CSS glow transition and `TopologyEdge` `400–560ms` orb animation).
  - Fix `showActivity(active)` so every `id` in `active` refreshes `visibleUntil.set(id, Math.max(visibleUntil.get(id) || 0, now + MIN_ACTIVITY_FLASH_MS))` — eliminating rapid-burst truncation when a second call overlaps the tail of the first call's hold window.
- **Visible `activeCount` Consistency (`ProviderTopology.js`)**:
  - Compute `visibleActiveCount = providers.reduce((n, p) => n + (activeSet.has(p.provider?.toLowerCase()) ? 1 : 0), 0)` and pass `data: { activeCount: visibleActiveCount }` to `RouterNode` instead of `activeSet.size`. Static nodes remain unchanged (no transient failover nodes).

### Decision 4: Full `laya` (`p998`) Retirement & `SYSTEMONE_FAILOVER` Hop 2 Isolation

- **Retirement Scope**:
  - Delete `open-sse/providers/registry/laya.js`, remove `p998` from `open-sse/providers/registry/index.js`, remove `SYSTEMONE_FAILOVER.laya` from `open-sse/config/systemoneConfig.js`, and update `src/sse/handlers/systemone.js:174` comment. Keep `systemoneCore.js:161-163` `.next` schema fallback as harmless single-hop backward compat.
  - Re-snapshot `tests/__baseline__/alias-baseline.json` (`verify-alias.mjs --snapshot`); leave `providers-baseline.json` and `oauth-urls-baseline.json` untouched (verified 0 diff).
  - Delete `tests/unit/laya-systemone-provider.test.js` and `tests/unit/verify-laya-provider.mjs`; update `ollaya-systemone-provider.test.js` (keeping `"laya"` in the static-literal ban), `smart-router-noauth.test.js`, and `test-systemone-usage-logic.mjs`.
  - **False-Positive Protection**: Do NOT touch `open-sse/providers/registry/ollama-local.js:156-161` (`laya*` embedding models) or `tests/unit/ollama-local-embeddings.test.js:86`.
- **Hop 2 `opencode-zen/jev-1.13-free` Isolation Proof**:
  - `'OpenCode Free'` is `id: "opencode"` (`alias: "oc"`, `category: "free"`, `noAuth: true`).
  - `SYSTEMONE_FAILOVER.ollaya.hops[1]` targets `provider: "opencode-zen"` (`alias: "ocz"`, `category: "apikey"`, NOT `noAuth`) with `requiresCredentials: false` and inline `credentials: { accessToken: "public" }`.
  - Runtime `disabledProviders` refusal runs only on direct requests (`auth.js:80` for `FREE_PROVIDERS[providerId]?.noAuth`, `systemone.js:176`, `systemoneRouter.js:71`, and media `noAuth` handlers `tts.js`, `stt.js`, `search.js`, `fetch.js`, `imageGeneration.js`, `videoGeneration.js`), never inside `handleSystemoneCore` failover hops.

## Risks / Trade-offs

- **[Risk] Existing clients sending `laya/*` break after retirement** -> *Mitigation*: Expected breaking change ratified by Commander; `ollaya/pplx-decider:flash-fp16` is the live local GPU replacement and `openspec/specs/laya-provider/spec.md` documents the exact migration path.
- **[Risk] Disabling `ollaya` via `noAuth` toggle causes Smart Router combos pointing at `ollaya/*` to skip Smart Router** -> *Mitigation*: `resolveSmartChoice` fails open (`return null`) so combo chat transparently falls back to static model order without breaking user chat traffic.
- **[Risk] Out-of-repo daily upstream sync skill (`9ROUTER-INV-7`) still references deleted `laya` test files until updated** -> *Mitigation*: Tracked explicitly in `## Workflow follow-up` and Phase 5 post-archive close-out so `9router-upstream-sync/SKILL.md` is updated immediately after merge.
- **[Risk] `providers/utils.js` signature change could break existing callers/tests** -> *Mitigation*: Encode disabled `noAuth` state via `stats.allDisabled = true` (already checked by `sortProviderCards` and `ProviderCard`) and inspect `stats?.allDisabled` before `if (isNoAuth)` in `getConnectionStatus(stats, isNoAuth)` — preserving the exact 2-parameter signature and adding explicit unit tests for enabled vs disabled `noAuth` in `tests/unit/providers-status-filter.test.js`.

## Migration Plan

1. **No destructive DB migration**: `settingsRepo.js` `mergeWithDefaults` automatically backfills `disabledProviders: []` on existing `data.sqlite` rows without altering schema or existing connections.
2. **Legacy `disabledModels["*"]` compatibility**: Existing installations that manually inserted `{ opencode: ["*"] }` continue working seamlessly via `isProviderDisabled` read-side fallback.
3. **Rollback**: Standard `git revert` on `oss/9router` cleanly restores `laya.js` and prior behavior; `settings.disabledProviders` is safely ignored by older versions.

## Architecture Updates

Post-archive Phase 5 documentation targets (read-only until archive approval):
- **KB Blueprints (`blueprint-9router-srs`, `blueprint-9router-architecture`, `blueprint-9router-manual`)**: Document `usage-topology-activity` (graph `llm`/`embedding`/`systemone` inclusion, `onAttemptStart` SSE activity seam, `500ms` flash hold), `noauth-provider-availability` (`settings.disabledProviders` + `providerAvailability.js`), and removal of legacy `laya` (`p998`) in favor of `ollaya` (`p997`).
- **KB Doc (`workspaces-docs:9router-systemone-hybrid-failover-architecture`)**: Remove legacy `laya` 1-hop references and note `opencode-zen` Hop 2 isolation from `'OpenCode Free'` (`opencode`) toggle state.
- **Workspace Skill (`O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md`)**: Re-anchor `9ROUTER-INV-7` to `ollaya` (`p997`) hybrid failover + System One telemetry and remove deleted `laya` test commands from Phase 4.
