# Exploration: System One Hybrid Failover (Ollaya Primary -> OpenRouter pplx-decider-v1.3:free -> OpenCode Zen jev-1.13-free) & >8K Context-Overflow Routing

- **Status**: COMPLETED — STAGE 1A EXPLORATION (Commander Decision Locked: Option 1 — Hybrid + >8K Overflow)
- **Date**: 2026-12-06
- **Primary Project**: `9router` (isolated §9 worktree: `O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover`, base commit `1ef83f595b909846e59ca6c6b72903e097e0cd8b`)
- **Primary `OPENSPEC_ROOT`**: `O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover/openspec`
- **Change Slug**: `systemone-hybrid-openrouter-failover`
- **Secondary Spec & Exploration Cross-Checks (Read-Only)**:
  1. `O:/workspaces/ai_agents/hermes-agent/openspec/workspace/explorations/2026-11-05-systemone-ollaya-timeout-and-zombie-failover-exploration.md`
  2. `O:/workspaces/ai_agents/hermes-agent/openspec/workspace/explorations/2026-11-11-ollaya-busy-spin-and-9router-telemetry-exploration.md`
  3. `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` (`9ROUTER-INV-7`)
  4. `C:/Users/phuong/.gemini/antigravity/brain/c64fe038-2707-4317-a5a0-8df43ff38efa/scratch/recon-report.md`

---

## 1. Problem Statement & Empirical Evidence

9Router currently dispatches System One decision requests (both direct `POST /v1/systemone` and Smart Combo `resolveSmartChoice`) to local Ollaya (`ollaya/pplx-decider:flash-fp16` on `http://192.168.100.130:11435/v1/systemone`) with a single-hop failover directly to `opencode-zen/jev-1.13-free` on network errors, 5,000ms timeouts, or HTTP `500/502/503/504`.

Live probes, historical telemetry, and source inspection reveal **four structural gaps**:

1. **Silent Model-Family Downgrade & 429 Under Load on Zen Failover**:
   - Local Ollaya runs `pplx-decider-flash-v1.2@6d771ad7` (Perplexity Qwen3.5-4B, ONNX FP16, `context_length: 8192`).
   - Failing straight to `opencode-zen/jev-1.13-free` swaps model families silently and has returned HTTP `429` under burst load (observed in `2026-11-11` telemetry when queued Ollaya calls exceeded `5000ms`).
2. **Hard 8,192-Token Context-Length Ceiling Returns Terminal HTTP 422**:
   - When Nerve or direct System One callers send prompts exceeding `8,192` tokens (e.g., `8,890` tokens observed on `2026-11-05` and `10,081` tokens in live verification), Ollaya returns HTTP `422` with body:
     ```json
     {"error":"question \"q\" needs 10081 tokens with the state, over the 8192-token limit","code":"INVALID_REQUEST"}
     ```
   - `handleSystemoneCore` currently treats all `4xx` responses as non-failover client errors, even though a `262K`-context cloud Perplexity decider can serve these overflow requests cleanly.
   - **Critical Distinction**: Bad schema payloads ALSO return HTTP `422` from Ollaya (e.g. `"Input tag ... does not match"`, `"bad"`). Failover on `422` MUST match token/context-limit overflow text specifically and MUST NOT mask malformed schema payloads.
3. **OpenRouter `perplexity/pplx-decider-v1.3:free` Proven Wire-Compatible & Higher Accuracy**:
   - Live probes via NUC 9Router (`POST https://openrouter.ai/api/v1/systemone`) proved:
     - `openrouter/perplexity/pplx-decider-v1.3:free` (27B, 262K context) returns 100% wire-compatible System One JSON (`p50 = 509ms`, `$0` cost, cleared `0.80` confidence threshold on `4/4` routing cases including subtle prompts).
     - `openrouter/perplexity/pplx-decider-flash-v1.3:free` (`p50 = 461ms`) failed the `0.80` threshold on `2/4` subtle routing cases.
     - Paid non-`:free` slugs currently return HTTP `404` on OpenRouter.
   - However, fleet volume is `~68,930` System One calls per 14 days (`~4,900/day`, `docs/9router_combos_evaluation_report.md:184`), exceeding OpenRouter `:free` caps (`20 RPM / 1,000 RPD`). Therefore, **local Ollaya MUST remain Primary**, with OpenRouter `perplexity/pplx-decider-v1.3:free` as **Hop 1** and `opencode-zen/jev-1.13-free` as **Hop 2 terminal safety net**.
