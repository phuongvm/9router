# Phase 3 Verification Review — `usage-graph-activity-laya-retirement-noauth-toggle` (v1)

Verdict: APPROVED

- **Review Date**: 2026-12-29
- **Reviewer**: `@reviewer` (Hermes Profile: `reviewer`, independent read-only verification)
- **Track / Scope Tier**: Track A — `Approved-Scope-Tier: ARCHITECTURE_OPENSPEC_TRACK_A`
- **Worktree**: `O:/workspaces/.worktrees/wt-9router-usage-graph-noauth/` (HEAD `43068de0b66dd8c6d12043bfd7bc62283a254b1a` + uncommitted Phase 2 diff)
- **Primary Checkout**: `O:/workspaces/oss/9router` (verified clean: `git status --short` empty)
- **Summary Scorecard**: `Completeness: PASS | Correctness: PASS | Coherence: PASS`
- **BLOCKER / CRITICAL Count**: `0`
- **NON-BLOCKING HARDENING Count**: `7`

---

## Independent Proof Suite Results

All 7 independent verification gates exited **`0`**:

| Gate | Command (in worktree) | Result | Exit |
| :--- | :--- | :--- | :--- |
| Vitest (13 suites) | `npx.cmd vitest run --testTimeout=30000` (from `tests/`) | `13 passed (13)` / `198 passed (198)` in `6.27s` | `0` |
| Alias baseline | `node.exe tests/__baseline__/verify-alias.mjs` | `Alias resolution byte-for-byte equal (148 tokens).` | `0` |
| Providers baseline | `node.exe tests/__baseline__/verify-providers.mjs` | `PROVIDERS byte-for-byte equal (108 providers).` | `0` |
| OAuth URLs baseline | `node.exe tests/__baseline__/verify-oauth-urls.mjs` | `OAuth URLs byte-for-byte equal.` | `0` |
| System One usage logic | `node.exe tests/unit/test-systemone-usage-logic.mjs` | `ALL SYSTEM ONE LOGIC TESTS PASSED!` | `0` |
| Diff hygiene | `git diff --check` | Clean (no whitespace/conflict markers) | `0` |
| OpenSpec strict | `openspec.cmd validate usage-graph-activity-laya-retirement-noauth-toggle --strict --json` | `valid: true, issues: [], passed: 1, failed: 0` | `0` |

Suites verified in Vitest: `unit/provider-availability.test.js` (6), `unit/providers-status-filter.test.js` (10), `unit/noauth-provider-dispatch.test.js` (5), `unit/usage-topology-activity.test.js`, `unit/ollaya-systemone-provider.test.js` (47), `unit/smart-router-noauth.test.js`, `unit/embeddingsCore.test.js` (54), `unit/ollama-local-embeddings.test.js` (5), `unit/v1-models-perf-6201.test.js` (8), `unit/v1-models-systemone.test.js` (2), `unit/models-route-shadow-dedupe.test.js` (3), `unit/combo-smart-router.test.js` (28), `unit/combo-x-model-id.test.js` (5).

---

## Axis 0 — Objective & Simplicity / YAGNI Fit

**Result: PASS (0 `BLOCKER`s)**

- Scope matches all three Commander objectives and the ratified Stage 1B/1C contract (`37` tracked files changed/deleted, `5` new code/test files: `providerAvailability.js`, `systemoneActivity.js`, `provider-availability.test.js`, `noauth-provider-dispatch.test.js`, `usage-topology-activity.test.js`; `890` insertions / `603` deletions).
- Zero `SCOPE_DRIFT`: no edits to `open-sse/handlers/embeddingsCore.js` (`9ROUTER-INV-8`), `open-sse/providers/registry/ollama-local.js` (`laya*` embedding models), `proposal.md`, `design.md`, `specs/`, `reviews/findings-proposal-v1.md`, or primary `O:/workspaces/oss/9router`.

---

## Axis 1 — Standards, Fowler Code Smells & Pre-Review Hygiene

**Result: PASS (0 `BLOCKER`s)**

