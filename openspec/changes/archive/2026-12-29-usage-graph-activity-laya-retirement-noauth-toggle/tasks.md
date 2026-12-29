# Tasks

## 1. Retire Laya System One (`p998`) While Preserving Ollaya (`p997`) and `ollama-local` `laya*` Models

- [x] 1.1 Delete `open-sse/providers/registry/laya.js`, remove `p998` import/export from `open-sse/providers/registry/index.js`, remove `SYSTEMONE_FAILOVER.laya` and its comment from `open-sse/config/systemoneConfig.js`, and update the `noAuth` comment in `src/sse/handlers/systemone.js` while leaving `ollaya.js` and `ollama-local.js:156-161` untouched.
  - Proof: `node.exe -e "import('./open-sse/providers/registry/index.js').then(({default:r})=>{if(r.find(e=>e.id==='laya'))process.exit(1);if(!r.find(e=>e.id==='ollaya'))process.exit(1);const ol=r.find(e=>e.id==='ollama-local');if(!ol?.models?.some(m=>m.id==='laya'))process.exit(1);console.log('ok');})"`
- [x] 1.2 Re-snapshot `tests/__baseline__/alias-baseline.json` (`verify-alias.mjs --snapshot`) to drop `laya` and verify `verify-alias.mjs`, `verify-providers.mjs`, and `verify-oauth-urls.mjs` all exit `0`.
  - Proof: `node.exe tests/__baseline__/verify-alias.mjs && node.exe tests/__baseline__/verify-providers.mjs && node.exe tests/__baseline__/verify-oauth-urls.mjs`
