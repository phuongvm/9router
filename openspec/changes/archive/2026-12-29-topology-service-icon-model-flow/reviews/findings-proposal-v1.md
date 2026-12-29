Verdict: APPROVED

# Stage 1C Proposal Review — `topology-service-icon-model-flow` (v1)

- **Reviewer**: `reviewer-3` (Hermes Profile: `reviewer`)
- **Date**: 2026-12-29
- **Track / Scope Tier**: `ARCHITECTURE_OPENSPEC_TRACK_A`
- **Target Change**: `O:/workspaces/.worktrees/wt-9router-topology-service-flow/openspec/changes/topology-service-icon-model-flow/`
- **Baseline Canonical Spec**: `openspec/specs/usage-topology-activity/spec.md`
- **Independent Review Basis**: Read-only inspection of all 5 planning artifacts (`.openspec.yaml`, `proposal.md`, `specs/usage-topology-activity/spec.md`, `design.md`, `tasks.md`), exploration artifact (`explorations/2026-12-29-topology-service-icon-model-flow-exploration.md`), live worktree source files, `9router-upstream-sync/SKILL.md`, and independent validator executions.

---

## Independent Verification Output (L4)

Executed in `O:/workspaces/.worktrees/wt-9router-topology-service-flow`:

| Check | Command | Exit | Result |
| :--- | :--- | :---: | :--- |
| **OpenSpec Strict Validate** | `C:/nvm4w/nodejs/openspec.cmd validate "topology-service-icon-model-flow" --strict --json` | `0` | `valid: true`, `passed: 1`, `failed: 0`, `issues: []` (`durationMs: 18`) |
| **Proof Validator (enforce)** | `python.exe -B -E .../proof_validator.py --tasks .../tasks.md --mode enforce --json` | `0` | `ok: true`, `mode: "enforce"`, `tasks_checked: 10`, `findings: []` |
| **Change Gate Evaluator** | `evaluate_change_gate(Path('O:/workspaces/.worktrees/wt-9router-topology-service-flow'), 'topology-service-icon-model-flow')` | `0` | `{'allowed': False, 'gate': 'verify_close', 'change': 'topology-service-icon-model-flow', 'missing': ['tasks_incomplete', 'verification_review_missing'], 'latest_verdict': None, 'proposal_verdict': None, 'verify_verdict': None, 'task_stats': {'total': 10, 'done': 0}, 'has_explorations': True, 'unsynced_specs': ['usage-topology-activity/spec.md']}` (expected pre-apply state) |
| **Worktree Cleanliness** | `git status --short` | `0` | Only `?? openspec/changes/topology-service-icon-model-flow/` and `?? openspec/workspace/explorations/2026-12-29-topology-service-icon-model-flow-exploration.md` (0 app/test edits) |
| **Test File Existence** | `Test-Path` across all 9 Vitest files referenced in `tasks.md` | `0` | `9/9` exist (`True`) |
| **Spec Formatting** | Python regex check on `specs/usage-topology-activity/spec.md` | `0` | `has_hr_divider: False`; all 6 `### Requirement:` summaries `<= 500` chars (`435`, `303`, `403`, `372`, `359`, `439`) |
| **Core Isolation Baseline** | `Select-String` on `embeddingsCore.js` & `systemoneCore.js` | `0` | Zero `src/` or `@/` imports in both files; `systemoneCore.js` has zero provider/model string literals (pre-existing line 5 import `generateSessionId` from `../executors/opencode-zen.js` remains untouched) |

---

## Axis 0 — Objective & Simplicity (YAGNI) Fit: **PASS**

- **Original Commander Objective Alignment**:
  - Static topology node inclusion strictly preserved at `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` (`src/shared/components/UsageStats.js:8`).
  - Active edges animate upright pure-SVG traveling pills carrying service-kind icon (`llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music`/`ttm`, `image`, `imageToText`, `tts`, `stt`, `video`) + exact resolved leaf model name (never combo name), looping repeatedly `9Router -> ProviderNode` (`dur="1.3s" repeatCount="indefinite"`, `MIN_ACTIVITY_FLASH_MS = 1400`).
  - `open-sse/` core isolation preserved (`embeddingsCore.js`, `systemoneCore.js`, `fetch/index.js`, `search/index.js`, `imageGenerationCore.js`, `ttsCore.js`, `sttCore.js`, `videoCore.js` untouched).
