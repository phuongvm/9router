# Proposal

## Why

9Router's Usage & Analytics topology graph is currently blind to System One decision calls (`/v1/systemone`, Smart Router `/internal/smart-router`) and Embeddings (`/v1/embeddings`), excluding non-LLM providers like `ollaya` and `selfhosted-embedding` and never animating active edges outside chat completions. At the same time, retired legacy `'Laya System One (Local GPU)'` (`laya`, `p998`) duplicates active `'Ollaya System One (Local GPU)'` (`ollaya`, `p997`), and unauthenticated (`noAuth`) providers such as `'OpenCode Free'` (`id: "opencode"`) always render on the topology graph with no disable toggle in the dashboard or runtime dispatch.

## What Changes

- **Usage Graph Inclusion & Live SSE Activity Animation**:
  - Expand `UsageStats` topology graph node inclusion from `{"llm"}` to `{"llm", "embedding", "systemone"}`, including enabled non-hidden `noAuth` providers (`ollaya`, `opencode`) while keeping media-only `tts`/`stt`/`webSearch`/`image` providers off the overview graph.
  - Inject an optional `onAttemptStart` lifecycle callback into `open-sse/handlers/systemoneCore.js` (preserving zero `src/` imports and zero hardcoded literals) so `src/sse/handlers/systemone.js` and `src/sse/services/systemoneRouter.js` emit real-time `trackPendingRequest` SSE `event: activity` frames for every primary and failover hop.
  - Wrap `handleEmbeddingsCore` inside `src/sse/handlers/embeddings.js` with `trackPendingRequest` (`try/finally`), keeping `open-sse/handlers/embeddingsCore.js` and `9ROUTER-INV-8` untouched.
  - Increase `MIN_ACTIVITY_FLASH_MS` from `120ms` to `500ms` (matching `300ms` node glow and `400–560ms` SVG particle transit), fix the `visibleUntil` rapid-burst truncation bug in `UsageStats.js`, and align `ProviderTopology` `activeCount` strictly to visible rendered provider nodes (static nodes only, zero transient layout thrash).
- **Retire `'Laya System One (Local GPU)'` (`laya` / `p998`)** (**BREAKING** for legacy `laya/*` callers):
  - Delete `open-sse/providers/registry/laya.js`, remove `p998` from `open-sse/providers/registry/index.js`, remove `SYSTEMONE_FAILOVER.laya` from `open-sse/config/systemoneConfig.js`, re-snapshot `tests/__baseline__/alias-baseline.json`, delete `laya`-only unit tests, migrate shared System One tests/specs to `ollaya`, and retire canonical capability `openspec/specs/laya-provider/spec.md` (`retire_capabilities: true`).
  - Preserve `ollaya` (`p997`), `ollama-local` embedding models named `laya*` (`open-sse/providers/registry/ollama-local.js:156-161`), and `"laya"` inside the `systemoneCore.js` static-literal regression ban.
- **Unified `noAuth` Provider Toggle (`'OpenCode Free'` & All Visible `noAuth` Providers)**:
  - Introduce pure deep module `src/shared/utils/providerAvailability.js` backed by canonical `settings.disabledProviders` (`PATCH /api/settings`) with read-side backward compatibility for legacy `disabledModels["*"]`.
  - Include additive `disabledProviders` on `GET /api/providers` and expose enable/disable `<Toggle>` controls across `/dashboard/providers`, `/dashboard/media-providers/[kind]`, `/dashboard/media-providers/web`, and `NoAuthProxyCard`.
  - Enforce availability consistently across `UsageStats`, `ModelSelectModal`, `selectableModels`, `/api/v1/models`, `/api/models`, and runtime dispatch (`auth.js`, `systemone.js`, `systemoneRouter.js`, and media `noAuth` handlers) while guaranteeing `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`) remains unaffected when `opencode` (`'OpenCode Free'`) is disabled.

## Capabilities

### New Capabilities

- `usage-topology-activity`: Topology graph service-kind inclusion (`llm`, `embedding`, `systemone`), live SSE `event: activity` tracking across chat, System One, Smart Router, and embeddings, visible-node `activeCount` consistency, and `500ms` activity flash hold with rapid-burst extension.
- `noauth-provider-availability`: Canonical `settings.disabledProviders` persistence (with legacy `disabledModels["*"]` read compatibility), dashboard `<Toggle>` controls for all visible `noAuth` providers, catalog/picker filtering, and runtime dispatch refusal without impacting `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen`).

### Modified Capabilities

- `laya-provider`: **RETIRING** — remove all four legacy `laya` (`p998`) provider requirements (`retire_capabilities: true`).
- `smart-router`: Update `Surface Local Decision Engines in UI Router Picker` to drop retired `laya` and respect disabled `noAuth` providers; update `NoAuth Provider Dispatch in Smart Router` to fail open when the configured `noAuth` router provider is disabled.
- `systemone-dispatch`: Remove retired `laya` failover references from cancellation, diagnostic, provenance, and failover ladder requirements while preserving `ollaya` 2-hop hybrid failover and the static-literal ban; add optional `onAttemptStart` lifecycle callback requirement.
- `systemone-usage-logs`: Update System One usage and failover logging scenarios from retired `laya` to active `ollaya` while retaining token normalization and provenance attribution invariants.

## Impact

- **Primary Repo (`O:/workspaces/oss/9router`)**:
  - `open-sse/`: `providers/registry/{laya.js (delete), index.js}`, `config/systemoneConfig.js`, `handlers/systemoneCore.js`. (`open-sse/handlers/embeddingsCore.js` remains untouched per `9ROUTER-INV-8`.)
  - `src/`: `shared/utils/providerAvailability.js` (new), `lib/db/repos/settingsRepo.js`, `app/api/providers/route.js`, `app/api/v1/models/route.js`, `app/api/models/route.js`, `shared/components/{UsageStats.js, ModelSelectModal.js, NoAuthProxyCard.js}`, `shared/utils/selectableModels.js`, `app/(dashboard)/dashboard/usage/components/ProviderTopology.js`, `app/(dashboard)/dashboard/providers/{page.js, utils.js}`, `app/(dashboard)/dashboard/media-providers/{[kind]/page.js, web/page.js}`, `sse/services/{auth.js, systemoneRouter.js}`, `sse/handlers/{systemone.js, embeddings.js, tts.js, stt.js, search.js, fetch.js, imageGeneration.js, videoGeneration.js}`.
  - `tests/`: Delete `unit/laya-systemone-provider.test.js` and `unit/verify-laya-provider.mjs`; update `tests/__baseline__/alias-baseline.json` (`providers-baseline.json` unaffected), `unit/ollaya-systemone-provider.test.js`, `unit/smart-router-noauth.test.js`, `unit/test-systemone-usage-logic.mjs`, `unit/providers-status-filter.test.js`; add new unit tests for `providerAvailability`, `usage-topology-activity`, `systemoneCore` `onAttemptStart`, `embeddings` activity tracking, and `noAuth` runtime refusal + Hop 2 `opencode-zen` safety.
- **Secondary / Post-Archive Impact (Out of Repo, Flagged for Phase 5)**:
  - `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md`: Re-anchor `9ROUTER-INV-7` from retired `laya` to `ollaya` hybrid failover and drop deleted `laya` test commands from Phase 4.
  - `O:/workspaces/docker-compose/openspec/specs/laya-service-deployment/spec.md`: Separate `AGENT-4070:8000` Docker stack (not modified by this change).
  - KB Blueprints (`blueprint-9router-{srs,architecture,manual}`, `workspaces-docs:9router-systemone-hybrid-failover-architecture`): Refresh in Phase 5 post-archive.