- [x] 1.3 Delete `tests/unit/laya-systemone-provider.test.js` and `tests/unit/verify-laya-provider.mjs`; update `tests/unit/ollaya-systemone-provider.test.js` (asserting `laya` is absent while keeping `"laya"` in the `systemoneCore.js` static-literal ban), `tests/unit/smart-router-noauth.test.js`, and `tests/unit/test-systemone-usage-logic.mjs` to target `ollaya`, and verify all pass.
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/ollaya-systemone-provider.test.js unit/smart-router-noauth.test.js unit/ollama-local-embeddings.test.js && node.exe tests/unit/test-systemone-usage-logic.mjs`

## 2. Unified Deep-Module `noAuth` Provider Availability & Dashboard Toggle

- [x] 2.1 Create pure deep module `src/shared/utils/providerAvailability.js` (`normalizeDisabledProviders`, `isProviderDisabled`, `toggleDisabledProvider`, `filterEnabledNoAuthProviderIds`) honoring canonical `settings.disabledProviders` plus legacy `disabledModels["*"]` read-compat, add `disabledProviders: []` to `src/lib/db/repos/settingsRepo.js` defaults + validation/normalization in `src/app/api/settings/route.js`, expose additive `disabledProviders` in `src/app/api/providers/route.js`, and land unit tests in `tests/unit/provider-availability.test.js`.
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/provider-availability.test.js`
- [x] 2.2 Wire `noAuth` enable/disable `<Toggle>` controls and `Disabled` status badges across `src/app/(dashboard)/dashboard/providers/utils.js`, `src/app/(dashboard)/dashboard/providers/page.js`, `src/shared/components/NoAuthProxyCard.js`, `src/app/(dashboard)/dashboard/media-providers/[kind]/page.js`, and `src/app/(dashboard)/dashboard/media-providers/web/page.js`, and update `tests/unit/providers-status-filter.test.js` to cover both enabled and disabled `noAuth` providers.
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/providers-status-filter.test.js`
- [x] 2.3 Filter disabled `noAuth` providers consistently through `providerAvailability.js` in `src/shared/components/ModelSelectModal.js`, `src/shared/utils/selectableModels.js`, `src/app/api/v1/models/route.js`, and `src/app/api/models/route.js`, preserving `v1-models-perf-6201.test.js` legacy `"*"` wildcard behavior and adding `disabledProviders` coverage.
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/v1-models-perf-6201.test.js unit/v1-models-systemone.test.js unit/models-route-shadow-dedupe.test.js`
- [x] 2.4 Enforce `isProviderDisabled` on direct `noAuth` runtime dispatch in `src/sse/services/auth.js`, `src/sse/handlers/systemone.js`, `src/sse/services/systemoneRouter.js`, and media `noAuth` handlers (`tts.js`, `stt.js`, `search.js`, `fetch.js`, `imageGeneration.js`, `videoGeneration.js`), and add unit tests in `tests/unit/noauth-provider-dispatch.test.js` proving direct `opencode` / `ollaya` / media refusal AND proving `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`) succeeds when `opencode` is disabled.
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/noauth-provider-dispatch.test.js unit/smart-router-noauth.test.js unit/ollaya-systemone-provider.test.js`

## 3. Usage Graph Node Inclusion & Real-Time SSE Activity Animation

- [x] 3.1 Add optional `onAttemptStart` lifecycle callback to `open-sse/handlers/systemoneCore.js` (invoked before each attempt `fetch` and finished in `finally` with `failed = false` on success or caller abort and `failed = true` on upstream failure, preserving zero `src/` imports and zero provider literals), create `src/sse/services/systemoneActivity.js` (`createSystemoneAttemptTracker`), wire it into `src/sse/handlers/systemone.js` and `src/sse/services/systemoneRouter.js`, and wrap `handleEmbeddingsCore` with `trackPendingRequest` inside `src/sse/handlers/embeddings.js` (leaving `open-sse/handlers/embeddingsCore.js` untouched).
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/ollaya-systemone-provider.test.js unit/smart-router-noauth.test.js unit/embeddingsCore.test.js unit/ollama-local-embeddings.test.js`
- [x] 3.2 Update `src/shared/components/UsageStats.js` (expand graph inclusion to `{"llm", "embedding", "systemone"}` including enabled `noAuth` providers via `buildGraphProviders`, bump `MIN_ACTIVITY_FLASH_MS` to `500`, fix `visibleUntil` rapid-burst extension) and `src/app/(dashboard)/dashboard/usage/components/ProviderTopology.js` (compute `RouterNode` `activeCount` strictly from visible rendered providers), and land unit tests in `tests/unit/usage-topology-activity.test.js` covering graph inclusion, `500ms` flash + burst extension, visible `activeCount`, System One per-hop activity, and embeddings activity tracking.
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/usage-topology-activity.test.js`

## 4. End-to-End Integration, Invariant & Hygiene Verification

- [x] 4.1 Run the full affected unit test matrix, all three baseline verifiers, `git diff --check`, and verify zero unexpected `laya` provider references remain in `open-sse/` and `src/` (preserving `ollama-local.js` `laya*` models).
  - Proof: `npx.cmd vitest run --testTimeout=30000 unit/provider-availability.test.js unit/providers-status-filter.test.js unit/noauth-provider-dispatch.test.js unit/usage-topology-activity.test.js unit/ollaya-systemone-provider.test.js unit/smart-router-noauth.test.js unit/embeddingsCore.test.js unit/ollama-local-embeddings.test.js unit/v1-models-perf-6201.test.js unit/v1-models-systemone.test.js unit/models-route-shadow-dedupe.test.js unit/combo-smart-router.test.js unit/combo-x-model-id.test.js && node.exe tests/__baseline__/verify-alias.mjs && node.exe tests/__baseline__/verify-providers.mjs && node.exe tests/__baseline__/verify-oauth-urls.mjs && node.exe tests/unit/test-systemone-usage-logic.mjs && git diff --check`

## Workflow follow-up

- Run Stage 1C independent `@reviewer` audit (`findings-proposal-v1.md`) and obtain Commander authorization before Phase 2 implementation.
- After Phase 3 verification and Commander archive approval, run `openspec_sync_specs` (retiring `openspec/specs/laya-provider/spec.md` under `retire_capabilities: true`) and `openspec_change_archive`.
- In Phase 5 post-archive close-out, update `9ROUTER-INV-7` and Phase 4 test commands in `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md`, refresh `blueprint-9router-{srs,architecture,manual}` and `workspaces-docs:9router-systemone-hybrid-failover-architecture`, and confirm separately with Commander whether to retire the `AGENT-4070:8000` `docker-compose/laya` stack.