4. **Registry & Seam Gaps in `9router`**:
   - `open-sse/providers/registry/openrouter.js` registers only `typesafe/jev-1.13` (`kind: "systemone"`); neither `perplexity/pplx-decider-v1.3:free` nor `perplexity/pplx-decider-flash-v1.3:free` is listed.
   - `open-sse/providers/registry/ollaya.js:14` carries stale notice text referencing retired `laya/typed-decisions` instead of the active failover chain.
   - `open-sse/handlers/systemoneCore.js` cannot import `src/sse/services/auth.js` (`open-sse/` is provider-agnostic and decoupled from `src/`), so it currently cannot resolve stored OpenRouter API keys during a failover hop unless callers inject a `resolveCredentials(provider, model)` seam.

---

## 2. Option Tradeoff Matrix & Locked Decision

| Option | Primary | Hop 1 | Hop 2 | Pros | Cons | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Option 1 (Locked)** | `ollaya/*` (`5000ms`, `500/502/503/504`, `422` overflow) | `openrouter/perplexity/pplx-decider-v1.3:free` (`2000ms`, `401/403/404/429/500/502/503/504`, timeout/net/missing-creds) | `opencode-zen/jev-1.13-free` (`public`, terminal) | Preserves ~4,900/day local throughput within OpenRouter 1,000 RPD cap; solves >8K overflow with 262K ctx; stays in Perplexity family on Hop 1; retains Zen safety net | Requires caller-injected `resolveCredentials` seam + multi-hop loop in `systemoneCore` | **ADOPTED (Commander Decision)** |
| **Option 2** | `openrouter/perplexity/pplx-decider-v1.3:free` | `ollaya/*` | `opencode-zen/jev-1.13-free` | Highest accuracy on all calls | Exhausts 1,000 RPD `:free` quota in ~5 hours at 4,900/day traffic; adds WAN latency to every local turn | **REJECTED** |
| **Option 3** | `ollaya/*` | `opencode-zen/jev-1.13-free` (status quo) | None | Zero code change | Drops >8K payloads with 422; silently leaves Perplexity family on timeout/5xx; Zen 429s under burst | **REJECTED** |

---

## 3. Codebase Reconnaissance & Deep-Module Seam Analysis

### 3.1 Verified AST & Call-Graph Topology (`HEAD = 1ef83f59`, `tests/` Excluded)

```text
open-sse/config/systemoneConfig.js
  (DEFAULT_SYSTEMONE_ROUTER_MODEL, SYSTEMONE_LOCAL_TIMEOUT_MS,
   SYSTEMONE_CLOUD_HOP_TIMEOUT_MS, SYSTEMONE_FAILOVER,
   SYSTEMONE_OPENCODE_PROVIDERS, isSystemoneContextOverflowError)
        │
        ▼
open-sse/handlers/systemoneCore.js
  (handleSystemoneCore — zero provider/model literals; iterative hop loop;
   per-hop timeout + caller AbortSignal; overflow-422 detector; servedBy + failoverChain)
        ▲                                      ▲
        │ injects resolveCredentials           │ injects resolveCredentials
        │                                      │
src/sse/handlers/systemone.js          src/sse/services/systemoneRouter.js
  (handleSystemone: /v1/systemone)       (resolveSmartChoice: /internal/smart-router)
        │                                      │
        └──────────► src/sse/services/auth.js (getProviderCredentials)
                     src/sse/services/tokenRefresh.js (checkAndRefreshToken)
```

### 3.2 Critical Architectural Findings (Red-Team Audit)

1. **Do NOT Add Top-Level `SYSTEMONE_FAILOVER.openrouter`**:
   - Direct `openrouter/*` requests (e.g., `POST /v1/systemone` with `model: "openrouter/typesafe/jev-1.13"`) rely on `FETCH_CONNECT_TIMEOUT_MS` (`60,000ms`) per canonical `systemone-dispatch` spec AND rely on `src/sse/handlers/systemone.js`'s multi-account credential fallback `while (true)` loop (`markAccountUnavailable` + account rotation).
   - Adding a top-level `SYSTEMONE_FAILOVER.openrouter` key would hijack direct `openrouter/*` requests with a 2,000ms cap and bypass account rotation.
   - **Solution**: Attach the ordered `hops: [openrouterHop, opencodeZenHop]` array directly under `SYSTEMONE_FAILOVER.ollaya`. Top-level `SYSTEMONE_FAILOVER.openrouter` does not exist; direct `openrouter/*` calls retain 60,000ms connect timeout and multi-account rotation.
