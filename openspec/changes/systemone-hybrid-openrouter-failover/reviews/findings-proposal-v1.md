# Stage 1C Proposal Review — `systemone-hybrid-openrouter-failover`

Verdict: APPROVED
Review Round: v1
Reviewer: `@reviewer` (Track A Independent Stage 1C Gate)
Date: 2026-12-06
Worktree: `O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover` (`HEAD = 1ef83f595b909846e59ca6c6b72903e097e0cd8b`)
Change Path: `openspec/changes/systemone-hybrid-openrouter-failover/`

---

## Independent Proof Outputs (Re-Executed)

1. **`C:\nvm4w\nodejs\openspec.cmd validate systemone-hybrid-openrouter-failover --strict --json`** (in worktree):
   - Exit code: `0`
   - Result: `"valid": true`, `"issues": []`, `"summary": { "totals": { "items": 1, "passed": 1, "failed": 0 } }`
2. **`C:\nvm4w\nodejs\openspec.cmd status --change systemone-hybrid-openrouter-failover --json`** (in worktree):
   - Exit code: `0`
   - Result: `"isPlanningComplete": true`, `"isComplete": true`, 4/4 artifacts (`proposal`, `specs`, `design`, `tasks`) `done`.
3. **`O:/workspaces/oss/hermes-agent/.venv/Scripts/python.exe -B -E O:/workspaces/.agents/plugins/hermes-governance/core/proof_validator.py --tasks O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover/openspec/changes/systemone-hybrid-openrouter-failover/tasks.md --mode enforce --json`**:
   - Exit code: `0`
   - Result: `{ "ok": true, "mode": "enforce", "tasks_checked": 8, "findings": [] }`
4. **Worktree Hygiene & Junction Check**:
   - Worktree `HEAD`: `1ef83f595b909846e59ca6c6b72903e097e0cd8b`; `git status --porcelain`: only `?? openspec/changes/systemone-hybrid-openrouter-failover/`.
   - Dependency junctions `node_modules` and `tests/node_modules`: `True` / `True`.
   - All 11 test/verification scripts referenced in `tasks.md` verified present on disk (`True`).

---

## Axis 1 — Governance, Executability & Semantic Security / Ordering Checklist

### 1.1 OpenSpec Governance & Traceability
- `.openspec.yaml` declares `schema: spec-driven`, `created: 2026-12-06`, and links `x-exploration: explorations/2026-12-06-systemone-hybrid-openrouter-failover-exploration.md` (present and complete).
- `proposal.md` accurately lists `Modified Capabilities` (`systemone-dispatch`, `smart-router`, `systemone-usage-logs`), `New Capabilities: None`, affected source files, and affected/regression test files.
- `design.md` includes `Goals / Non-Goals`, concrete design decisions (Decisions 1–5), `## Architecture Updates` with Mermaid sequence diagram, `## Negative Impact Analysis & Risks / Trade-offs`, and `## Migration Plan`.
- `tasks.md` decomposes the work into 8 coherent tasks across 4 sections (`1.1–4.2`), every task carries an executable worktree-scoped `Proof:` command, and `proof_validator.py --mode enforce` passes with 0 findings.

### 1.2 4-Item Semantic Security & Ordering Checklist
| Check | Result | Evidence |
| :--- | :--- | :--- |
| **1. Deploy / hook ordering** | PASS | Strictly scoped to isolated worktree (`O:/workspaces/.worktrees/wt-9router-systemone-hybrid-failover`); zero live NUC container deploys, zero hook modifications, and no new provider files requiring `registry/index.js` regeneration (`openrouter.js` and `ollaya.js` are existing files). |
| **2. Firewall / CIDR reachability** | PASS | Outbound hops target existing LAN Ollaya (`http://192.168.100.130:11435/v1/systemone`) and public HTTPS endpoints (`https://openrouter.ai/api/v1/systemone`, `https://opencode.ai/zen/v1/systemone`); no new listening sockets or firewall/CIDR rules. |
| **3. Least-privilege sudo** | PASS | Zero `sudo`, privilege escalation, or OS-level changes in `design.md` or `tasks.md`. |
| **4. Secret-free CLI argv** | PASS | Zero secrets, tokens, or API keys in any `tasks.md` `Proof:` command or spec/design artifact; Hop 1 credentials are resolved in-process via `resolveCredentials` and passed solely via `Authorization: Bearer <token>` HTTP header. |

