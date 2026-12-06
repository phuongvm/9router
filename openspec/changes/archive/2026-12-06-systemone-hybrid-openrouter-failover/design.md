# Design

## Context

See `proposal.md` (`## Why`) and Stage 1A exploration (`explorations/2026-12-06-systemone-hybrid-openrouter-failover-exploration.md`) for full empirical metrics and rationale.

Current production topology (`HEAD = 1ef83f59`):
- `open-sse/config/systemoneConfig.js` defines `SYSTEMONE_FAILOVER` with a single-hop `next` object (`ollaya -> opencode-zen/jev-1.13-free` and `laya -> opencode-zen/jev-1.13-free`) and `SYSTEMONE_LOCAL_TIMEOUT_MS = 5000`.
- `open-sse/handlers/systemoneCore.js` executes `handleSystemoneCore` with a 1-hop `failover()` recursion, returning all `4xx` responses directly without inspecting `422` overflow payloads. Per `open-sse/AGENTS.md`, `open-sse/handlers/systemoneCore.js` MUST remain free of provider/model string literals and MUST NOT import modules from `src/`.
- Both production callers — `src/sse/handlers/systemone.js` (`handleSystemone`, HTTP `POST /v1/systemone`) and `src/sse/services/systemoneRouter.js` (`resolveSmartChoice`, in-process Smart Combo router with `DEFAULT_SYSTEMONE_TIMEOUT_MS = 8000`) — already import `getProviderCredentials` (`src/sse/services/auth.js`) and `checkAndRefreshToken` (`src/sse/services/tokenRefresh.js`).
- `9ROUTER-INV-7` pins `laya` 1-hop failover to `opencode-zen/jev-1.13-free`, verified by `tests/unit/laya-systemone-provider.test.js` (strict `.toEqual` on `servedBy`), `tests/unit/verify-laya-provider.mjs` (plain `node`), and `tests/unit/test-systemone-usage-logic.mjs` (plain `node`).

## Goals / Non-Goals

