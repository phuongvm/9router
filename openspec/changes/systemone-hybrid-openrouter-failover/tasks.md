# Tasks

## 1. Provider Registry & Config-Driven Failover Policy

- [x] 1.1 Register `perplexity/pplx-decider-v1.3:free` and `perplexity/pplx-decider-flash-v1.3:free` (`kind: "systemone"`) in `open-sse/providers/registry/openrouter.js`, update stale failover notice text in `open-sse/providers/registry/ollaya.js` to document `openrouter/perplexity/pplx-decider-v1.3:free` then `opencode-zen/jev-1.13-free`, and add registry unit assertions in `tests/unit/ollaya-systemone-provider.test.js`.
  - Proof: `cd O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover && node.exe tests/__baseline__/verify-providers.mjs && cd tests && npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/ollaya-systemone-provider.test.js`

- [x] 1.2 Extend `open-sse/config/systemoneConfig.js` with `resolveSystemoneCloudHopTimeoutMs` (`SYSTEMONE_CLOUD_HOP_TIMEOUT_MS`, default `2000`), `SYSTEMONE_OVERFLOW_422_PATTERN` + `isSystemoneContextOverflowError(status, message)`, and the ordered 2-hop `SYSTEMONE_FAILOVER.ollaya.hops` (`openrouter/perplexity/pplx-decider-v1.3:free` [`2000ms`, `requiresCredentials: true`, statuses `401/403/404/429/500/502/503/504`] -> `opencode-zen/jev-1.13-free` [`accessToken: "public"`]) plus `overflowStatuses: [422]`, while keeping `SYSTEMONE_FAILOVER.laya` unchanged (`9ROUTER-INV-7`) and adding config & predicate unit tests in `tests/unit/ollaya-systemone-provider.test.js`.
  - Proof: `cd O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover/tests && npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/ollaya-systemone-provider.test.js`

## 2. Multi-Hop Core Dispatcher & Selective 422 Overflow

- [x] 2.1 Refactor `open-sse/handlers/systemoneCore.js` to execute an iterative multi-hop failover loop driven by `SYSTEMONE_FAILOVER`, accept caller-injected `resolveCredentials(provider, model)` with caller `AbortSignal` checks before/after credential lookup and on every hop fetch, trigger failover on `isSystemoneContextOverflowError(422, message)` (while returning generic/schema `422` errors as-is), emit `Cloud <Label>` vs `Local <Label>` warnings, return backward-compatible 1-hop `servedBy` (preserving `9ROUTER-INV-7` `.toEqual`) plus `servedBy.failoverChain` on multi-hop cascades and top-level `servedConnectionId`, and keep zero provider/model literals or `src/` imports in `systemoneCore.js`.
  - Proof: `cd O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover/tests && npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/ollaya-systemone-provider.test.js unit/laya-systemone-provider.test.js`

- [x] 2.2 Expand `tests/unit/ollaya-systemone-provider.test.js` to cover: Ollaya timeout/5xx/ECONNREFUSED -> OpenRouter Hop 1 success; Ollaya `422` `over the 8192-token limit` overflow -> OpenRouter Hop 1 success; Ollaya `422` schema error (`Input tag ... does not match` / `bad`) non-failover; OpenRouter Hop 1 `401/403/404/429/500/502/503/504` + `2000ms` timeout + network error + invalid JSON + missing/rate-limited credentials -> OpenCode Zen Hop 2 cascade with `failoverChain`; OpenRouter Hop 1 `400/422` non-failover; direct `openrouter/*` 60s connect timeout; caller `AbortSignal` suppression during local fetch, `resolveCredentials`, Hop 1, and Hop 2; and extended zero-hardcode static check forbidding `"openrouter"` and `"perplexity/pplx-decider-v1.3:free"` in `systemoneCore.js`.
  - Proof: `cd O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover/tests && npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/ollaya-systemone-provider.test.js`

## 3. Caller Credential Seam & Telemetry Attribution

- [x] 3.1 Create `src/sse/services/systemoneCredentials.js` exporting read-only `resolveSystemoneHopCredentials(provider, model)` (wrapping `getProviderCredentials(provider, new Set(), model)` + `checkAndRefreshToken`, fail-open to `null` on errors, never invoking `markAccountUnavailable`), and wire `resolveCredentials: resolveSystemoneHopCredentials` plus `meta.failoverChain` / `servedConnectionId` telemetry persistence into `src/sse/handlers/systemone.js` and `src/sse/services/systemoneRouter.js`.
  - Proof: `cd O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover/tests && npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/smart-router-noauth.test.js`

- [x] 3.2 Update and extend `tests/unit/smart-router-noauth.test.js` to verify both `resolveSmartChoice` and `handleSystemone`: Hop 1 OpenRouter credential injection and telemetry attribution (`provider: "openrouter"`, `model: "perplexity/pplx-decider-v1.3:free"`, `failover: true`), Hop 1 missing/rate-limited/429 cascade to OpenCode Zen Hop 2 with `meta.failoverChain` and zero `markAccountUnavailable` calls, Ollaya `>8K` `422` overflow routing through `handleSystemone`, and SQLite round-trip persistence of `meta.failoverChain` in `usageHistory` and `requestDetails`.
  - Proof: `cd O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover/tests && npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/smart-router-noauth.test.js`

## 4. Integration, Invariant & Hygiene Verification

- [x] 4.1 Run all System One unit test suites, `9ROUTER-INV-7` plain-Node verification scripts (`verify-laya-provider.mjs`, `test-systemone-usage-logic.mjs`), and `tests/__baseline__/verify-providers.mjs` in the isolated worktree and confirm 100% pass with zero regressions.
  - Proof: `cd O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover && node.exe tests/unit/verify-laya-provider.mjs && node.exe tests/unit/test-systemone-usage-logic.mjs && node.exe tests/__baseline__/verify-providers.mjs && cd tests && npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/ollaya-systemone-provider.test.js unit/laya-systemone-provider.test.js unit/smart-router-noauth.test.js unit/combo-smart-router.test.js unit/cloudflare-systemone.test.js unit/nace-systemone-provider.test.js unit/ollama-systemone.test.js unit/opencode-go-systemone.test.js`

- [x] 4.2 Verify worktree diff hygiene (`git diff --check`) and confirm primary checkout `O:/workspaces/oss/9router` remains untouched per §9 Zero-Checkout Invariant.
  - Proof: `git --no-pager -C O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover diff --check 1ef83f59 && git -C O:/workspaces/oss/9router status --porcelain`

## Workflow follow-up

- Obtain independent Stage 1C `@reviewer` sign-off (`reviews/findings-proposal-v1.md` with `Verdict: APPROVED`) and Commander approval before Phase 2 `@coder` implementation.
- After Phase 3 verification (`findings-verify-v1.md` with `Verdict: APPROVED`) and explicit Commander archive approval, synchronize delta specs (`openspec_sync_specs`), archive via `openspec_change_archive`, and propose post-archive `docs/ARCHITECTURE.md` update.