### 1.3 Axis 1 Findings (Advisory / Low)
- `[Severity: Low] tasks.md:32-33 (Task 4.2)` — `git -C O:/workspaces/oss/9router status --porcelain` on the primary checkout currently shows pre-existing untracked files (`.archify/`, `openspec/workspace/explorations/2026-11-*`, `tests/unit/antigravity-disabled-*.test.js`). During Phase 3 verification, confirm that zero *new* dirty files or branch mutations were introduced into primary `9router` relative to this baseline.

---

## Axis 2 — Spec Fidelity, Pre-Merge Safety Gate & Technical Seam Audit

### 2.1 Pre-Merge Safety Gate (`MODIFIED` Requirements Scenario Counts)
Every `MODIFIED` requirement preserves 100% of canonical scenario headers verbatim and maintains or increases scenario counts:

| Capability Spec | Modified Requirement | Canonical Scenarios | Delta Scenarios | Preserved Headers | Gate |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `systemone-dispatch` | `Dedicated Local System One Upstream Timeout` | 3 | 3 | 3/3 exact | PASS |
| `systemone-dispatch` | `Caller Cancellation Propagation and Zombie Failover Suppression` | 3 | 4 | 3/3 exact (+1 added) | PASS |
| `systemone-dispatch` | `Accurate Timeout Versus Unreachable Failover Diagnostics` | 2 | 3 | 2/2 exact (+1 added) | PASS |
| `systemone-dispatch` | `Serving Provider Provenance in Core Dispatch Result` | 2 | 3 | 2/2 exact (+1 added) | PASS |
| `smart-router` | `Smart Router Telemetry and Detail Logging` | 2 | 3 | 2/2 exact (+1 added) | PASS |
| `smart-router` | `Bounded Cancellation Propagation in Smart Router` | 2 | 3 | 2/2 exact (+1 added) | PASS |
| `systemone-usage-logs` | `Comprehensive Usage and Detail Persistence` | 2 | 4 | 2/2 exact (+2 added) | PASS |

Added requirements (`Multi-Hop Hybrid Cloud Failover Ladder for Local Ollaya`, `Selective Context-Overflow HTTP 422 Failover for Local Ollaya`, `OpenRouter Perplexity Decider Registration and Ollaya Notice Accuracy`, `Config-Driven System One Failover Separation` in `systemone-dispatch`; `Read-Only Hop Credential Injection in Smart Router` in `smart-router`) are cleanly structured with testable `WHEN`/`THEN` scenarios.

### 2.2 Invariant & Architecture Cross-Check Against Live Code
- **`9ROUTER-INV-7` (`laya`) Preservation**:
  - `SYSTEMONE_FAILOVER.laya` (`open-sse/config/systemoneConfig.js:38-44`) remains untouched (`timeoutMs: 5000`, `statuses: [502, 503, 504]`, `next` -> `opencode-zen/jev-1.13-free`).
  - `servedBy.failoverChain` (and `meta.failoverChain`) is emitted only when `failedAttempts.length > 1`, and `servedConnectionId` is placed at the top level of `handleSystemoneCore`'s return object outside `servedBy`. This preserves strict `.toEqual` assertions in `tests/unit/laya-systemone-provider.test.js:61-70` as well as `tests/unit/verify-laya-provider.mjs` and `tests/unit/test-systemone-usage-logic.mjs`.
  - Editing only `models` in `open-sse/providers/registry/openrouter.js` and `display.notice.text` in `open-sse/providers/registry/ollaya.js` leaves `PROVIDERS` in `open-sse/providers/index.js:35-38` unchanged, preserving `tests/__baseline__/verify-providers.mjs`.
