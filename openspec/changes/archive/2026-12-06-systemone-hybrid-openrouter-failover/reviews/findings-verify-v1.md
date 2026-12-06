# Phase 3 Implementation Review — `systemone-hybrid-openrouter-failover`

Verdict: APPROVED
Review Round: v1
Reviewer: `@reviewer` (Track A Independent Phase 3 Verification Gate)
Date: 2026-12-06
Worktree: `O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover`
Branch / Commit: `feat/systemone-hybrid-openrouter-failover` @ `907916d0e074eade4b38c00f11ff9db592aba2a2` (base `1ef83f595b909846e59ca6c6b72903e097e0cd8b`)
Diff Inspected: `git -C O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover diff 1ef83f59..907916d0` (21 files changed, +1940 / -222)

---

## Independent Proof Outputs (Re-Executed)

1. **`node.exe tests/unit/verify-laya-provider.mjs`** (worktree):
   - Exit code: `0` — `ALL VERIFICATION CHECKS PASSED!`
2. **`node.exe tests/unit/test-systemone-usage-logic.mjs`** (worktree):
   - Exit code: `0` — `ALL SYSTEM ONE LOGIC TESTS PASSED!` (including SQLite round-trip persistence)
3. **`node.exe tests/__baseline__/verify-providers.mjs`** (worktree):
   - Exit code: `0` — `✅ PROVIDERS byte-for-byte equal (106 providers).`
4. **`npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/ollaya-systemone-provider.test.js unit/laya-systemone-provider.test.js unit/smart-router-noauth.test.js unit/combo-smart-router.test.js unit/cloudflare-systemone.test.js unit/nace-systemone-provider.test.js unit/ollama-systemone.test.js unit/opencode-go-systemone.test.js`** (worktree):
   - Exit code: `0` — `Test Files  8 passed (8)`, `Tests  133 passed (133)` (`laya` 5, `ollama` 14, `nace` 12, `combo-smart-router` 28, `ollaya` 45, `cloudflare` 10, `opencode-go` 2, `smart-router-noauth` 17)
5. **`C:\nvm4w\nodejs\openspec.cmd validate systemone-hybrid-openrouter-failover --strict --json`** (worktree):
   - Exit code: `0` — `"valid": true, "issues": []`
6. **`O:/workspaces/oss/hermes-agent/.venv/Scripts/python.exe -B -E O:/workspaces/.agents/plugins/hermes-governance/core/proof_validator.py --tasks .../tasks.md --mode enforce --json`**:
   - Exit code: `0` — `{ "ok": true, "mode": "enforce", "tasks_checked": 0, "findings": [] }` (`0` unchecked `- [ ]` tasks remaining; `8/8` checked `[x]`)
7. **Diff & Worktree Hygiene**:
   - `git --no-pager -C O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover diff --check 1ef83f59..907916d0`: exit `0` (zero whitespace/conflict issues)
   - `git -C O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover status --porcelain` (prior to writing this review file): empty (clean working tree; `node_modules` junctions remain untracked/ignored)
   - Primary `O:/workspaces/oss/9router`: `HEAD = 1ef83f595b909846e59ca6c6b72903e097e0cd8b`; untouched (§9 Zero-Checkout Invariant preserved).

---

## Axis 1 — Standards (`open-sse/AGENTS.md`, `9ROUTER-INV-7`, 12 Fowler Smells, Diff Hygiene)

### Documented Standards & Invariants
- **`open-sse/AGENTS.md` Zero-Hardcode & Module Boundary**: PASS.
  - `open-sse/config/systemoneConfig.js:6-80` centralizes `parsePositiveIntTimeoutMs`, `resolveSystemoneLocalTimeoutMs`, `resolveSystemoneCloudHopTimeoutMs`, `SYSTEMONE_CLOUD_HOP_TIMEOUT_MS`, `SYSTEMONE_OVERFLOW_422_PATTERN`, `isSystemoneContextOverflowError`, and `SYSTEMONE_FAILOVER`. Timeout validation logic is cleanly shared via `parsePositiveIntTimeoutMs(raw, def)`.
  - `open-sse/handlers/systemoneCore.js:1-449` contains zero provider/model string literals (`"ollaya"`, `"laya"`, `"openrouter"`, `"opencode"`, `"opencode-zen"`, `"typed-decisions"`, `"jev-1.13-free"`, `"perplexity/pplx-decider-v1.3:free"`, `"perplexity/pplx-decider-flash-v1.3:free"`, `"public"`) and zero `src/` imports, consuming hop credentials solely via `resolveCredentials(provider, model)`.