- **Zero Scope Creep**: Explicitly avoids creating dead `/v1/audio/music` or `/v1/images/understanding` routes, avoids adding media-only providers to the static graph, avoids DB/REST schema mutations, avoids adding a second SSE event type, and extends the existing `usage-topology-activity` capability and `tests/unit/usage-topology-activity.test.js` harness.

---

## Axis 1 — Governance, Executability & 4-Item Stage 1C Checklist: **PASS**

1. **Validators & Gate Ready**: Both `openspec.cmd validate --strict --json` and `proof_validator.py --mode enforce --json` exited `0` with zero findings; `evaluate_change_gate` reports expected pre-apply state (`has_explorations: True`).
2. **Traceable Exploration Link**: `.openspec.yaml` contains `x-exploration: explorations/2026-12-29-topology-service-icon-model-flow-exploration.md` and the file exists in both the change folder and `openspec/workspace/explorations/`.
3. **Design & Architecture Completeness**: `design.md` includes `## Architecture Updates`, a valid Mermaid `flowchart LR` diagram, KB blast-radius doc IDs (`blueprint-9router-srs`, `blueprint-9router-architecture`, `blueprint-9router-manual`), a 4-module deep-design table, and 3 resolved frontier decisions.
4. **Executable Tasks & Proofs**: All 10 tasks across 4 groups have concrete `Proof:` commands referencing verified on-disk Vitest files (`9/9` exist) and `git diff --check`.
5. **Spec Delta Hygiene**: Zero `---` dividers; all 6 requirement summary paragraphs are `<= 439` chars (`<= 500` limit); all 4 surviving baseline `#### Scenario:` headers are preserved verbatim; the retired `500ms` requirement cleanly uses `## REMOVED Requirements` with `**Reason**` and `**Migration**`.

---

## Axis 2 — Spec Fidelity & `9ROUTER-INV-1..9` Preservation: **PASS**

- **Commander Rules Verified**:
  - Static node set `{"llm", "embedding", "systemone"}` unchanged across `proposal.md`, `specs/`, `design.md`, and `tasks.md`; `RouterNode.activeCount` counts strictly rendered nodes and ignores unconfigured failover and media-only providers.
  - All 11 service kinds (`llm`, `embedding`, `systemone`, `webFetch`, `webSearch`, `music`, `image`, `imageToText`, `tts`, `stt`, `video`) + `"ttm" -> "music"` alias covered across `usageRepo.js`, `chatCore.js`, `src/sse/handlers/*.js`, and `serviceKindIcons.js`.
  - Exact resolved leaf model guarantee enforced strictly post-combo (`webFetch` uses virtual leaf `"fetch"` with zero URL/PII leak; `webSearch` uses `resolvedProvider.searchViaChat?.defaultModel || "search"` under canonical `providerId`; `videoGeneration` tracks `handleVideoCreate` only and omits `handleVideoGet` polls).
  - Traveling pill loops `9Router -> ProviderNode` with `<animateMotion dur="1.3s" repeatCount="indefinite">` without `rotate="auto"`, up to 3 staggered concurrent pills (`0s`, `0.43s`, `0.86s`) + `+K` overflow indicator, and static midpoint pill fallback (`labelX, labelY`, zero `<animateMotion>`) under `prefers-reduced-motion: reduce`.
  - Backward compatibility preserved for `getActiveProviders()` (`string[]`), legacy 4/5-arg `trackPendingRequest` stop calls, and legacy `string[]` SSE `event: activity` payloads.
- **`9ROUTER-INV-1..9` Preservation**:
  - `9ROUTER-INV-1..6, 9`: Zero overlapping files modified.
  - `9ROUTER-INV-8` (`open-sse/handlers/embeddingsCore.js`): Explicitly untouched; activity wrapped in `src/sse/handlers/embeddings.js:126-153` (verified live on disk).
  - `9ROUTER-INV-7` (`open-sse/handlers/systemoneCore.js`, `UsageStats.js`, `ProviderTopology.js`): `systemoneCore.js` untouched; `onAttemptStart` hook (`src/sse/services/systemoneActivity.js:17`) passes `"systemone"`. *Note on `MIN_ACTIVITY_FLASH_MS` text drift in the out-of-repo sync skill recorded as Non-Blocking Finding #2 below.*