- **`open-sse/AGENTS.md` Zero-Hardcode & Module Boundary**:
  - Failover hops, timeouts (`SYSTEMONE_CLOUD_HOP_TIMEOUT_MS = 2000`), status allowlists, and `SYSTEMONE_OVERFLOW_422_PATTERN` / `isSystemoneContextOverflowError` live in `open-sse/config/systemoneConfig.js`.
  - `open-sse/handlers/systemoneCore.js` remains free of provider/model literals and `src/` imports, consuming credentials strictly through the injected `resolveCredentials(provider, model)` callback.
- **`resolveCredentials` & Direct `openrouter/*` Safety**:
  - Omitting any top-level `SYSTEMONE_FAILOVER.openrouter` entry prevents hijacking direct `POST /v1/systemone` calls to `openrouter/*`, keeping `FETCH_CONNECT_TIMEOUT_MS` (`60,000ms`) and `src/sse/handlers/systemone.js`'s multi-account rotation loop intact.
  - `src/sse/services/systemoneCredentials.js` (`resolveSystemoneHopCredentials`) calls `getProviderCredentials(provider, new Set(), model)` + `checkAndRefreshToken(provider, credentials)` and fails open to `null` on errors without ever calling `markAccountUnavailable`, preventing `:free` `429`/`5xx` errors from marking OpenRouter connections `"unavailable"` in `src/sse/services/auth.js:305-312`.
  - Both `src/sse/handlers/systemone.js` (`noAuth` path) and `src/sse/services/systemoneRouter.js` (`resolveSmartChoice`) inject `resolveCredentials`, while preserving `resolveSmartChoice`'s existing behavior when primary `ollaya` succeeds (`getProviderCredentials` not called) or when primary `openrouter` lacks credentials.
- **Selective `422` Context-Overflow Edge Cases**:
  - `SYSTEMONE_OVERFLOW_422_PATTERN` matches live Ollaya overflow phrasing (`question "q" needs 10081 tokens with the state, over the 8192-token limit`) extracted via `parseUpstreamError` (`open-sse/utils/error.js:81`), while rejecting schema errors (`Input tag 'foo' does not match`, `bad`).
  - `parseUpstreamError(providerResponse)` reads `providerResponse.text()` once inside the `!providerResponse.ok` non-`statuses` branch, avoiding any response-body stream double-read issue.

### 2.3 Axis 2 Findings (Advisory / Low)
- `[Severity: Low] design.md:84-95 (systemoneCore.js loop implementation detail)` — In `open-sse/handlers/systemoneCore.js:133,158,181`, `modelInfo.upstreamModelId` and `modelInfo.payloadShape` are read for the primary target. During Phase 2 implementation, ensure `customUpstreamModelId` and `customPayloadShape` apply only to attempt `i === 0` so a primary model override never leaks onto Hop 1 (`openrouter/perplexity/pplx-decider-v1.3:free`) or Hop 2 (`opencode-zen/jev-1.13-free`).
- `[Severity: Low] tests/unit/smart-router-noauth.test.js:269-275,422-428` — Existing `opencode-zen` failover telemetry assertions use exact object equality on `meta` without mocking OpenRouter credentials; under the 2-hop ladder, unmocked OpenRouter credential lookup skips Hop 1 and emits `meta.failoverChain`. Task 3.2 already includes updating `smart-router-noauth.test.js` for this behavior.

---

## Summary

- **Blocking Findings (Critical / High / Medium)**: `0`
- **Advisory Findings (Low)**: `3` (implementation & verification hygiene notes; non-blocking)
- **Stage 1C Gate Decision**: **APPROVED** — ready for Commander review and Phase 2 `@coder` implementation.
