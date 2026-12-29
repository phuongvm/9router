Verdict: APPROVED

# Phase 3 Independent 2-Axis Implementation Review — `topology-service-icon-model-flow` (v1)

- **Reviewer**: `reviewer-3` (Hermes Profile: `reviewer`)
- **Date**: 2026-12-30
- **Track / Scope Tier**: `ARCHITECTURE_OPENSPEC_TRACK_A`
- **Worktree**: `O:/workspaces/.worktrees/wt-9router-topology-service-flow` (primary `O:/workspaces/oss/9router` verified clean)
- **Fixed Point**: `git diff` against `HEAD` (`16` modified files + `1` new pure module `serviceKindIcons.js`, `+1428 / -111` lines including `+905` test lines)
- **Specs Audited**: `specs/usage-topology-activity/spec.md`, `design.md`, `tasks.md` (`10/10 [x]`), `locked-visual-spec-topology-service-flow.md`, `9ROUTER-INV-1..9`

---

## Independent Verification Output (L4)

All commands executed read-only inside `O:/workspaces/.worktrees/wt-9router-topology-service-flow`:

| Check | Command | Exit | Exact Output Summary |
| :--- | :--- | :---: | :--- |
| **Vitest Regression Suite (9 suites)** | `npx.cmd vitest run -c tests/vitest.config.js unit/usage-topology-activity.test.js unit/embeddingsCore.test.js unit/ollama-local-embeddings.test.js unit/ollaya-systemone-provider.test.js unit/web-fetch-formats.test.js unit/search-local-endpoint.test.js unit/tts-success-clears-account.test.js unit/stt-multipart-undici.test.js unit/xai-video-handler.test.js` | `0` | `Test Files  9 passed (9)`, `Tests  154 passed (154)`, `Duration  1.73s` |
| **Whitespace & Conflict Markers** | `git diff --check` | `0` | Clean (empty stdout) |
| **8 Protected `open-sse/` Core Files** | `git diff --exit-code -- open-sse/handlers/{embeddingsCore,systemoneCore,fetch/index,search/index,imageGenerationCore,ttsCore,sttCore,videoCore}.js` | `0` | `0 diff` across all 8 protected files |
| **Primary Checkout Isolation** | `git -C O:/workspaces/oss/9router status --short` | `0` | Empty (clean) |
| **OpenSpec Strict Validate** | `C:/nvm4w/nodejs/openspec.cmd validate "topology-service-icon-model-flow" --strict --json` | `0` | `valid: true, passed: 1, failed: 0, issues: []` |
| **Proof Validator (enforce)** | `python.exe -B -E .../proof_validator.py --tasks .../tasks.md --mode enforce --json` | `0` | `ok: true, mode: "enforce", tasks_checked: 0, findings: []` *(0 unchecked pending tasks)* |
| **Change Gate Evaluator** | `evaluate_change_gate(..., 'topology-service-icon-model-flow')` | `0` | `{'allowed': False, 'gate': 'verify_close', 'missing': ['verification_review_missing'], 'proposal_verdict': 'APPROVED', 'task_stats': {'total': 10, 'done': 10}, 'has_explorations': True, 'unsynced_specs': ['usage-topology-activity/spec.md']}` |

---

## Axis 0 — Objective & Simplicity (YAGNI) Fit: **PASS**

- Changes are strictly scoped to the `16` planned files plus `serviceKindIcons.js`. Zero new HTTP routes, zero SQLite schema changes, zero changes to `GRAPH_SERVICE_KINDS`, zero `<foreignObject>`, zero theme-listener JS, and zero edits to any of the 8 protected `open-sse/` core files or primary `O:/workspaces/oss/9router`.

---

## Standards

**Axis Verdict: PASS (0 BLOCKER, 3 NON-BLOCKING Fowler smell / formatting notes)**