- `git diff --check`: exit `0` (only standard Git LF/CRLF notice on `tests/__baseline__/alias-baseline.json`).
- `open-sse/handlers/systemoneCore.js`: zero `src/` imports, zero hardcoded provider/model literals (verified by `unit/ollaya-systemone-provider.test.js`, 47/47 pass).
- `open-sse/handlers/embeddingsCore.js` and `open-sse/providers/registry/ollama-local.js`: `git diff` empty (completely untouched).
- Canonical symbol naming: no dead temporary compatibility aliases introduced.
- Inverted `laya` scan (`rg -i "\blaya\b" src open-sse`): **only** the 6 preserved `ollama-local.js:156-161` `laya*` embedding model lines remain.
- **Fowler Smell Baseline** (judgement calls, non-blocking):
  - *Duplicated Code (Minor)*: `handleToggleProvider` `isNoAuth` branch repeats across 3 dashboard pages (`providers/page.js`, `media-providers/[kind]/page.js`, `media-providers/web/page.js`), and the 4-line disabled guard repeats across the 6 media `noAuth` handlers.
  - *Long Function (Minor)*: `handleSystemoneCore` grew in indentation depth around the `try/finally` `onAttemptStart` block.
  - *Style / Import Ordering (Minor)*: `UsageStats.js` exports `GRAPH_SERVICE_KINDS`, `isGraphProvider`, and `buildGraphProviders` above `import Badge from "./Badge"` (valid hoisted ESM).

---

## Axis 2 — Spec Fidelity (Completeness, Correctness, Coherence)

**Result: PASS (0 `BLOCKER`s)**

### Completeness
- **Task tracking**: `10/10` leaf tasks marked `[x]` in `tasks.md` (`1.1–1.3`, `2.1–2.4`, `3.1–3.2`, `4.1`).
- **`REMOVED` (`laya-provider` — Inverted Absence Check)**: Compared against canonical `openspec/specs/laya-provider/spec.md` (4 requirements: `Laya Provider Registration in 9Router`, `Laya Model Resolution`, `Automated Fallback to Cloud Jev`, `Unauthenticated Local LAN Dispatch`). Verified `open-sse/providers/registry/laya.js` deleted, `p998` removed from `open-sse/providers/registry/index.js:143,301`, `SYSTEMONE_FAILOVER.laya` removed from `open-sse/config/systemoneConfig.js:48,73-79`, `"laya"` removed from `tests/__baseline__/alias-baseline.json:230,372`, and `laya-systemone-provider.test.js` + `verify-laya-provider.mjs` deleted. `ollaya` (`p997`) and `ollama-local` `laya*` models remain intact.
- **`ADDED` & `MODIFIED` coverage**: All 5 active delta specs (`usage-topology-activity`, `noauth-provider-availability`, `smart-router`, `systemone-dispatch`, `systemone-usage-logs`) have matching production code and passing unit tests.

### Correctness (Stage 1C Hardening Checklist Verified in Live Diff)
1. **Dual `GET /api/providers` return branches**: `src/app/api/providers/route.js:85-93` returns additive `disabledProviders` on **both** `?include=models` and default responses, normalized via `normalizeDisabledProviders`. **PASS**.
2. **`PATCH /api/settings` validation & security**: `src/app/api/settings/route.js:81-89` rejects non-array or empty/non-string entries with HTTP 400 and normalizes via `normalizeDisabledProviders`; `PROTECTED_SETTING_KEYS` stripping preserved. **PASS**.
3. **`systemoneCore.js` `onAttemptStart` hook**: Invoked inside guarded `try/catch` before `fetch(attemptUrl)`; returned `onAttemptEnd` called in `finally` with `signal?.aborted ? false : attemptFailed`, also wrapped in `try/catch`. **PASS**.
4. **`embeddings.js` activity wrapper**: Acquires `usageDb.trackPendingRequest(model, provider, credentials.connectionId, true)` in guarded `try/catch` and calls `pending?.finish?.(request?.signal?.aborted ? false : attemptFailed)` in `finally`; `embeddingsCore.js` untouched. **PASS**.
5. **Topology graph & flash hold**: `UsageStats.js` exports `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])`, `isGraphProvider`, `buildGraphProviders` (filtering `isProviderDisabled` across connected + `AI_PROVIDERS` `noAuth` non-hidden entries), `MIN_ACTIVITY_FLASH_MS = 500`, and `createActivityFlashController` with `Math.max(visibleUntil.get(id) || 0, now + flashMs)`. `ProviderTopology.js` computes `visibleActiveCount` via `countVisibleActiveProviders(providers, activeSet)`. **PASS**.
6. **Dashboard toggles & catalog exclusion**: `providers/utils.js:11` checks `stats?.allDisabled` before returning `"active"` for `isNoAuth`; `providers/page.js`, `media-providers/[kind]/page.js`, `media-providers/web/page.js`, and `NoAuthProxyCard.js` all expose `<Toggle>` and `Disabled`-before-`Ready` status; `ModelSelectModal.js` fetches `data.disabledProviders` and filters via `providerAvailability.js`; `selectableModels.js`, `api/v1/models/route.js`, and `api/models/route.js` exclude disabled providers while preserving legacy `disabledModels["*"]` compatibility. **PASS**.
7. **Runtime refusal & Hop 2 isolation**: `auth.js:83-86` returns `null`, `systemone.js:179-182` returns HTTP 400, `systemoneRouter.js:76-87` fails open to `null`, and all 6 media `noAuth` handlers (`tts.js`, `stt.js`, `search.js`, `fetch.js`, `imageGeneration.js`, `videoGeneration.js`) return HTTP 400 `Provider is disabled: <id>`. `unit/noauth-provider-dispatch.test.js` explicitly proves `opencode-zen/jev-1.13-free` Hop 2 succeeds when `opencode` is disabled. **PASS**.