2. **Do NOT Call `markAccountUnavailable` on Hop 1 OpenRouter Failures**:
   - Inspecting `src/sse/services/auth.js:305-312` confirmed `markAccountUnavailable` writes `testStatus: "unavailable"` and `lastError` onto the OpenRouter connection row.
   - Calling it during a `:free` failover `429` would mark a healthy OpenRouter account (used for paid embeddings/chat) as unavailable in the dashboard.
   - **Solution**: Keep `resolveCredentials(provider, model)` read-only (reads `getProviderCredentials` + `checkAndRefreshToken`, respecting existing `modelLock_*` / `allRateLimited` flags without mutating connection error state).
3. **Preserve Strict `.toEqual` Provenance Compatibility for `9ROUTER-INV-7` (`laya`)**:
   - `tests/unit/laya-systemone-provider.test.js:61-70` asserts `expect(res.servedBy).toEqual({ provider: "opencode-zen", model: "jev-1.13-free", failover: true, failoverFrom: { provider: "laya", model: "laya-auto", reason: ... } })`.
   - `tests/unit/verify-laya-provider.mjs:44-45` asserts `SYSTEMONE_FAILOVER.laya.timeoutMs === 5000` and `SYSTEMONE_FAILOVER.ollaya.timeoutMs === 5000`.
   - **Solution**: Keep `SYSTEMONE_FAILOVER.laya` completely untouched (`next: { provider: "opencode-zen", model: "jev-1.13-free", credentials: { accessToken: "public" } }`), emit `servedBy.failoverChain` ONLY when `failedAttempts.length > 1` (multi-hop cascade), and carry `servedConnectionId` outside `servedBy` so 1-hop `servedBy` object keys stay byte-compatible.
4. **`verify-providers.mjs` Baseline Safety**:
   - `open-sse/providers/index.js:35-38` builds `PROVIDERS` solely from `entry.transport`, `entry.oauth`, and `entry.transports`. Adding `kind: "systemone"` models to `openrouter.js` and updating `display.notice.text` in `ollaya.js` does not mutate `PROVIDERS`, preserving `tests/__baseline__/verify-providers.mjs`.
5. **Smart Router 8,000ms Budget Alignment**:
   - `DEFAULT_SYSTEMONE_TIMEOUT_MS` = `8,000ms`.
   - Primary Ollaya (`5,000ms`) + Hop 1 OpenRouter (`2,000ms`, live `p50 = 509ms`) leaves `1,000ms–7,800ms` for Hop 2 (`opencode-zen/jev-1.13-free`) depending on whether Primary failed via timeout (`5,000ms`), connection refusal (`<50ms`), or `422 >8K` overflow (`~191ms`).

### 3.3 Deep-Module & Seam Evaluation (`codebase-design`)

| Module | Interface | Depth | Seam & Adapters | Leverage / Locality Verdict |
| :--- | :--- | :--- | :--- | :--- |
| `open-sse/config/systemoneConfig.js` | `SYSTEMONE_FAILOVER`, `SYSTEMONE_LOCAL_TIMEOUT_MS`, `SYSTEMONE_CLOUD_HOP_TIMEOUT_MS`, `resolveSystemoneLocalTimeoutMs`, `resolveSystemoneCloudHopTimeoutMs`, `isSystemoneContextOverflowError` | Deep config policy module | Pure config/predicate seam consumed by `systemoneCore` and unit tests | **Locality**: All failover hops, timeouts, status allowlists, and 422 overflow regex live in one file (`open-sse/AGENTS.md` zero-hardcode rule). |
| `open-sse/handlers/systemoneCore.js` | `handleSystemoneCore({ body, modelInfo, credentials, resolveCredentials, log, onRequestSuccess, signal })` | Deep execution module | External dependency seam `resolveCredentials(provider, model)` with **3 real adapters** (`systemone.js`, `systemoneRouter.js`, unit test fakes) | **Leverage**: Both HTTP `/v1/systemone` and in-process Smart Router inherit 2-hop failover, 422 overflow routing, timeout composition, and AbortSignal cancellation from one implementation without duplicating retry logic or importing `src/` into `open-sse/`. |
| `src/sse/services/systemoneCredentials.js` (or shared helper) | `resolveSystemoneHopCredentials(provider, model)` | Narrow adapter module | Bridges `getProviderCredentials` + `checkAndRefreshToken` safely (fail-open to `null` on missing/error, preserves `{ allRateLimited: true }`) | **Deletion Test**: Shared by both `src/sse/handlers/systemone.js` and `src/sse/services/systemoneRouter.js`; eliminates duplicate try/catch + refresh boilerplate across both callers. |