1. **Client Bundle & Import Hygiene**: `src/shared/components/UsageStats.js:7` cleanly imports `normalizeServiceKind` from pure client-safe `serviceKindIcons.js` (zero Node/SQLite imports). `open-sse/handlers/chatCore.js:35` imports `detectRequiredCapabilities` from `../services/combo.js` (no circular dependency). `ProviderTopology.js` exports `TopologyEdge` cleanly for unit testing.
2. **Error/Abort Safety**: `try/finally` wrappers in all 6 newly instrumented handlers (`fetch`, `search`, `imageGeneration`, `tts`, `stt`, `videoGeneration`) guard `trackPendingRequest` construction against throw and clear pending handles with `signal?.aborted ? false : attemptFailed`. `tts.js:76` (`handleSingleModelTts`) and `imageGeneration.js:79` (`handleSingleModelImage`) properly thread `signal` from their outer handlers (resolving v1 review finding #1). `stt.js` spans the 401 token-refresh retry under one handle without flickering off.
3. **Timer / Resource Cleanup**: `UsageStats.js` `createActivityFlashController` clears its single expiry timeout on `flush` and `clear()`, and deletes expired keys from both `entries` and `visibleUntil`.

### Fowler Smells & Non-Blocking Standards Notes
- `[NON-BLOCKING HARDENING | Duplicated Code]` **`src/lib/db/repos/usageRepo.js:164-182` vs `src/app/(dashboard)/dashboard/usage/components/serviceKindIcons.js:230-234`**: `CANONICAL_SERVICE_KINDS` and `normalizeServiceKind` appear in both server repo and client icon module. Intentional client/server boundary separation; acceptable as-is, or optionally extract to a shared pure util later.
- `[NON-BLOCKING HARDENING | Duplicated Code]` **`src/sse/handlers/{fetch,search,imageGeneration,tts,stt,videoGeneration}.js`**: The ~10-line `let pending = null; try { ... } catch { pending = null; } try { ... } finally { pending?.finish?.(...); }` scaffold repeats across 11 call sites. Keeping diffs surgical per handler is fine here; a small `withPendingActivity` helper is optional future cleanup.
- `[NON-BLOCKING HARDENING | Formatting]` **`src/sse/handlers/{fetch,search,imageGeneration,tts,videoGeneration}.js`**: Inner `handle*Core({ ... })` option lines kept original indentation inside newly added `try {` blocks (cosmetic only; `git diff --check` passes cleanly).

**Findings (Standards)**: 0 BLOCKER, 3 NON-BLOCKING. Worst issue: minor duplicated `try/finally` tracking scaffold across 6 SSE handlers.

---

## Spec

**Axis Verdict: PASS (0 BLOCKER, 0 drift against delta spec or Commander-locked visual spec)**

1. **Enriched Post-Combo Leaf Tracking (`specs/.../spec.md` ADDED #1)**:
   - `usageRepo.js`: `normalizeServiceKind` maps `"ttm" -> "music"` and empty/unknown -> `"llm"`; `pendingGroups` keys by `[connectionId, model, provider, normalizedKind]`; `trackPendingRequest` preserves legacy 4/5-arg stop fallback (`serviceKind === undefined`); `statsEmitter.emit("activity")` fires on every start and finish; `getActiveProviders()` returns `string[]`; `getActiveActivities()` returns aggregated `{ provider, model, serviceKind, count }[]`. Re-exported via `src/lib/db/index.js` and `src/lib/usageDb.js`.
   - `src/app/api/usage/stream/route.js:1,39`: emits `JSON.stringify(getActiveActivities())` synchronously on `event: activity`.
   - `open-sse/handlers/chatCore.js:50-63,158,380`: `resolveChatServiceKind` runs BEFORE `stripUnsupportedModalities` with exact precedence `modelType === "imageToText"` -> `image` -> `tts` -> `music` -> vision `imageToText` -> `llm`, passed strictly post-combo.
   - `src/sse/handlers/embeddings.js:128` passes `"embedding"`; `src/sse/services/systemoneActivity.js:17` passes `"systemone"`.
   - `src/sse/handlers/fetch.js` (`"webFetch"`, model `"fetch"`), `search.js` (`"webSearch"`, `resolvedProvider.searchViaChat?.defaultModel || "search"` under canonical `providerId`), `imageGeneration.js` (`"image"`, leaf `model`), `tts.js` (`"tts"`, leaf `model` across `noAuth`/`ollama-local`/credentialed), `stt.js` (`"stt"`, leaf `model` across `noAuth`/credentialed+401-retry), `videoGeneration.js` (`"video"`, `model || action || "video"` in `handleVideoCreate` only; `handleVideoGet` untouched).
2. **Readable Flash Hold & Legacy SSE Normalization (`specs/.../spec.md` ADDED #2)**:
   - `UsageStats.js`: `GRAPH_SERVICE_KINDS = new Set(["llm", "embedding", "systemone"])` untouched; `MIN_ACTIVITY_FLASH_MS = 2500`; `normalizeActivityPayload` handles both enriched objects and legacy `string[]`; `createActivityFlashController` holds and extends `visibleUntil = Math.max(prev, now + flashMs)` per `${provider.toLowerCase()}|${serviceKind}|${model}`; passes `activeActivities` and derived `activeProviders` to `MemoProviderTopology`.
3. **Locked Visual Spec & SVG Animation (`specs/.../spec.md` ADDED #3 + `locked-visual-spec-topology-service-flow.md`)**:
   - `serviceKindIcons.js`: `MAX_MODEL_LABEL_LEN = 27` (tail strategy), `MAX_EDGE_PILLS = 3`, `PILL_SCALE = 1.15`, `TRANSIT_DUR_SEC = 1.5`, all 11 locked `16×16` SVG geometries + exact hex palette (`llm #3B82F6`, `embedding #14B8A6`, `systemone #818CF8`, `webFetch #06B6D4`, `webSearch #0EA5E9`, `music/ttm #EC4899`, `image #F59E0B`, `imageToText #A855F7`, `tts #10B981`, `stt #F97316`, `video #EF4444`), `[0, 0.5, 1]s` stagger, `×N` count badge, `+K` overflow badge, `compact-badge` geometry (`height=21, rx=6, innerRx=5, innerInset=0.75, padX=6.5, iconSize=12, iconScale=0.75, iconToTextGap=5, fontSize=11.5, fontWeight=600, strokeWidth=1.5, tintOpacity=0.14, charWidthFactor=0.62, badgeGap=5, subBadgeHeight=16, subBadgeRx=8, subBadgeFontSize=11`).
   - `ProviderTopology.js`: `TopologyEdge` renders pure SVG `FlowCompactBadgeBody` LAST above the full beam (`var(--color-surface)` + `14%` accent tint + `var(--color-text-main)` + drop shadow + `<title>` tooltip), loops `9Router -> ProviderNode` with `<animateMotion dur="1.5s" repeatCount="indefinite" path={edgePath} begin={pill.begin} />` and no `rotate="auto"`; reduced-motion mode emits zero `<animateMotion>` tags and renders one static midpoint badge at `translate(${labelX}, ${labelY}) scale(1.15)`; `buildLayout` keeps `providers` static and computes `activeCount` strictly from rendered nodes.
4. **Invariants (`9ROUTER-INV-1..9`)**:
   - `9ROUTER-INV-8` (`embeddingsCore.js`), `9ROUTER-INV-7` (`systemoneCore.js`), and all 6 media/search/fetch `open-sse/` cores verified `0 diff` via `git diff --exit-code`. *(Phase 5 close-out note carried forward: update `9ROUTER-INV-7` doc text `500ms -> 2500ms` in `O:/workspaces/.agents/skills/9router-upstream-sync/SKILL.md:32`.)*

**Findings (Spec)**: 0 BLOCKER, 0 missing or drifted requirements. Worst issue: none.

---

## Conclusion

All 3 axes pass (`Axis 0: PASS`, `Standards: PASS`, `Spec: PASS`) and all independent L4 verification checks exit `0` (`9/9` suites, `154/154` tests, `0 diff` on 8 protected `open-sse/` cores, clean primary checkout). Handed off to `@qa-2` for Phase 3 QA & Process Compliance verification.

**Final Verdict**: `Verdict: APPROVED`
