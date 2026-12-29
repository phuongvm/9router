# Stage 1C Proposal Review — `usage-graph-activity-laya-retirement-noauth-toggle` (v1)

Verdict: APPROVED

- **Review Date**: 2026-12-29
- **Reviewer**: `@reviewer` (Hermes Profile: `reviewer`, independent read-only audit)
- **Track / Scope Tier**: Track A — `Approved-Scope-Tier: ARCHITECTURE_OPENSPEC_TRACK_A`
- **Target Package**: `O:/workspaces/.worktrees/wt-9router-usage-graph-noauth/openspec/changes/usage-graph-activity-laya-retirement-noauth-toggle/`
- **Frozen Package Ref**: `v1` (`SHA256=af671f0c23f81fa7790a95808ff6858e352ca3081daf92d74ff6b8efe888696a`; individual on-disk file hashes recorded below)
- **Worktree HEAD**: `43068de0b66dd8c6d12043bfd7bc62283a254b1a`
- **BLOCKER Count**: `0`
- **NON-BLOCKING HARDENING Count**: `7`

---

## Original Commander Objective Check

1. Show & animate Embedding + System One decision providers on the Usage & Analytics topology graph (`500ms` flash hold, visible static nodes only).
2. Remove retired `'Laya System One (Local GPU)'` (`laya`, `p998`) while preserving `ollaya` (`p997`) and `ollama-local` `laya*` embedding models.
3. Add enable/disable toggle (`settings.disabledProviders` + `providerAvailability.js`) across visible `noAuth` providers (`OpenCode Free`, `Ollaya`, media/web `noAuth`) in UI, Usage graph, pickers, `/v1/models`, and runtime while keeping `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`) intact.

---

## Axis 0 — Objective & Simplicity / YAGNI Fit

**Result: PASS (0 `BLOCKER`s)**

- Every delta spec (`usage-topology-activity`, `noauth-provider-availability`, `laya-provider`, `smart-router`, `systemone-dispatch`, `systemone-usage-logs`), design decision, and leaf task traces directly to the three Commander objectives above.
- Zero `SCOPE_DRIFT`: no speculative platform subsystems, no unrequested database schema migrations, no out-of-repo edits bundled into this change (external `9router-upstream-sync/SKILL.md` and `docker-compose/laya-service-deployment` are cleanly deferred to `## Workflow follow-up`).
- **Deep-Module Assessment (`codebase-design`)**: `src/shared/utils/providerAvailability.js` passes the Deletion Test — removing it spills canonical ID resolution, `settings.disabledProviders` checks, and legacy `disabledModels["*"]` wildcard compatibility across 12+ client/server call sites.
- **Boundary Preservation**: `open-sse/handlers/embeddingsCore.js` remains untouched (`9ROUTER-INV-8`), and `open-sse/handlers/systemoneCore.js` uses DI callback `onAttemptStart` preserving zero `src/` imports and zero provider/model literals.

---

## Axis 1 — Governance, Executability & 4-Item Stage 1C Security/Ordering Checklist

**Result: PASS (0 `BLOCKER`s)**

### Governance & Executability Checks
- `.openspec.yaml` declares `schema: spec-driven`, `created: 2026-12-29`, strict unquoted YAML boolean `retire_capabilities: true`, and `x-exploration: explorations/2026-12-29-usage-graph-systemone-embeddings-exploration.md`.
- Zero `---` horizontal rule separators between requirements in delta specs.
- `tasks.md` contains 10 dependency-ordered leaf tasks across 4 groups (`1.1-1.3`, `2.1-2.4`, `3.1-3.2`, `4.1`), each with a single-line deterministic `Proof:`.
- Verified Task 1.1 ESM import check runs cleanly in live worktree (`isArray: true hasLaya: true hasOllaya: true ollamaLocalLaya: true`).
- Both worktree (`O:/workspaces/.worktrees/wt-9router-usage-graph-noauth`) and primary checkout (`O:/workspaces/oss/9router`) have zero unauthorized source/test edits (`git status --short`).
- Baseline verifier scripts referenced by Tasks 1.2 and 4.1 (`verify-alias.mjs`, `verify-providers.mjs`, `verify-oauth-urls.mjs`) all exist on disk (`True`, `True`, `True`).

