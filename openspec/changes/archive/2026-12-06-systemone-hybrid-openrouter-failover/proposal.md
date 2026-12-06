# Proposal

## Why

Local Ollaya (`ollaya/pplx-decider:flash-fp16`, Perplexity `pplx-decider-flash-v1.2`, 4B ONNX FP16, `8,192`-token context limit) currently fails over directly to `opencode-zen/jev-1.13-free` (a different model family that also returns HTTP `429` under burst load) and returns terminal HTTP `422` errors on legitimate `>8,192`-token decision payloads. Live probes confirmed `openrouter/perplexity/pplx-decider-v1.3:free` (27B, `262K` context, `p50 = 509ms`, `$0` cost) is 100% wire-compatible with `/v1/systemone` and outperforms `flash-v1.3:free` on subtle routing cases, while fleet volume (`~4,900` calls/day vs OpenRouter's `20 RPM / 1,000 RPD` `:free` cap) requires keeping local Ollaya as Primary and introducing a 2-hop hybrid failover ladder (`Ollaya -> OpenRouter pplx-decider-v1.3:free -> OpenCode Zen jev-1.13-free`) with selective `>8K` HTTP `422` overflow routing.

## What Changes

- **2-Hop Hybrid Failover Ladder for Local Ollaya (`open-sse/config/systemoneConfig.js`, `open-sse/handlers/systemoneCore.js`)**:
  - Retain local `ollaya/*` as Primary (`SYSTEMONE_LOCAL_TIMEOUT_MS = 5000ms`, failing over on network errors, timeout, HTTP `500/502/503/504`, or selective HTTP `422` token/context-limit overflow).
  - Add Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` with a dedicated cloud hop timeout (`SYSTEMONE_CLOUD_HOP_TIMEOUT_MS = 2000ms` default, validated by `resolveSystemoneCloudHopTimeoutMs`), failing over to Hop 2 on HTTP `401/403/404/429/500/502/503/504`, timeout, network error, invalid JSON, or missing/rate-limited OpenRouter credentials.
  - Retain `opencode-zen/jev-1.13-free` (`credentials: { accessToken: "public" }`) as Hop 2 terminal safety net.
  - Keep direct `openrouter/*` requests unaffected (no top-level `SYSTEMONE_FAILOVER.openrouter` entry; standard `FETCH_CONNECT_TIMEOUT_MS` and multi-account credential fallback preserved).
  - Keep `laya` failover completely unchanged (`9ROUTER-INV-7`: 1-hop failover to `opencode-zen/jev-1.13-free` on connection error, timeout, or HTTP `502/503/504`).
- **Selective Context-Overflow HTTP `422` Detection (`open-sse/config/systemoneConfig.js`, `open-sse/handlers/systemoneCore.js`)**:
  - Add config-driven `isSystemoneContextOverflowError(status, message)` matching Ollaya's `>8,192`-token limit errors (e.g., `over the 8192-token limit`, context/token limit exceeded) while continuing to return generic/schema HTTP `422` client errors (e.g., `Input tag ... does not match`, `bad`) as-is without failing over.
- **Caller-Injected Credential Resolution Seam (`src/sse/services/systemoneCredentials.js`, `src/sse/handlers/systemone.js`, `src/sse/services/systemoneRouter.js`)**:
  - Inject an optional read-only `resolveCredentials(provider, model)` callback into `handleSystemoneCore` from both `handleSystemone` and `resolveSmartChoice` (using `getProviderCredentials` + `checkAndRefreshToken` without mutating account error state or importing `src/` into `open-sse/`).
- **Multi-Hop Serving Provenance & Telemetry Attribution (`open-sse/handlers/systemoneCore.js`, `src/sse/handlers/systemone.js`, `src/sse/services/systemoneRouter.js`)**:
  - Preserve exact 1-hop `servedBy` shape (`{ provider, model, failover, failoverFrom }`) for both `laya -> opencode-zen` and `ollaya -> openrouter` while adding `servedBy.failoverChain` (and persisting `meta.failoverChain` in `usageHistory` / `requestDetails`) only when a multi-hop cascade occurs (`ollaya -> openrouter [failed/skipped] -> opencode-zen`).
- **Provider Registry Updates (`open-sse/providers/registry/openrouter.js`, `open-sse/providers/registry/ollaya.js`)**:
  - Register `perplexity/pplx-decider-v1.3:free` and `perplexity/pplx-decider-flash-v1.3:free` (`kind: "systemone"`) in `openrouter.js`.
  - Update stale notice text in `ollaya.js` to document failover to `openrouter/perplexity/pplx-decider-v1.3:free`, then `opencode-zen/jev-1.13-free` (replacing the retired `laya/typed-decisions` reference).

## Capabilities

### New Capabilities
- None (all new behaviors extend existing canonical System One and Smart Router capabilities).

### Modified Capabilities
- `systemone-dispatch`: Add 2-hop hybrid failover ladder (`ollaya -> openrouter/perplexity/pplx-decider-v1.3:free [2000ms] -> opencode-zen/jev-1.13-free`), selective context-overflow HTTP `422` failover, caller-injected `resolveCredentials` seam, multi-hop `failoverChain` provenance, config-driven zero-hardcode separation, OpenRouter Perplexity decider registration, and accurate Ollaya registry notice while preserving `laya` (`9ROUTER-INV-7`) and direct cloud connect timeouts.
- `smart-router`: Inject `resolveCredentials` seam into `handleSystemoneCore` from `resolveSmartChoice`, support 2-hop hybrid failover within the `8,000ms` Smart Router budget, and attribute usage/detail telemetry to OpenRouter Hop 1 or OpenCode Zen Hop 2 (including `meta.failoverChain` on 2-hop cascades).
- `systemone-usage-logs`: Attribute `/v1/systemone` usage and request-detail persistence to the actual serving hop (`openrouter/perplexity/pplx-decider-v1.3:free` on Hop 1 or `opencode-zen/jev-1.13-free` on Hop 2) and persist optional `meta.failoverChain` on multi-hop failovers without breaking existing 1-hop metadata schemas.

## Impact

- **Primary Worktree**: `O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover` (branched from `1ef83f59`; primary `O:/workspaces/oss/9router` untouched per §9).
- **Affected Source Files**:
  - `open-sse/config/systemoneConfig.js`
  - `open-sse/handlers/systemoneCore.js`
  - `open-sse/providers/registry/openrouter.js`
  - `open-sse/providers/registry/ollaya.js`
  - `src/sse/services/systemoneCredentials.js` (new narrow helper)
  - `src/sse/handlers/systemone.js`
  - `src/sse/services/systemoneRouter.js`
- **Affected Tests**:
  - `tests/unit/ollaya-systemone-provider.test.js`
  - `tests/unit/smart-router-noauth.test.js`
  - Preserved unchanged (regression verified): `tests/unit/laya-systemone-provider.test.js`, `tests/unit/verify-laya-provider.mjs`, `tests/unit/test-systemone-usage-logic.mjs`, `tests/__baseline__/verify-providers.mjs`
- **Traceability**: Grounded in Stage 1A exploration `explorations/2026-12-06-systemone-hybrid-openrouter-failover-exploration.md` and read-only cross-checks of `hermes-agent` explorations (`2026-11-05`, `2026-11-11`) and `9router-upstream-sync` (`9ROUTER-INV-7`).