---

## 4. End-to-End Hybrid Failover Flow

```mermaid
flowchart TD
    REQ["System One Request\n(/v1/systemone or resolveSmartChoice)"] --> PRIMARY["Primary: ollaya/<model>\n(timeout: SYSTEMONE_LOCAL_TIMEOUT_MS = 5000ms)"]
    PRIMARY -->|HTTP 200 valid JSON| OK0["Return 200\nservedBy: ollaya/<model>, failover: false"]
    PRIMARY -->|Caller AbortSignal| ABORT["Return 408 aborted:true\n(Zero failover, zero warn)"]
    PRIMARY -->|4xx non-overflow\ne.g. 422 schema error / 400| ERR4XX["Return 4xx error as-is\n(No failover)"]
    PRIMARY -->|Timeout 5000ms / ECONNREFUSED /\nHTTP 500,502,503,504 /\nHTTP 422 token-overflow| CRED["Resolve Hop 1 Credentials\nresolveCredentials('openrouter', 'perplexity/pplx-decider-v1.3:free')"]

    CRED -->|Caller AbortSignal| ABORT
    CRED -->|Missing / Rate-limited / Resolver absent| HOP2["Hop 2 Terminal Safety Net:\nopencode-zen/jev-1.13-free\n(accessToken: 'public', FETCH_CONNECT_TIMEOUT_MS)"]
    CRED -->|Valid API Key| HOP1["Hop 1: openrouter/perplexity/pplx-decider-v1.3:free\n(27B, 262K ctx, timeout: SYSTEMONE_CLOUD_HOP_TIMEOUT_MS = 2000ms)"]

    HOP1 -->|HTTP 200 valid JSON| OK1["Return 200\nservedBy: openrouter/perplexity/pplx-decider-v1.3:free\nfailover: true, failoverFrom: ollaya"]
    HOP1 -->|Caller AbortSignal| ABORT
    HOP1 -->|Timeout 2000ms / Net Err / Invalid JSON /\nHTTP 401,403,404,429,500,502,503,504| HOP2
    HOP1 -->|HTTP 400/422 client error| ERR4XX

    HOP2 -->|HTTP 200 valid JSON| OK2["Return 200\nservedBy: opencode-zen/jev-1.13-free\nfailover: true, failoverFrom: ollaya,\nfailoverChain: [ollaya, openrouter]"]
    HOP2 -->|Caller AbortSignal| ABORT
    HOP2 -->|Error / Timeout| ERR502["Return terminal error"]
```

---

## 5. Exit Gate Summary

- **Problem**: Local Ollaya (`pplx-decider-flash-v1.2`, 8,192-token limit) drops `>8K` payloads with terminal HTTP `422` and fails over straight to `opencode-zen/jev-1.13-free` (different model family, 429-prone under burst).
- **Locked Approach**: Keep local Ollaya primary; add 2-hop ordered failover (`openrouter/perplexity/pplx-decider-v1.3:free` at `2000ms` -> `opencode-zen/jev-1.13-free`) plus selective context-overflow `422` routing, caller-injected `resolveCredentials` seam, OpenRouter registry entries, and Ollaya notice update.
- **Preserved Invariants**: `9ROUTER-INV-7` (`laya` 1-hop failover & `.toEqual` tests), `open-sse/AGENTS.md` zero-hardcode rule, direct `openrouter/*` 60s connect timeout & account rotation, and `verify-providers.mjs` baseline.
- **Ready for Stage 1B**: Proceed directly to `proposal.md`, delta `specs/`, `design.md`, and `tasks.md`.