### 4-Item Stage 1C Security / Ordering Checklist
| # | Check | Status | Evidence |
| :--- | :--- | :--- | :--- |
| 1 | **Hook / lifecycle ordering** | **PASS** | `onAttemptStart` runs strictly before `fetch(attemptUrl)` with returned finish callback in `finally` (guarded against callback throws; `failed = false` on success or caller abort). `embeddings.js` wraps `handleEmbeddingsCore` in `try/finally`. `isProviderDisabled` guards run only on direct requests before upstream dispatch (`auth.js:80`, `systemone.js:176`, `systemoneRouter.js:71`, media `noAuth` handlers), never inside `handleSystemoneCore` failover hops. |
| 2 | **CIDR / firewall** | **PASS (N/A)** | No CIDR, firewall, ACL, or port-binding changes anywhere in `proposal.md`, `design.md`, `specs/`, or `tasks.md`. |
| 3 | **No `sudo` traps** | **PASS** | Zero `sudo`, privilege escalation, or host-daemon restart commands in any task or proof command. |
| 4 | **Secret-free `argv`** | **PASS** | All `Proof:` commands invoke read-only `node.exe`, `npx.cmd vitest run`, or `git diff --check` with zero credentials/tokens in `argv`. `PATCH /api/settings` preserves `PROTECTED_SETTING_KEYS = ["password", "mitmSudoEncrypted"]` stripping (`src/app/api/settings/route.js:15,82`). |

---

## Axis 2 — Spec Fidelity vs Live Source, Baseline Scenario Headers & `retire_capabilities: true`

**Result: PASS (0 `BLOCKER`s)**

### 6-Condition `retire_capabilities: true` Verification (`openspec/specs/laya-provider/spec.md`)
| # | Condition | Status | Evidence |
| :--- | :--- | :--- | :--- |
| 1 | Delta `REMOVED` empties all requirements | **PASS** | All 4 canonical requirements listed under `## REMOVED Requirements`: `Laya Provider Registration in 9Router`, `Laya Model Resolution`, `Automated Fallback to Cloud Jev`, `Unauthenticated Local LAN Dispatch`. |
| 2 | `## Purpose` well-formed | **PASS** | Canonical lines 3–4 contain valid `## Purpose` heading and body. |
| 3 | Spec non-empty before sync | **PASS** | Canonical spec has 34 lines and 4 requirements. |
| 4 | No extra top-level `##` sections outside `Purpose`/`Requirements` | **PASS** | Canonical spec contains only `## Purpose` and `## Requirements`. |
| 5 | Strict YAML boolean `retire_capabilities: true` in `.openspec.yaml` | **PASS** | Line 3 of `.openspec.yaml` is unquoted boolean `retire_capabilities: true`. |
| 6 | Resolves inside `openspec/specs/` without symlink escape | **PASS** | `Get-Item` confirmed `Directory` (`laya-provider`) and `Archive` (`spec.md`), empty `LinkType`. |

### Surviving Baseline Scenario Headers (`MODIFIED` Deltas)
- `specs/smart-router/spec.md`: Preserves `Dispatching router choice to Ollaya` and `Opening System One Router Model modal` verbatim; adds `Skipping disabled noAuth router provider cleanly`. **PASS**.
- `specs/systemone-dispatch/spec.md`: Preserves all 16 surviving scenario headers across the 4 `MODIFIED` requirements character-for-character (including `Direct OpenRouter and Laya requests retain independent behavior`, with `laya` cleanly removed from body); adds `Attempt Lifecycle Activity Callback Hook`. **PASS**.
- `specs/systemone-usage-logs/spec.md`: Preserves all 4 scenario headers under `Comprehensive Usage and Detail Persistence` verbatim. **PASS**.

### Live Source Cross-Check (Worktree `43068de0b66dd8c6d12043bfd7bc62283a254b1a`)
- **`laya` blast radius** (`rg -i "\blaya\b" src open-sse tests`): Every matched code, baseline, and test file is accurately accounted for in `design.md` and `tasks.md`:
  - Remove: `open-sse/providers/registry/laya.js`, `open-sse/providers/registry/index.js:143,301` (`p998`), `open-sse/config/systemoneConfig.js:48,73-79`, `src/sse/handlers/systemone.js:174` comment, `tests/__baseline__/alias-baseline.json:230,372` (re-snapshot), `tests/unit/laya-systemone-provider.test.js`, `tests/unit/verify-laya-provider.mjs`.
  - Update: `tests/unit/ollaya-systemone-provider.test.js:72-74,93,120-125` (keeping `"laya"` in line `186` static-literal ban), `tests/unit/smart-router-noauth.test.js:51-58`, `tests/unit/test-systemone-usage-logic.mjs:34-40,58-59,90-92`.
  - Preserve: `open-sse/providers/registry/ollaya.js` (`p997`), `open-sse/providers/registry/ollama-local.js:156-161` (`laya*` embedding models).
