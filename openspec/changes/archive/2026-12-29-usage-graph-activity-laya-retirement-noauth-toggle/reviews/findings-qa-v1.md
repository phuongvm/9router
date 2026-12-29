# Phase 3 QA Process Compliance & Full Fork-Invariant E2E Report — `usage-graph-activity-laya-retirement-noauth-toggle` (v1)

Verdict: APPROVED

- **Audit Date**: 2026-12-29
- **Auditor**: `@qa` (Hermes Profile: `qa`, independent read-only Process Compliance & E2E gate)
- **Track / Scope Tier**: Track A — `ARCHITECTURE_OPENSPEC_TRACK_A` (Phase 3 QA Compliance & E2E Gate)
- **Worktree**: `O:/workspaces/.worktrees/wt-9router-usage-graph-noauth/` (branch `feat/usage-graph-activity-laya-retirement-noauth-toggle`, base HEAD `43068de0b66dd8c6d12043bfd7bc62283a254b1a`)
- **Primary Checkout**: `O:/workspaces/oss/9router` (`master` @ `43068de0b66dd8c6d12043bfd7bc62283a254b1a`, verified clean)
- **Findings Summary**: `CRITICAL: 0 | WARNING: 2 | INFO: 3`
- **28-Suite Fork Invariant Matrix**: `28/28` test files passed, `417/417` tests passed (`6.16s`, `VITEST_28_EXIT=0`)
- **Additional Model-Route Feature Suites**: `3/3` test files passed, `13/13` tests passed (`2.68s`, `EXTRA_3_EXIT=0`) — **Combined: `31/31` suites, `430/430` tests, `0` failures**

---

## 1. Findings Partition (`CRITICAL` / `WARNING` / `INFO`)

### `CRITICAL` (`0`)
None. Zero archive blockers detected.

### `WARNING` (`2` — Non-blocking for Archive; Requires Human Principal Acknowledgment)
1. **`[WARNING]` W-1 — Out-of-Repo `9router-upstream-sync/SKILL.md` (`9ROUTER-INV-7` & Phase 4) Synchronization Required Promptly in Phase 5**:
   - **Evidence**: `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md:31,61,71` still references deleted `unit/laya-systemone-provider.test.js` and `tests/unit/verify-laya-provider.mjs`.
   - **Impact**: Correctly kept out of this `oss/9router` PR and tracked in `tasks.md` (`## Workflow follow-up`) and `design.md` (`## Architecture Updates`), but if `daily-sync-watchdog.ps1` runs after merge before `SKILL.md` is updated, Phase 4 verification will fail on missing filenames.
   - **Action**: Update `9ROUTER-INV-7` and Phase 4 test commands in `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` immediately during Phase 5 post-archive close-out.
2. **`[WARNING]` W-2 — Host Live SQLite Read in Pre-Existing `tests/unit/smart-router-noauth.test.js` Cases**:
   - **Evidence**: `tests/unit/smart-router-noauth.test.js:42-44` (`beforeEach`) does not mock `localDb.getSettings()`. Pre-existing `resolveSmartChoice` tests (`:83, :178, :213, :250, :343`) now exercise the `isProviderDisabled` guard in `src/sse/services/systemoneRouter.js`, which falls through read-only to the workstation's live `AppData\Roaming\9router\db\data.sqlite`.
   - **Impact**: Passes (`18/18`) while `ollaya` is enabled on this host, but would falsely fail if an operator disables `ollaya` in their local 9Router DB.
   - **Action**: Add `vi.spyOn(localDb, "getSettings").mockResolvedValue({ requireApiKey: false, disabledProviders: [] })` to `beforeEach` in `tests/unit/smart-router-noauth.test.js` in a follow-up test-hygiene commit.