### Coherence
- Zero plan drift between `proposal.md`, `design.md`, `specs/`, `tasks.md`, and implemented code.
- Out-of-repo post-archive updates (`9router-upstream-sync/SKILL.md`, KB blueprints, `docker-compose/laya` decision) remain properly tracked in `## Workflow follow-up`.

---

## Findings Partition

### `BLOCKER` / `CRITICAL`
None.

### `NON-BLOCKING HARDENING` / `SUGGESTION` (Advisory Only)
1. **`tests/unit/smart-router-noauth.test.js` live DB read**: Pre-existing test `"dispatches resolveSmartChoice for ollaya without requiring database credentials"` does not mock `localDb.getSettings()`, so the new `isNoAuth` check reads `C:\Users\phuong\AppData\Roaming\9router\db\data.sqlite` (read-only). Mock `localDb.getSettings` in `beforeEach` in a future test-hygiene pass for full isolation.
2. **`src/shared/components/NoAuthProxyCard.js` optimistic rollback**: `handleToggleEnabled` updates `isDisabled` optimistically without rolling back if `PATCH /api/settings` throws or returns non-OK.
3. **`src/shared/components/UsageStats.js` import placement**: Move `GRAPH_SERVICE_KINDS` / `isGraphProvider` / `buildGraphProviders` below the remaining `import` lines in a future cleanup.
4. **Minor UI toggle duplication**: `handleToggleProvider` `isNoAuth` branch repeats across 3 dashboard pages (`providers/page.js`, `media-providers/[kind]/page.js`, `media-providers/web/page.js`).
5. **`open-sse/handlers/systemoneCore.js` function length**: Optional future extraction of single-attempt logic (retaining zero `src/` imports and zero literals).
6. **Node `MODULE_TYPELESS_PACKAGE_JSON` stderr warnings**: Pre-existing on `node.exe` baseline/usage scripts (`exit 0`).
7. **Post-archive skill sync**: Update `9ROUTER-INV-7` and Phase 4 test commands in `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` promptly after merge/archive.

---

## Conclusion

- **Axis 0**: PASS (`0` blockers)
- **Axis 1**: PASS (`0` blockers; `git diff --check` exit `0`; `embeddingsCore.js` & `ollama-local.js` untouched; zero `laya` provider leaks)
- **Axis 2**: PASS (`0` blockers; Completeness `10/10` + `REMOVED` inverted check PASS; Correctness PASS across all 6 delta specs; Coherence PASS)
- **Proof Gate**: Vitest `13/13` (`198/198`), `verify-alias`, `verify-providers`, `verify-oauth-urls`, `test-systemone-usage-logic`, `git diff --check`, and `openspec validate --strict --json` all exit `0`.
- **Verdict**: `Verdict: APPROVED` — Ready for Commander Phase 4 archive/sync & merge authorization.