- **Provider ID & Hop 2 safety**: `open-sse/providers/registry/opencode.js:2,14` (`id: "opencode"`, `category: "free"`, `noAuth: true`) is completely distinct from `open-sse/providers/registry/opencode-zen.js:4,22` (`id: "opencode-zen"`, `category: "apikey"`, non-`noAuth`). `SYSTEMONE_FAILOVER.ollaya.hops[1]` (`systemoneConfig.js:65-70`) omits `requiresCredentials` and passes inline `{ accessToken: "public" }`, so `systemoneCore.js:183,210` never calls `resolveCredentials` or `auth.js`.
- **Graph & activity seams**: `UsageStats.js:8-12,293,356-373,439-444` (`isLLMProvider`, `MIN_ACTIVITY_FLASH_MS = 120`, `FREE_PROVIDERS` filter, `visibleUntil` burst bug), `ProviderTopology.js:330` (`activeCount: activeSet.size`), `systemoneCore.js:114-122,161-163`, and `embeddings.js:126-143` all match proposal/design verbatim.
- **UI & catalog toggle seams**: `providers/page.js:156-225,581-615`, `providers/utils.js:10-27`, `NoAuthProxyCard.js:16-60`, `media-providers/[kind]/page.js:36-37,76`, `media-providers/web/page.js:30-31,69`, `ModelSelectModal.js:168-194`, `selectableModels.js:225-255`, `api/providers/route.js:77-81`, `api/models/route.js:16-19`, `api/v1/models/route.js:465-470,495-503`, `v1-models-perf-6201.test.js:125`, `providers-status-filter.test.js:35-39`, and all 6 media `noAuth` handler paths (`tts.js:81`, `stt.js:77`, `search.js:140`, `fetch.js:145`, `imageGeneration.js:90`, `videoGeneration.js:140`) match live source verbatim.

---

## Independent Proof Outputs (Dual Mode)

Command executed:
```powershell
Push-Location O:/workspaces/.worktrees/wt-9router-usage-graph-noauth; C:/nvm4w/nodejs/openspec.cmd validate usage-graph-activity-laya-retirement-noauth-toggle --strict --json; $osExit = $LASTEXITCODE; Pop-Location; Write-Output "OPENSPEC_EXIT=$osExit"; O:/workspaces/oss/hermes-agent/.venv/Scripts/python.exe -B -E O:/workspaces/.agents/plugins/hermes-governance/core/proof_validator.py --tasks O:/workspaces/.worktrees/wt-9router-usage-graph-noauth/openspec/changes/usage-graph-activity-laya-retirement-noauth-toggle/tasks.md --mode enforce --json; Write-Output "PROOF_VAL_EXIT=$LASTEXITCODE"
```

Raw output:
```json
{
  "items": [
    {
      "id": "usage-graph-activity-laya-retirement-noauth-toggle",
      "type": "change",
      "valid": true,
      "issues": [],
      "durationMs": 33
    }
  ],
  "summary": {
    "totals": {
      "items": 1,
      "passed": 1,
      "failed": 0
    },
    "byType": {
      "change": {
        "items": 1,
        "passed": 1,
        "failed": 0
      }
    }
  },
  "version": "1.0",
  "root": {
    "path": "O:\\workspaces\\.worktrees\\wt-9router-usage-graph-noauth",
    "source": "nearest"
  }
}
```
`OPENSPEC_EXIT=0`

```json
{
  "ok": true,
  "mode": "enforce",
  "tasks_checked": 10,
  "findings": []
}
```
`PROOF_VAL_EXIT=0`