### `INFO` (`3` — Advisory Hygiene Notes; No Archive Block)
1. **`[INFO]` I-1 — Untracked Pre-Proposal Exploration Copy in Worktree**: `O:/workspaces/.worktrees/wt-9router-usage-graph-noauth/openspec/workspace/explorations/2026-12-29-usage-graph-systemone-embeddings-exploration.md` sits alongside the identical change-scoped copy under `openspec/changes/usage-graph-activity-laya-retirement-noauth-toggle/explorations/`. Decide explicitly during Phase 4 commit staging whether to commit or omit the `workspace/explorations/` copy.
2. **`[INFO]` I-2 — Post-Apply `proof_validator.py` Output**: Running `proof_validator.py --mode enforce --json` post-Apply returns `{"ok": true, "mode": "enforce", "tasks_checked": 0, "findings": []}` (`exit 0`) because all 10 leaf tasks are already marked `[x]` (`tasks_checked: 10` passed in Stage 1B/1C prior to Apply).
3. **`[INFO]` I-3 — Inherited Advisory Cleanups & Phase 5 Close-Out Items**: Carry forward non-blocking advisories from `reviews/findings-verify-v1.md` (`NoAuthProxyCard.js` optimistic rollback on failed `PATCH /api/settings`, `UsageStats.js` helper export ordering above imports, minor toggle/guard duplication across dashboard pages and 6 media handlers, pre-existing `MODULE_TYPELESS_PACKAGE_JSON` stderr warnings on plain `node.exe` scripts, untouched `"Laya"` scenario wording at canonical `openspec/specs/systemone-usage-logs/spec.md:12`), plus Phase 5 KB blueprint refresh (`blueprint-9router-{srs,architecture,manual}`, `workspaces-docs:9router-systemone-hybrid-failover-architecture`) and separate Commander decision on `O:/workspaces/docker-compose/openspec/specs/laya-service-deployment/spec.md`.

---

## 2. OpenSpec Lifecycle, Role Boundary & §9 Governance Compliance Audit

### 2.1 Track A Physical Gate Chain (`1A -> 1B -> 1C -> Apply 10/10 -> Verify`)

| Gate / Phase | Requirement | Status | Verified On-Disk / Board Evidence |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Single Target Invariant (`OPENSPEC_ROOT = O:/workspaces/oss/9router/openspec`), Secondary Spec Roots enumerated, Coordinator-only 4-Plane MCP pre-fetch | **PASS** | Board #2/#4/#13/#15; `Test-Path O:/workspaces/openspec/changes/usage-graph-activity-laya-retirement-noauth-toggle` -> `False` (zero cross-root mirrors); `openspec status --json` reports `planningHome.root = O:\workspaces\.worktrees\wt-9router-usage-graph-noauth`. |
| **Stage 1A (`explore_ready`)** | On-disk exploration authored, Frontier Questions ratified by Commander, exploration linked in `changes/<slug>/explorations/` + `.openspec.yaml` `x-exploration` | **PASS** | Board #3 (`@researcher` recon), #5 (`@designer` exploration), #7 (Commander ratification wait), #8 (ratified defaults); `.openspec.yaml:4` links `explorations/2026-12-29-usage-graph-systemone-embeddings-exploration.md` (`Test-Path` -> `True`). |
| **Stage 1B (Strict Validation + Tier 0 Proofs)** | All 4 planning artifacts complete, `openspec validate --strict --json` exit `0`, `proof_validator.py --mode enforce --json` exit `0` | **PASS** | Board #9; `openspec status --json` -> `isPlanningComplete: true, isComplete: true`; `openspec validate --strict --json` -> `valid: true, issues: [], passed: 1, failed: 0`; Stage 1B/1C `proof_validator.py` -> `ok: true, tasks_checked: 10`. |
| **Stage 1C (`propose_approved`)** | Independent `@reviewer` authored `reviews/findings-proposal-v1.md` (`Verdict: APPROVED`) + Commander approval gate before Phase 2 | **PASS** | Board #10/#11/#12; `reviews/findings-proposal-v1.md` top-level `Verdict: APPROVED` (`0` BLOCKERs, 4/4 security/ordering checks, 6/6 `retire_capabilities: true` conditions verified). |
| **Phase 2 (Apply `10/10`)** | Sequential TDD implementation inside §9 worktree, `10/10` leaf tasks `[x]` with L4 proofs, zero unilateral edits to frozen planning artifacts | **PASS** | Board #13/#14; `tasks.md` has `10/10` `[x]`; SHA256 verification confirms `10/10` frozen non-`tasks.md` artifacts (`.openspec.yaml`, `proposal.md`, `design.md`, `explorations/*.md`, all 6 `specs/*/spec.md`) match Stage 1C hashes byte-for-byte. |
| **Phase 3 (Verify)** | Independent `@reviewer` read-only review in exact filename `reviews/findings-verify-v1.md` (`Verdict: APPROVED`) + independent `@qa` compliance & E2E report `reviews/findings-qa-v1.md` | **PASS** | Board #15/#16; `reviews/findings-verify-v1.md` (`Verdict: APPROVED`, `0` BLOCKERs, `Completeness/Correctness/Coherence: PASS`); this report completes QA gate (`reviews/findings-qa-v1.md`). |
| **Phase 4 (Archive Gate)** | Pre-archive only — no premature `openspec_sync_specs` or `openspec_change_archive` executed | **PASS** | `openspec/changes/usage-graph-activity-laya-retirement-noauth-toggle/` active and unarchived; canonical `openspec/specs/` untouched pending Commander archive approval. |