- **`9ROUTER-INV-7` (`laya`) & Baseline Preservation**: PASS.
  - `SYSTEMONE_FAILOVER.laya` (`open-sse/config/systemoneConfig.js:73-79`) is unchanged.
  - `servedBy.failoverChain` (`open-sse/handlers/systemoneCore.js:436`) is attached only when `failedAttempts.length > 1`, and `servedConnectionId` (`:438`) lives outside `servedBy`, preserving strict `.toEqual` compatibility in `tests/unit/laya-systemone-provider.test.js`.
  - Registry edits in `openrouter.js:47-48` (`models` only) and `ollaya.js:14` (`display.notice.text` only) leave `PROVIDERS` byte-equal across 106 providers (`verify-providers.mjs` exit 0).
  - Scope discipline: the 3-line `total_tokens` reconciliation in `tests/unit/cloudflare-systemone.test.js:244`, `tests/unit/nace-systemone-provider.test.js:106`, and `tests/unit/opencode-go-systemone.test.js:53` matches Coordinator authorization `#12` and `9ROUTER-INV-7` (`systemone-usage-logs/spec.md:10`).
- **Read-Only Credential Seam**: PASS.
  - `src/sse/services/systemoneCredentials.js:1-18` wraps `getProviderCredentials(provider, new Set(), model)` + `checkAndRefreshToken(provider, credentials)`, fails open to `null` on errors, and never invokes `markAccountUnavailable`.

### Fowler Code Smells Baseline (Judgement Calls — Non-Blocking)
- `[Severity: Low | Judgement Call: Duplicated Code / Long Function] open-sse/handlers/systemoneCore.js:199-446` — `handleSystemoneCore` spans ~336 lines with the failover-recording/warning block (`failedAttempts.push(...)` + `log?.warn?.(...)` + `continue`) repeated 7 times (lines 234, 250, 267, 325, 351, 368, 396) and the caller-abort return object repeated 6 times (lines 155, 209, 226, 317, 346, 362, 391). Control flow is linear and clear; extracting tiny local helpers (`abortResult`, `recordHopFailure`) is an optional future cleanup, not a blocker.
- `[Severity: Low | Judgement Call: Duplicated Code] src/sse/handlers/systemone.js:44-58 & src/sse/services/systemoneRouter.js:179-193` — Both callers construct the identical `meta` failover object (`servedBy`, `failover`, `requestedProvider`, `requestedModel`, `failoverReason`, optional `failoverChain`). Pre-existing pattern extended minimally and consistently.
- Other 10 Fowler smells (Mysterious Name, Feature Envy, Data Clumps, Primitive Obsession, Repeated Switches, Shotgun Surgery, Divergent Change, Speculative Generality, Message Chains, Middle Man, Refused Bequest): none observed.

**Axis 1 Summary**: `0` hard violations, `2` Low judgement-call smell notes; worst issue: Low (`handleSystemoneCore` repetitive failover/abort blocks).

---

## Axis 2 — Spec Fidelity & Line-by-Line Verification