### Per-File SHA256 Snapshot (On-Disk Package)
Composite digest formula for `af671f0c...88696a` was not supplied in the brief; individual file hashes verified directly via `Get-FileHash -Algorithm SHA256` (sorted full path order):
1. `2469DCE1C629D42486E3ED36FBEEB96D88E51ACD0DC359DC88A979720B670AB6` — `.openspec.yaml`
2. `A278C8A4A0A23288A0F613C71C93A40E535A2B313B9B574F51D2C39CC0522F13` — `design.md`
3. `CDA398097DEEFFCCB1DFCFFB5E78F5BFA810EC3EFACA2AA789211780F66A7F3D` — `explorations/2026-12-29-usage-graph-systemone-embeddings-exploration.md`
4. `FCCF2EC89B6FB1829DCE5D2AFEE4AC105E225AE4452E44B3F60B2B2BC34BC4D3` — `proposal.md`
5. `B6253DEB6122424B9D5333CC3A01C4ED98A26C9423E5E95D15FCA4EE70183A9D` — `specs/laya-provider/spec.md`
6. `53CAFE4014D4C48F5C941E14562015A987D2215A01EB1DBF92342679C4D4D922` — `specs/noauth-provider-availability/spec.md`
7. `7040217BB4A27ADB6264ABFA9D7CDA03614D90BDB4AF7787C576FB83EF76C802` — `specs/smart-router/spec.md`
8. `A68B39B32F285F34AB6886C3F016EC1C13BDE9BBBF7BF15E8E9E9B81566C39B1` — `specs/systemone-dispatch/spec.md`
9. `78509F1163300FB55227F8175B9E3251D67A789E62A90B8D2F9CDEFAC40EE561` — `specs/systemone-usage-logs/spec.md`
10. `0AEB34EF90AAAEA37577154D3CD8D58C74BADB6FE286E1FE5B9A8B2B5C54011F` — `specs/usage-topology-activity/spec.md`
11. `33930CD7D7D7632AF2BFE41BA8BFD7B041AEA4AF11A2004722E9696441EFB167` — `tasks.md`

---

## Findings Partition

### `BLOCKER`
None.

### `NON-BLOCKING HARDENING` (Advisory Only — Implementation Notes)
1. **`src/app/api/providers/route.js:77-81` — Dual return branch**: `GET /api/providers` returns JSON on two branches (`?include=models` with `liveModels`, and default without). Include additive `disabledProviders` on **both** branches during Task 2.1.
2. **`openspec/specs/systemone-usage-logs/spec.md:12` — Untouched canonical scenario wording**: `Usage Token Normalization in Core Handler` still carries `#### Scenario: Normalizing token usage from Laya provider` (untouched by delta; tests generic `input_tokens`/`output_tokens`). Non-functional prose cleanup candidate for a future pass.
3. **`specs/systemone-dispatch/spec.md:103` — Preserved scenario header**: `Direct OpenRouter and Laya requests retain independent behavior` intentionally retains the verbatim baseline header to satisfy OpenSpec delta-merge compatibility while its body removes retired `laya` behavior.
4. **Runtime `disabledModels["*"]` fallback**: Hot runtime paths (`auth.js`, `systemone.js`, `systemoneRouter.js`) check `settings.disabledProviders` only (zero extra SQLite read for `disabledModels`). All spec scenarios use `settings.disabledProviders`; legacy `disabledModels["*"]` compatibility is covered on read in `providerAvailability.js` and catalog/UI paths.
5. **Task 1.1 `node.exe` ESM warning**: `node.exe -e "import('./open-sse/providers/registry/index.js')..."` prints `MODULE_TYPELESS_PACKAGE_JSON` warning to stderr while exiting `0` cleanly.
6. **Implementation guardrails**: Preserve `"laya"` inside `tests/unit/ollaya-systemone-provider.test.js:186` static-literal ban and keep error responses uniform across the 6 media `noAuth` handlers in Task 2.4.
7. **Post-archive skill sync**: Execute the `## Workflow follow-up` update to `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` promptly after merge so daily upstream sync checks do not reference deleted `laya` test files.

---

## Conclusion

- **Axis 0**: PASS (0 blockers)
- **Axis 1**: PASS (0 blockers; 4/4 Stage 1C security/ordering checks pass)
- **Axis 2**: PASS (0 blockers; 6/6 `retire_capabilities: true` conditions pass; surviving scenario headers verbatim; live source cross-verified)
- **Dual Proof Gate**: `OPENSPEC_EXIT=0`, `PROOF_VAL_EXIT=0`
- **Verdict**: `Verdict: APPROVED` — Ready for Commander Stage 1C gate sign-off and Phase 2 implementation.