### 2.2 Role Boundaries & §9 Zero-Checkout Worktree Isolation

- **Role Separation**:
  - `@researcher` (#3): strictly read-only.
  - `@designer` (#5, #9): authored exploration and Stage 1B planning artifacts only; zero code/test mutations.
  - `@coder` (#14): modified only scoped `open-sse/` (3M, 1D), `src/` (2A, 24M), `tests/` (3A, 7M, 2D), and `[x]` checkboxes in `tasks.md`. Verified byte-for-byte SHA256 parity on all 10 frozen planning files against `reviews/findings-proposal-v1.md:141-150`:
    - `.openspec.yaml` (`2469DCE1...B6`), `design.md` (`A278C8A4...13`), `explorations/2026-12-29-usage-graph-systemone-embeddings-exploration.md` (`CDA39809...3D`), `proposal.md` (`FCCF2EC8...D3`), `specs/laya-provider/spec.md` (`B6253DEB...9D`), `specs/noauth-provider-availability/spec.md` (`53CAFE40...22`), `specs/smart-router/spec.md` (`7040217B...02`), `specs/systemone-dispatch/spec.md` (`A68B39B3...B1`), `specs/systemone-usage-logs/spec.md` (`78509F11...61`), `specs/usage-topology-activity/spec.md` (`0AEB34EF...1F`).
  - `@reviewer` (#11, #16): strictly read-only on all `open-sse/`, `src/`, `tests/`, `tasks.md`, and `specs/`; wrote only `reviews/findings-proposal-v1.md` and `reviews/findings-verify-v1.md`.
  - `@qa` (this run): strictly read-only on all code, tests, specs, and `tasks.md`; wrote only `reviews/findings-qa-v1.md`.
  - **Unified 4-Plane MCP Worker Boundary**: Zero specialist MCP or Honcho calls across all worker turns.
- **§9 Worktree Isolation**:
  - Primary `O:/workspaces/oss/9router`: branch `master`, HEAD `43068de0b66dd8c6d12043bfd7bc62283a254b1a`, `git status --porcelain` **empty** (`Test-Path` primary exploration copy -> `False`).
  - Root `O:/workspaces`: branch `main`, zero files created or modified by this swarm (`O:/workspaces/openspec/changes/usage-graph-activity-laya-retirement-noauth-toggle` absent; `.agents/skills/9router-upstream-sync/SKILL.md` untouched). `M oss/9router` in root `git status` is strictly the pre-existing submodule gitlink delta (`a70349da -> 43068de0`, the prior daily upstream sync merge commit), not a swarm mutation.

### 2.3 Lesson Mandates (`rules/shared/lessons-digest.md`) & Compiled Output Audit

- **Behavioral (Mandates 1–5)** & **Research (Mandates 6–8)**: Grounded in live `file:line` traces (#3, #5); Commander checkpoints honored at Stage 1A (#7) and Stage 1C (#12).
- **Verification (Mandates 9–13)**: Full L4 terminal commands, exact counts, and exit codes executed independently (zero partial substitutes). Apply `10/10` complete prior to Phase 3 readiness.
- **Compiled Output Registry (`openspec-audit`)**: Target repo is `O:/workspaces/oss/9router` (no workspace governance plugins, `openspec/config.yaml`, `SOUL.md`, or `docs/antigravity-hermes-inventory.*` modified). Out-of-repo compiled skill (`O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md`) and KB blueprints are tracked under `W-1` / `I-3` for Phase 5 close-out.

---

## 3. Blast Radius & Full `9ROUTER-INV-1..9` Fork-Invariant Matrix

### 3.1 Critical Blast-Radius Guards

| Target | Expected Invariant | Verification Command & Actual Output | Status |
| :--- | :--- | :--- | :--- |
| `open-sse/handlers/embeddingsCore.js` (`9ROUTER-INV-8`) | Untouched (`0` diff); zero `src/` imports; `proxyAwareFetch` intact | `git diff -- open-sse/handlers/embeddingsCore.js` -> empty; `unit/embeddingsCore.test.js` (`54/54`) + `unit/ollama-local-embeddings.test.js` (`5/5`) + `unit/usage-topology-activity.test.js` (`7/7`) | **PASS** |
| `open-sse/providers/registry/ollama-local.js:156-161` | `laya*` embedding models untouched; zero other `\blaya\b` matches in `open-sse/` + `src/` | `git diff -- open-sse/providers/registry/ollama-local.js` -> empty; `git grep -in "\blaya\b" -- open-sse src` -> **only** lines `156-161` of `ollama-local.js`; Task 1.1 ESM check -> `ok` (`exit 0`) | **PASS** |
| `open-sse/handlers/systemoneCore.js` | Zero `src/` imports; zero hardcoded provider/model literals; `onAttemptStart` DI hook guarded | `Select-String -Path open-sse/handlers/systemoneCore.js -Pattern "^import "` -> only `../utils/`, `../config/`, `../providers/`, `../executors/` imports; `unit/ollaya-systemone-provider.test.js` (`47/47`) | **PASS** |
| `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`) | Completely isolated from disabling `'OpenCode Free'` (`opencode`) | `unit/noauth-provider-dispatch.test.js` (`5/5`) proves both `handleSystemone` and `resolveSmartChoice` succeed via `opencode-zen/jev-1.13-free` (`Authorization: Bearer public`) with `settings.disabledProviders: ["opencode"]` | **PASS** |
| `Dockerfile` (`9ROUTER-INV-5`) | Untouched; BuildKit npm cache mount + `ARG VCS_REF` preserved | `git diff -- Dockerfile` -> empty; inspected `Dockerfile:18,25,44,59,68` (`--mount=type=cache,target=/root/.npm`, `ARG VCS_REF`, `LABEL ...revision="${VCS_REF}"`) | **PASS** |

### 3.2 `9ROUTER-INV-1..9` Verification Coverage

| Invariant | Verification Suites / Checks Executed | Result |
| :--- | :--- | :--- |
| **9ROUTER-INV-1** (Nous Provider & Dynamic Models) | `nous-dynamic-models` (3), `nous-oauth-provider` (3), `nous-refresh-and-example` (2), `nous-suggested-models-route` (4) | **PASS** (`12/12`) |
| **9ROUTER-INV-2** (Antigravity Semantic Identity & Quota) | `antigravity-semantic-identity` (18), `antigravity-semantic-identity-executor` (9), `antigravity-semantic-identity-policy` (2) | **PASS** (`29/29`) |
| **9ROUTER-INV-3** (Trusted API Peer Auth Bypass) | `trusted-api-peer` (6), `dashboard-guard` (26) | **PASS** (`32/32`) |
| **9ROUTER-INV-4** (Non-Streaming Normalization / TTS) | `edgeTts` (3) | **PASS** (`3/3`) |
| **9ROUTER-INV-5** (Dockerfile BuildKit Cache & `VCS_REF`) | `git diff -- Dockerfile` empty + direct line inspection (`:18,25,44,59,68`) | **PASS** |
| **9ROUTER-INV-6** (Claude 5.5 Adaptive Thinking & Quota) | `antigravity-claude-5-5` (15), `antigravity-quota-routing` (18), `claude-opus-5-5` (15) | **PASS** (`48/48`) |
| **9ROUTER-INV-7** (SystemOne Local Provider & Failover — retired `laya` -> `ollaya`) | `ollaya-systemone-provider` (47), `smart-router-noauth` (18), `noauth-provider-dispatch` (5), `usage-topology-activity` (7), `test-systemone-usage-logic.mjs` (`exit 0`) | **PASS** (`77/77` + Node script; Phase 5 `SKILL.md` sync tracked as `W-1`) |
| **9ROUTER-INV-8** (Embeddings Connection Proxy & Relay) | `embeddingsCore.js` untouched + `embeddingsCore` (54), `ollama-local-embeddings` (5) | **PASS** (`59/59`) |
| **9ROUTER-INV-9** (Combo & Fusion `x-model-id` Stamping) | `combo-x-model-id` (5) | **PASS** (`5/5`) |
| **Additional Fork & Feature Regression Suites** | `provider-availability` (6), `providers-status-filter` (10), `cursor-client-version` (1), `combo-smart-router` (28), `combo-empty-failover` (74), `stream-watchdog-phases` (9), `cached-token-usage` (16), `cached-token-e2e` (8) + extra `v1-models-perf-6201` (8), `v1-models-systemone` (2), `models-route-shadow-dedupe` (3) | **PASS** (`165/165`) |

---

## 4. Verification Report — `usage-graph-activity-laya-retirement-noauth-toggle` (M7 Schema)

### Deliverable
- Isolated worktree implementation (`37` tracked modified/deleted files + `5` new source/test files; `+890 / -603` lines) plus OpenSpec change package under `O:/workspaces/.worktrees/wt-9router-usage-graph-noauth/openspec/changes/usage-graph-activity-laya-retirement-noauth-toggle/` implementing:
  1. Usage & Analytics topology graph inclusion (`{"llm", "embedding", "systemone"}` + enabled `noAuth`), real-time SSE `event: activity` tracking for `/v1/systemone`, Smart Router, and `/v1/embeddings`, `MIN_ACTIVITY_FLASH_MS = 500`ms with rapid-burst extension, and visible-only `activeCount`.
  2. Complete retirement of legacy `laya` (`p998`) across registry, failover config, `alias-baseline.json`, tests, and retiring spec `laya-provider` (`retire_capabilities: true`), preserving `ollaya` (`p997`) and `ollama-local` `laya*` models.
  3. Unified deep-module `noAuth` toggle (`providerAvailability.js` + `settings.disabledProviders` + legacy `disabledModels["*"]` read-compat) across dashboard grids, `NoAuthProxyCard`, Usage graph, pickers, `/api/providers`, `/api/v1/models`, `/api/models`, and runtime handlers while isolating `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`).

### Functional Verification (L4)

| # | Command Executed (in `O:/workspaces/.worktrees/wt-9router-usage-graph-noauth`) | Actual Observed Output | Exit |
| :--- | :--- | :--- | :--- |
| 1 | `Push-Location tests; npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 <28 fork-invariant & feature suites>; Pop-Location` | `Test Files 28 passed (28)` / `Tests 417 passed (417)` in `6.16s` | `0` |
| 2 | `Push-Location tests; npx.cmd vitest run --testTimeout=30000 --hookTimeout=30000 unit/v1-models-perf-6201.test.js unit/v1-models-systemone.test.js unit/models-route-shadow-dedupe.test.js; Pop-Location` | `Test Files 3 passed (3)` / `Tests 13 passed (13)` in `2.68s` | `0` |
| 3 | `node.exe tests/__baseline__/verify-alias.mjs` | `Alias resolution byte-for-byte equal (148 tokens).` | `0` |
| 4 | `node.exe tests/__baseline__/verify-providers.mjs` | `PROVIDERS byte-for-byte equal (108 providers).` | `0` |
| 5 | `node.exe tests/__baseline__/verify-oauth-urls.mjs` | `OAuth URLs byte-for-byte equal.` | `0` |
| 6 | `node.exe tests/unit/test-systemone-usage-logic.mjs` | `ALL SYSTEM ONE LOGIC TESTS PASSED!` (incl. SQLite round-trip persistence) | `0` |
| 7 | `node.exe -e "import('./open-sse/providers/registry/index.js').then(...)"` (Task 1.1 ESM check) | `ok` (`laya` absent, `ollaya` present, `ollama-local` `laya` model present) | `0` |
| 8 | `C:/nvm4w/nodejs/openspec.cmd validate usage-graph-activity-laya-retirement-noauth-toggle --strict --json` | `valid: true, issues: [], passed: 1, failed: 0` (`30ms`) | `0` |
| 9 | `C:/nvm4w/nodejs/openspec.cmd status --change usage-graph-activity-laya-retirement-noauth-toggle --json` | `isPlanningComplete: true, isComplete: true` (`4/4` artifacts `done`) | `0` |
| 10 | `O:/workspaces/oss/hermes-agent/.venv/Scripts/python.exe -B -E O:/workspaces/.agents/plugins/hermes-governance/core/proof_validator.py --tasks .../tasks.md --mode enforce --json` | `{"ok": true, "mode": "enforce", "tasks_checked": 0, "findings": []}` | `0` |
| 11 | `git diff --check` | Zero whitespace/conflict marker errors | `0` |

### Corroborating Evidence
- `git -C O:/workspaces/oss/9router status --porcelain`: empty (`master` @ `43068de0b66dd8c6d12043bfd7bc62283a254b1a`).
- `git -C O:/workspaces/.worktrees/wt-9router-usage-graph-noauth diff -- open-sse/handlers/embeddingsCore.js open-sse/providers/registry/ollama-local.js Dockerfile`: empty.
- `git -C O:/workspaces/.worktrees/wt-9router-usage-graph-noauth grep -in "\blaya\b" -- open-sse src`: matches only `open-sse/providers/registry/ollama-local.js:156-161`.
- SHA256 parity verified across all 10 frozen Stage 1B planning files against `reviews/findings-proposal-v1.md`.
- Note on live runtime scope: Docker image build (`docker compose build`) and NUC live deployment are out of scope for Phase 3 QA inside the isolated worktree (executed in Phase 5 cutover via `apply-live-9router-cutover.ps1` only upon Commander approval).

### Spec Compliance
- **6/6 Delta Specs** (`usage-topology-activity`, `noauth-provider-availability`, `laya-provider` `REMOVED` + `retire_capabilities: true`, `smart-router`, `systemone-dispatch`, `systemone-usage-logs`): **PASS**.
- **OpenSpec Lifecycle (`1A -> 1B -> 1C -> Apply 10/10 -> Verify`) & Role Boundaries**: **PASS** (`0` CRITICAL).
- **9Router Fork Invariants (`9ROUTER-INV-1..9`)**: **PASS** (with `W-1` tracking Phase 5 `9router-upstream-sync/SKILL.md` alignment for `9ROUTER-INV-7`).

### Conclusion
✅ **VERIFIED (`Verdict: APPROVED`)** — `CRITICAL: 0 | WARNING: 2 | INFO: 3`. Ready for Commander Phase 4 archive/spec-sync and merge authorization (acknowledging `W-1` Phase 5 `SKILL.md` sync and `W-2` `smart-router-noauth.test.js` `getSettings` mock follow-up).