---

## Findings

### BLOCKER Findings
*(None — 0 blocker defects.)*

### NON-BLOCKING HARDENING (Actionable Implementation & Close-Out Notes)

1. **`[Severity: Med]` `src/sse/handlers/tts.js:75` & `src/sse/handlers/imageGeneration.js:79` — `request` is not in scope inside `handleSingleModel*` helpers**
   - `design.md` and `tasks.md` Task 2.3 specify `failed = request?.signal?.aborted ? false : attemptFailed` for all 6 newly instrumented handlers.
   - Live check confirms `fetch.js:121`, `search.js:101`, `stt.js`, and `videoGeneration.js:113` already have `request` in scope, **but** `handleSingleModelTts(body, modelStr, responseFormat, language, style, settings)` (`tts.js:75`) and `handleSingleModelImage(body, modelStr, { wantsStream, binaryOutput, preferredConnectionId, apiKey, endpoint, settings } = {})` (`imageGeneration.js:79`) do **not**.
   - **Guidance for Stage 2 (`coder`)**: Thread `signal: request?.signal` (or `request`) from `handleTts` / `handleImageGeneration` into `handleSingleModelTts` / `handleSingleModelImage` to prevent a `ReferenceError: request is not defined` at runtime.

2. **`[Severity: Low]` `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md:32` — `9ROUTER-INV-7` text still cites `MIN_ACTIVITY_FLASH_MS = 500ms`**
   - Raising `MIN_ACTIVITY_FLASH_MS` from `500` to `1400` updates the expected constant referenced inside `9ROUTER-INV-7` in the out-of-repo sync skill.
   - **Guidance for Phase 5 post-archive close-out**: Update `9ROUTER-INV-7` in `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md` from `MIN_ACTIVITY_FLASH_MS = 500ms` to `MIN_ACTIVITY_FLASH_MS = 1400ms` alongside refreshing `blueprint-9router-{srs,architecture,manual}`.

3. **`[Severity: Low]` `open-sse/handlers/chatCore.js` — `resolveChatServiceKind` precedence for `imageGen` models receiving reference images**
   - Current spec/design checks `detectRequiredCapabilities(body).has("vision")` before `isImageGenModel`. An image-editing request sent to an explicit `modelType === "imageGen"` model with an input image would classify as `imageToText` instead of `image`.
   - **Guidance for Stage 2 (`coder`) / optional follow-up**: Confirm whether explicit `modelType === "imageGen"` should precede generic vision input detection (keeping `modelType === "imageToText"` first).

4. **`[Severity: Low]` `tasks.md` Task 4.2 proof checks whitespace only**
   - Task 4.2's `Proof:` (`git -C ... diff --check`) does not mechanically assert zero diff against the 8 protected `open-sse/` core files.
   - **Guidance for Stage 3 (`reviewer`/`qa`)**: Also run `git diff --stat -- open-sse/handlers/embeddingsCore.js open-sse/handlers/systemoneCore.js open-sse/handlers/fetch/index.js open-sse/handlers/search/index.js open-sse/handlers/imageGenerationCore.js open-sse/handlers/ttsCore.js open-sse/handlers/sttCore.js open-sse/handlers/videoCore.js` (expect empty output).

5. **`[Severity: Low]` `tests/unit/usage-topology-activity.test.js:46` — `getBezierPath` stub returns 1-tuple**
   - The existing mock `export const getBezierPath = () => [''];` leaves `labelX` and `labelY` `undefined`. Update it to `['', 0, 0]` when testing Task 3.3's reduced-motion static midpoint pill.

---

## Conclusion

All Stage 1C gates pass with zero blockers. The proposal, delta spec, design, and task breakdown are faithful to Commander-locked invariants, YAGNI-scoped, strictly validated, and ready for Stage 2 implementation.

**Final Verdict**: `Verdict: APPROVED`