**Goals:**
- Introduce an ordered 2-hop failover ladder strictly owned by `SYSTEMONE_FAILOVER.ollaya`: Primary `ollaya/*` (`5000ms`) -> Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` (`2000ms` default via `SYSTEMONE_CLOUD_HOP_TIMEOUT_MS`) -> Hop 2 `opencode-zen/jev-1.13-free` (`accessToken: "public"`, terminal safety net).
- Route local Ollaya HTTP `422` token/context-limit overflow responses (`>8,192` tokens) to Hop 1 (`262K` ctx) while preserving immediate error return for generic/schema HTTP `422` payloads.
- Inject a clean read-only `resolveCredentials(provider, model)` seam from `src/sse/` callers into `open-sse/handlers/systemoneCore.js` without crossing the `open-sse/` -> `src/` architectural boundary or mutating OpenRouter connection health (`markAccountUnavailable`).
- Register `perplexity/pplx-decider-v1.3:free` and `perplexity/pplx-decider-flash-v1.3:free` (`kind: "systemone"`) in `open-sse/providers/registry/openrouter.js` and fix the stale notice text in `open-sse/providers/registry/ollaya.js`.
- Preserve 100% backward compatibility with `9ROUTER-INV-7` (`laya`), direct `openrouter/*` requests, `open-sse/AGENTS.md` zero-hardcode rules, and `tests/__baseline__/verify-providers.mjs`.

**Non-Goals:**
- Changing `DEFAULT_SYSTEMONE_ROUTER_MODEL` (stays `ollaya/pplx-decider:flash-fp16`).
- Changing `SYSTEMONE_LOCAL_TIMEOUT_MS` default (`5000ms`) or `DEFAULT_SYSTEMONE_TIMEOUT_MS` (`8000ms`).
- Adding failover to direct `openrouter/*` or `opencode-zen/*` requests.
- Switching OpenRouter to `/api/alpha/decisions` (live probes confirmed `/api/v1/systemone` is 100% wire-compatible with `perplexity/pplx-decider-v1.3:free`).
- Modifying live primary checkout `O:/workspaces/oss/9router` or deploying NUC containers during Stage 1/2.

## Decisions

### Decision 1: Per-Origin Ordered `hops` Array on `SYSTEMONE_FAILOVER.ollaya` (No Top-Level `SYSTEMONE_FAILOVER.openrouter`)
- **Choice**: Keep `SYSTEMONE_FAILOVER.laya` unchanged (`next: { provider: "opencode-zen", model: "jev-1.13-free", credentials: { accessToken: "public" } }`), and declare an ordered `hops` array on `SYSTEMONE_FAILOVER.ollaya`:
  ```js
  export const SYSTEMONE_CLOUD_HOP_TIMEOUT_MS = resolveSystemoneCloudHopTimeoutMs(); // default 2000

  export const SYSTEMONE_FAILOVER = {
    ollaya: {
      label: "Ollaya",
      timeoutMs: SYSTEMONE_LOCAL_TIMEOUT_MS,
      statuses: [500, 502, 503, 504],
      overflowStatuses: [422],
      hops: [
        {
          label: "OpenRouter",
          provider: "openrouter",
          model: "perplexity/pplx-decider-v1.3:free",
          requiresCredentials: true,
          timeoutMs: SYSTEMONE_CLOUD_HOP_TIMEOUT_MS,
          statuses: [401, 403, 404, 429, 500, 502, 503, 504],
        },
        {
          label: "OpenCode Zen",
          provider: "opencode-zen",
          model: "jev-1.13-free",
          credentials: { accessToken: "public" },
        },
      ],
    },
    laya: {
      label: "Laya",
      timeoutMs: SYSTEMONE_LOCAL_TIMEOUT_MS,
      statuses: [502, 503, 504],
      next: { provider: "opencode-zen", model: "jev-1.13-free", credentials: { accessToken: "public" } },
    },
  };
  ```
- **Alternative Rejected**: Adding a top-level `SYSTEMONE_FAILOVER.openrouter` linked-list entry. That would erroneously cap direct `POST /v1/systemone` requests targeting `openrouter/*` at `2000ms` (violating `systemone-dispatch` cloud timeout spec) and bypass `handleSystemone`'s multi-account credential rotation loop (`while (true)` + `markAccountUnavailable`).
- **Config Helper**: Export `resolveSystemoneCloudHopTimeoutMs(raw = process.env.SYSTEMONE_CLOUD_HOP_TIMEOUT_MS, def = 2000)` reusing the same strict positive-integer validation rules as `resolveSystemoneLocalTimeoutMs`.

### Decision 2: Config-Driven Selective HTTP `422` Context-Overflow Predicate
- **Choice**: Export `SYSTEMONE_OVERFLOW_422_PATTERN` and `isSystemoneContextOverflowError(status, message)` from `open-sse/config/systemoneConfig.js`:
  ```js
  export const SYSTEMONE_OVERFLOW_422_PATTERN =
    /\b(?:over\s+the\s+\d+[- ]token\s+limit|exceeds?\s+(?:the\s+)?(?:max(?:imum)?\s+)?(?:context|token)\s*(?:length|window|limit)?|context(?:_|\s+)(?:length|window)\s+(?:exceeded|limit)|token\s+limit|too\s+many\s+tokens)\b/i;

  export function isSystemoneContextOverflowError(status, message) {
    if (status !== 422) return false;
    return typeof message === "string" && SYSTEMONE_OVERFLOW_422_PATTERN.test(message);
  }
  ```
- **Rationale**: Live Ollaya returns HTTP `422` for both `>8,192`-token overflows (`question "q" needs 10081 tokens with the state, over the 8192-token limit`) and malformed schema requests (`Input tag ... does not match`, `bad`). In `handleSystemoneCore`, when `!providerResponse.ok` and `providerResponse.status` is not in `attemptCfg.statuses`, `parseUpstreamError(providerResponse)` reads the body once; only if `nextAttempt` exists AND `attemptCfg.overflowStatuses.includes(statusCode)` AND `isSystemoneContextOverflowError(statusCode, message)` does dispatch fail over with reason `` `returned status ${statusCode} (context overflow: ${message})` ``. Otherwise, the `422` error is returned directly as before.
- **Alternative Rejected**: Failing over unconditionally on HTTP `422`. Rejected because malformed caller schemas would waste cloud quota and fail existing non-failover `422` unit tests.

### Decision 3: Iterative Multi-Hop Dispatch Loop Inside `handleSystemoneCore`
- **Choice**: Replace recursive `failover()` in `open-sse/handlers/systemoneCore.js` with a single iterative loop over `[primaryAttempt, ...configuredHops]` where `configuredHops = Array.isArray(failoverCfg?.hops) ? failoverCfg.hops : (failoverCfg?.next ? [failoverCfg.next] : [])`.
- **Execution Semantics**:
  1. Pre-loop trust-boundary checks remain identical (`targetUrl` existence, `{accountId}`/`{model}` interpolation, `validateSystemonePayload`, pre-fetch `signal?.aborted`).
  2. Each attempt creates an isolated `createAttemptSignal(signal, attemptCfg.timeoutMs)` (`cleanup()` in `finally`).
  3. On hop `i > 0` with `attemptCfg.requiresCredentials === true`:
     - Check `signal?.aborted` before and immediately after `await resolveCredentials(attemptCfg.provider, attemptCfg.model)`.
     - If `resolveCredentials` is not a function, throws, returns `null`, returns `{ allRateLimited: true }`, or lacks both `apiKey` and `accessToken`, record `{ provider, model, reason }` in `failedAttempts` (`"all credentials rate limited"` vs `"no credentials available"`), log `` `${attemptCfg.scope} ${attemptCfg.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}` ``, and `continue` to Hop 2.
  4. Retryable hop failures (`fetch` throw/timeout when `!signal?.aborted`, status in `attemptCfg.statuses`, overflow `422` matching `isSystemoneContextOverflowError`, or invalid JSON on a non-terminal hop) record `{ provider, model, reason }` into `failedAttempts`, log the accurately scoped warning (`Local <Label>` for `i === 0`, `Cloud <Label>` for `i > 0`), and `continue` to `nextAttempt`.
  5. Terminal hop failures (no `nextAttempt`) or non-retryable `4xx` responses return `createErrorResult(...)` immediately.
  6. Caller `AbortSignal` at any stage immediately aborts the in-flight fetch, suppresses remaining hops and `"Failing over to"` warnings, and returns `{ ...createErrorResult(408, ...), aborted: true }`.
- **Deep-Module Payoff (`codebase-design`)**: `handleSystemoneCore` remains a single deep module with one narrow interface; zero provider/model literals appear in `systemoneCore.js` (`open-sse/AGENTS.md` compliant).

### Decision 4: Shared Read-Only `resolveSystemoneHopCredentials` Adapter Seam
- **Choice**: Create `src/sse/services/systemoneCredentials.js` exporting `resolveSystemoneHopCredentials(provider, model)`:
  ```js
  import { getProviderCredentials } from "./auth.js";
  import { checkAndRefreshToken } from "./tokenRefresh.js";

  export async function resolveSystemoneHopCredentials(provider, model) {
    try {
      const credentials = await getProviderCredentials(provider, new Set(), model);
      if (!credentials || credentials.allRateLimited) return credentials || null;
      return await checkAndRefreshToken(provider, credentials);
    } catch {
      return null;
    }
  }
  ```
- Inject `resolveCredentials: resolveSystemoneHopCredentials` into `handleSystemoneCore` from both:
  1. `src/sse/handlers/systemone.js` (noAuth local path `handleSystemone`)
  2. `src/sse/services/systemoneRouter.js` (`resolveSmartChoice`)
- **Rationale**:
  - **Real Seam (3 adapters)**: `handleSystemone`, `resolveSmartChoice`, and unit test fakes.
  - **Read-Only Health Protection**: Does NOT call `markAccountUnavailable` when Hop 1 `:free` hits `429` or `5xx`, preventing false `"unavailable"` status flips on healthy OpenRouter connections serving paid chat/embeddings (`src/sse/services/auth.js:305-312`), while still respecting any existing `modelLock_*` / `allRateLimited` state enforced by `getProviderCredentials`.
  - **Test Isolation**: Catching DB/lookup errors and returning `null` ensures isolated unit tests without an initialized SQLite DB gracefully skip Hop 1 to Hop 2.

### Decision 5: Backward-Compatible `servedBy` Provenance & Telemetry Attribution
- **Choice**:
  - Direct success (`failedAttempts.length === 0`): `{ provider, model, failover: false }`.
  - 1-hop failover (`failedAttempts.length === 1`, e.g., `laya -> opencode-zen` or `ollaya -> openrouter`): `{ provider, model, failover: true, failoverFrom: failedAttempts[0] }` — zero extra keys, preserving strict `.toEqual` assertions in `tests/unit/laya-systemone-provider.test.js` (`9ROUTER-INV-7`).
  - Multi-hop failover (`failedAttempts.length > 1`, e.g., `ollaya -> openrouter [failed/skipped] -> opencode-zen`): `{ provider, model, failover: true, failoverFrom: failedAttempts[0], failoverChain: failedAttempts }`.
  - Carry optional `servedConnectionId` on the top-level core return object (outside `servedBy`) when a credentialed failover hop succeeded, so `persistSystemoneTelemetry` (`src/sse/handlers/systemone.js`) and `resolveSmartChoice` (`src/sse/services/systemoneRouter.js`) record accurate `connectionId` for OpenRouter Hop 1 (`undefined` for public `opencode-zen`) and include `meta.failoverChain` whenever `servedBy.failoverChain` is present.

## Architecture Updates

The following architecture delta applies to `docs/ARCHITECTURE.md` (System One & Smart Router subsystem) upon post-archive synchronization:

```mermaid
sequenceDiagram
    participant Caller as Client / Smart Combo
    participant App as src/sse (systemone.js / systemoneRouter.js)
    participant Core as open-sse/handlers/systemoneCore.js
    participant Cfg as open-sse/config/systemoneConfig.js
    participant Ollaya as Local Ollaya (:11435, 5000ms)
    participant OR as OpenRouter Hop 1 (pplx-decider-v1.3:free, 2000ms)
    participant Zen as OpenCode Zen Hop 2 (jev-1.13-free, public)

    Caller->>App: System One request (ollaya/pplx-decider:flash-fp16)
    App->>Core: handleSystemoneCore({ body, modelInfo, resolveCredentials, signal })
    Core->>Cfg: Read SYSTEMONE_FAILOVER.ollaya (hops, timeouts, statuses, overflow)
    Core->>Ollaya: POST /v1/systemone (timeout 5000ms)
    alt 200 OK
        Ollaya-->>Core: JSON decision
        Core-->>App: servedBy: ollaya (failover: false)
    else Timeout / NetErr / 500,502,503,504 / 422 token-overflow
        Core->>App: resolveCredentials("openrouter", "perplexity/pplx-decider-v1.3:free")
        alt Valid OpenRouter API Key
            Core->>OR: POST /api/v1/systemone (timeout 2000ms, Bearer apiKey)
            alt 200 OK
                OR-->>Core: JSON decision (262K ctx)
                Core-->>App: servedBy: openrouter (failover: true, failoverFrom: ollaya)
            else Timeout / NetErr / 401,403,404,429,5xx / Invalid JSON
                Core->>Zen: POST /zen/v1/systemone (Bearer public)
                Zen-->>Core: JSON decision
                Core-->>App: servedBy: opencode-zen (failover: true, failoverChain: [ollaya, openrouter])
            end
        else Missing / Rate-limited OpenRouter Key
            Core->>Zen: POST /zen/v1/systemone (Bearer public)
            Zen-->>Core: JSON decision
            Core-->>App: servedBy: opencode-zen (failover: true, failoverChain: [ollaya, openrouter])
        end
    end
```

- **Module Boundary**: `open-sse/` remains strictly decoupled from `src/` via the `resolveCredentials(provider, model)` dependency-injection seam.
- **Registry Additions**: `open-sse/providers/registry/openrouter.js` registers `perplexity/pplx-decider-v1.3:free` and `perplexity/pplx-decider-flash-v1.3:free` (`kind: "systemone"`); `open-sse/providers/registry/ollaya.js` updates `display.notice.text` to match the 2-hop ladder.

## Negative Impact Analysis & Risks / Trade-offs

| Risk / Negative Impact Vector | Blast Radius | Mitigation |
| :--- | :--- | :--- |
| **`9ROUTER-INV-7` (`laya`) regression** | `laya` failover, `laya-systemone-provider.test.js` strict `.toEqual`, `verify-laya-provider.mjs` | Leave `SYSTEMONE_FAILOVER.laya` untouched; emit `failoverChain` ONLY when `failedAttempts.length > 1`; keep `servedConnectionId` outside `servedBy`; gate on all 3 `9ROUTER-INV-7` proof commands. |
| **Direct `openrouter/*` hijacking** | Direct `POST /v1/systemone` calls to `openrouter/typesafe/jev-1.13` or `openrouter/perplexity/*` | Do NOT add a top-level `SYSTEMONE_FAILOVER.openrouter` entry; hops live exclusively under `SYSTEMONE_FAILOVER.ollaya.hops`. Direct `openrouter/*` retains 60s connect timeout and `handleSystemone`'s multi-account retry loop. |
| **OpenRouter account status corruption on `:free` 429** | Paid OpenRouter chat & embeddings (`9ROUTER-INV-8`) | Keep `resolveSystemoneHopCredentials` strictly read-only; never call `markAccountUnavailable` on Hop 1 failover errors. |
| **False-positive `422` failover on bad schemas** | Malformed client payloads masking validation bugs and burning OpenRouter quota | Restrict `422` failover strictly via `isSystemoneContextOverflowError` matching token/context-limit overflow phrasing; unit-test both real Ollaya `>8192` message and schema-error `422` (`Input tag ... does not match`, `bad`). |
| **Smart Router `8,000ms` ceiling overshoot** | Slow combo turn fallback if Ollaya (5s) + OpenRouter (2s) + Zen (>1s) exceed 8s | Bound Hop 1 strictly at `SYSTEMONE_CLOUD_HOP_TIMEOUT_MS = 2000ms` (live `p50 = 509ms`), leaving `1,000ms–7,800ms` for Hop 2, and propagate `AbortSignal` across `resolveCredentials` and every hop fetch. |
| **Provider baseline drift (`verify-providers.mjs`)** | Upstream sync CASE D failure | Only edit `models` in `openrouter.js` and `display.notice.text` in `ollaya.js` (neither enters `PROVIDERS` transport snapshot); verify with `node.exe tests/__baseline__/verify-providers.mjs`. |

## Migration Plan

1. Implement all changes in isolated worktree `O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover` (keeping primary `O:/workspaces/oss/9router` untouched per §9).
2. Run unit tests, `9ROUTER-INV-7` plain-Node scripts, and `verify-providers.mjs` inside the worktree.
3. Rollback strategy: single-branch revert in worktree before merge/cutover; runtime env rollback available via `SYSTEMONE_CLOUD_HOP_TIMEOUT_MS` tuning or removing OpenRouter credentials (automatically degrades Hop 1 -> Hop 2 `opencode-zen/jev-1.13-free`).