### Delta Specs (`specs/*/spec.md`)
1. **`systemone-dispatch` (`specs/systemone-dispatch/spec.md`)**:
   - **Dedicated Local System One Upstream Timeout**: PASS — `SYSTEMONE_LOCAL_TIMEOUT_MS = 5000` (`systemoneConfig.js:33`); direct cloud `openrouter` and `opencode-zen` retain `FETCH_CONNECT_TIMEOUT_MS` (`60,000ms`, `systemoneCore.js:180`, verified in `ollaya-systemone-provider.test.js:666-688`).
   - **Caller Cancellation Propagation and Zombie Failover Suppression**: PASS — `signal?.aborted` checked pre-loop (`:153`), pre-hop (`:207`), post-`resolveCredentials` (`:224`), fetch `catch` (`:315`), `!ok` (`:345`), post-`parseUpstreamError` (`:361`), and `json()` `catch` (`:390`); zero zombie fetches or `"Failing over to"` logs (verified in `ollaya-systemone-provider.test.js:718-860`).
   - **Accurate Timeout Versus Unreachable Failover Diagnostics**: PASS — `Local <Label>` vs `Cloud <Label>` prefix, exact timeout/unreachable/status/422-overflow/invalid-JSON/credential reasons, and `Failing over to <next.provider>/<next.model>` suffix (`systemoneCore.js:236-403`).
   - **Serving Provider Provenance in Core Dispatch Result**: PASS — `servedBy` emits `{ provider, model, failover: false }` on direct success, omits `failoverChain` on 1-hop failover (`failedAttempts.length === 1`), includes `failoverChain` on multi-hop failover (`failedAttempts.length > 1`), and places `servedConnectionId` outside `servedBy` (`systemoneCore.js:420-438`).
   - **Multi-Hop Hybrid Cloud Failover Ladder for Local Ollaya**: PASS — `SYSTEMONE_FAILOVER.ollaya.hops` (`systemoneConfig.js:56-71`) orders Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` (`2000ms` via `resolveSystemoneCloudHopTimeoutMs`, `requiresCredentials: true`, statuses `[401, 403, 404, 429, 500, 502, 503, 504]`) -> Hop 2 `opencode-zen/jev-1.13-free` (`accessToken: "public"`); no `SYSTEMONE_FAILOVER.openrouter` entry; non-failover `400/422` on Hop 1 returned directly (`ollaya-systemone-provider.test.js:643-664`).
   - **Selective Context-Overflow HTTP 422 Failover for Local Ollaya**: PASS — `overflowStatuses: [422]` + `isSystemoneContextOverflowError(statusCode, message)` (`systemoneConfig.js:36-42,55`; `systemoneCore.js:367-380`) routes `over the 8192-token limit` to Hop 1 while returning schema `422` (`Input tag 'foo' does not match`, `bad`) without failover (`ollaya-systemone-provider.test.js:366-430`).
   - **OpenRouter Perplexity Decider Registration and Ollaya Notice Accuracy**: PASS — `openrouter.js:47-48` registers `perplexity/pplx-decider-v1.3:free` and `perplexity/pplx-decider-flash-v1.3:free` (`kind: "systemone"`); `ollaya.js:14` documents `openrouter/perplexity/pplx-decider-v1.3:free`, then `opencode-zen/jev-1.13-free` without retired `laya/typed-decisions`.
   - **Config-Driven System One Failover Separation**: PASS — verified by `ollaya-systemone-provider.test.js` static inspection (`systemoneCore.js` has zero provider/model literals and zero `src/` imports).
2. **`smart-router` (`specs/smart-router/spec.md`)**:
   - **Smart Router Telemetry and Detail Logging**: PASS — `src/sse/services/systemoneRouter.js:173-216` attributes `provider`, `model`, `connectionId: result.servedConnectionId`, `meta.failover`, and `meta.failoverChain` (verified in `smart-router-noauth.test.js:252-434`).
   - **Bounded Cancellation Propagation in Smart Router**: PASS — `controller.signal` cancels in-flight hops and `resolveCredentials` within `timeoutMs` (`smart-router-noauth.test.js:189-224`).
   - **Read-Only Hop Credential Injection in Smart Router**: PASS — `resolveSystemoneHopCredentials` injected in `systemoneRouter.js:135`; never calls `markAccountUnavailable` (`smart-router-noauth.test.js:252-434`).
3. **`systemone-usage-logs` (`specs/systemone-usage-logs/spec.md`)**:
   - **Comprehensive Usage and Detail Persistence**: PASS — `persistSystemoneTelemetry` (`src/sse/handlers/systemone.js:40-84`) records `effectiveConnectionId = didFailover ? result.servedConnectionId : connectionId`, `meta.failoverChain` when present, and omits `failoverChain` on 1-hop failover (`smart-router-noauth.test.js:525-785` including SQLite round-trip).

### Stage 1C Advisory Notes & `tasks.md` Audit
- **Advisory Note 1 (`customUpstreamModelId` / `customPayloadShape` scoped to `i === 0`)**: PASS — `systemoneCore.js:298-300` restricts `customSelector` to `i === 0`, verified by dedicated unit test `ollaya-systemone-provider.test.js:690-716`.
- **Advisory Note 2 (`smart-router-noauth.test.js` assertions)**: PASS — updated cleanly for 1-hop OpenRouter, 2-hop `failoverChain`, `422` overflow via `handleSystemone`, and SQLite persistence.
- **Advisory Note 3 (primary checkout baseline)**: PASS — primary `O:/workspaces/oss/9router` remains at `1ef83f59` with only pre-existing untracked files.
- **`tasks.md` (`8/8 [x]`)**: PASS — every checked task (`1.1–4.2`) verified against its on-disk proof command.

**Axis 2 Summary**: `0` missing/partial/wrong requirements, `0` unapproved scope creep (with `#12` authorization noted).

---

## Final Gate Summary

- **Axis 1 (Standards + Smells)**: `0` hard violations, `2` Low judgement-call smell notes.
- **Axis 2 (Spec Fidelity)**: `0` gaps or mismatches.
- **Phase 3 Gate Decision**: **APPROVED** — ready for Coordinator final packaging / Commander archive & cutover gate.
