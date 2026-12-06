# Exploration: Antigravity Disabled Accounts Re-enabled and Drained to ~0% Weekly Quota

- **Date**: 2026-11-11
- **Project**: 9Router (`O:/workspaces/oss/9router`, `OPENSPEC_ROOT = openspec/`)
- **Mode**: `/openspec-explore` (defect) + `diagnosing-bugs` Phases 1–3 + `codebase-design`
- **Author**: Agent Coder (Pass A, independent)
- **Code baseline**: local `HEAD 89c698a5`; NUC container label / `ROUTER_VCS_REF` = `295b6cd7`. `git diff --quiet 295b6cd7 HEAD -- src open-sse` → no code diff, and the CRLF-normalised md5 of `antigravity-weekly.js` matches inside the container (`9ffa6b9c…`). Local source is the deployed source.
- **Status**: Root cause isolated. Read-only. No production code changed.

---

## 1. Incident Statement

On 2026-11-10 the Commander disabled two Antigravity OAuth connections, `caden079583@gmail.com` and `phuonglambert81@gmail.com`, while they still had ~10% weekly quota. On 2026-11-11 the dashboard showed both at 0%. 9Router had routed real traffic to them from ~09:04 UTC.

Deployment: Intel NUC `192.168.100.110:20128`, container `9router`, bind mount `/home/ubuntu/volumes/9router → /var/lib/9router`, DB `db/data.sqlite`.

---

## 2. Live Evidence (read-only, gathered 2026-11-11 ~10:00–10:20 UTC)

### 2.1 Connection rows now (`providerConnections`, provider = antigravity)

| id (8) | email | priority | isActive | createdAt | data.testStatus |
|---|---|---|---|---|---|
| `3ef22891` | phuong.ptdev@gmail.com | 1 | 1 | 2026-11-11T02:43:01Z | active |
| `ec37f532` | vmphuongit@gmail.com | 2 | 1 | 2026-11-03T14:47:37Z | active |
| `5c9ab81f` | caden079583@gmail.com | 3 | **1** | 2026-05-30T15:05:34Z | unavailable |
| `3f4f7556` | phuonglambert81@gmail.com | 4 | **1** | **2026-11-11T02:47:59Z** | unavailable |

Backup `/mnt/d/backups/9router/host/9router_backup_20261110_092529.sqlite` shows the earlier state. caden `5c9ab81f` and phuonglambert81 under an **old id `ef27d876`** were `isActive=1`. vmphuongit and the old phuong.ptdev `2e992583` were `isActive=0`. The phuonglambert81 row was **deleted and re-created through OAuth** at 02:47:59Z today (new id `3f4f7556`). Its in-memory quota-cache history and strike history were lost with the old id.

### 2.2 The re-enable moment is a single bulk write

The `[AUTH] antigravity | all N accounts locked` log line prints `N = connections.length`, which is the number of **active** Antigravity rows (`auth.js:74`). Here is when N changed on 2026-11-11:

```
02:10:18 N=2   02:44:22 N=1   02:49:22 N=2   09:05:13 N=4
```

- From 02:49 to 09:04:32, only 2 rows were active. The new `3f4f7556` row stayed **inactive** after its OAuth creation; it has no usage before 09:04.
- The last "all 2 accounts" line is at **09:04:32**. **Both** disabled accounts first appear as `ACC:` at **09:04:33** (caden) and 09:04:54 (phuonglambert81, after caden 503'd). After that, N=4.
- Both rows went from 0 to 1 within about one second. A simultaneous flip like this matches `bulkSetActive()` (`Promise.all` of `PUT /api/providers/:id`). Two hand toggles in the same second are unlikely.
- Among the inspected ordinary UI/API update paths, the direct existing-row activation writer is `PUT /api/providers/[id]` (`route.js:118`), and its callers are dashboard toggles and `bulkSetActive`. DB import/migration (`importDb`, `runMigrationOnce`) and raw upsert flows are separate write paths and were not implicated by the incident evidence. `createProviderConnection` only defaults `true` for **new** rows. **No auto-reconciliation job exists**: `handleEnableAvailable` runs only on a button click.

### 2.3 Traffic and its effect

`usageHistory` rows on the two ids for 2026-11-11, all `status=ok`:

| conn | model | n | first | last |
|---|---|---|---|---|
| 3f4f7556 | gemini-3.8-flash-high | 161 | 09:06:57 | 09:51:12 |
| 3f4f7556 | gemini-3.8-flash-medium | 24 | 09:06:47 | 09:36:28 |
| 3f4f7556 | gemini-4-argon-high / flash-low | 3 / 2 | 09:06:50 | 09:11:59 |
| 5c9ab81f | gemini-3.8-flash-high | 21 | 09:09:34 | 09:12:10 |
| 5c9ab81f | gemini-4-argon-high | 3 | 09:10:48 | 09:15:52 |

- In the brief's window (`09:06:47`–`09:17:27`) my query counts **58 (phuonglambert81) + 24 (caden) = 82** rows, carrying **6.42M + 6.58M input tokens**. The brief says 88. The gap is probably a different window boundary, but I did not reconcile it.
- These were **successful** generations that consumed real weekly quota. They were not wasted retries.
- Upstream also returned 55× 503 `MODEL_CAPACITY_EXHAUSTED` and 15× 429 for these accounts after 09:04.
- The first Gemini 429 → `UPSTREAM_429 … CACHE_BLOCK` for caden came at **09:15:49**. phuonglambert81's Gemini 429s started at **10:00:26**. Before those points the router had no Gemini block for either account.

### 2.4 Live quota payloads, fetched inside the container through the app's own `getAntigravityUsage`

| account | gemini_weekly | gemini_session (5h) | claude_gpt_weekly | claude_gpt_session |
|---|---|---|---|---|
| caden | **0.9496%** (reset 11-14 00:15Z) | 74.26% | 0% | 0% |
| phuonglambert81 | **0.358%** (reset 11-13 23:42Z) | 94.6% | 0% | 0% |

Raw `retrieveUserQuotaSummary` returns the Claude group 5h bucket as `"disabled": true, "remainingFraction": 1` (caden) and `0.99992` (phuonglambert81), with the text *"You have hit your weekly limit, the 5-hour limit does not currently apply"*. Upstream readings are noisy: a second call minutes later returned caden `gemini_weekly` = 0 instead of 0.95%.

---

## 3. Phase 1–2: Tight Red Loop (Minimised, Permanent Source-Backed Probes)

Two permanent, source-backed test suites in `tests/unit/` replace disposable copied-function harnesses:
1. `tests/unit/antigravity-disabled-quota-exhaustion.test.js` (quota normalization, bulk-enable eligibility, routing credential selection, proactive cache warming).
2. `tests/unit/antigravity-disabled-isactive-persistence.test.js` (strict boolean persistence, SQLite round-trip, OAuth identity re-create).

Every assertion exercises real shipped code or real testable seams without duplicating function bodies:
- Imports real modules: `parseWeeklyQuotaSummary` (`open-sse/services/usage/antigravity-weekly.js`), `parseQuotaData`, `calculatePercentage`, `getRemainingPercentage`, `DEPLETED_QUOTA_THRESHOLD` (`src/app/(dashboard)/dashboard/usage/components/ProviderLimits/utils.js`), `getAntigravityQuotaCache`, `getAntigravityModelQuota` (`src/sse/services/antigravityQuota.js`), `getProviderCredentials` (`src/sse/services/auth.js`), `GET /api/usage/[connectionId]` (`src/app/api/usage/[connectionId]/route.js`), `PUT /api/providers/[id]` (`src/app/api/providers/[id]/route.js`), and `models` (`src/models/index.js`).
- Tests bulk-enable eligibility through the real shipped predicate: compiles `isConnectionDepleted` and the `handleEnableAvailable` filter directly from `src/app/(dashboard)/dashboard/usage/components/ProviderLimits/index.js` at execution time with `utils.js` bindings. If the source drifts, compilation fails immediately.
- Real SQLite isolation: persistence tests execute against isolated temporary SQLite databases initialized via `better-sqlite3`, exercising the exact `connectionsRepo` and `PUT` route logic.

Test coverage matrix across the 5 review dimensions:
- **Absent quota entry**: Page loading or fetch error (`quotaData[id]` absent) fails open under current code (`it.fails`).
- **401/403-shaped message payload**: `{ quotas: [], message: "..." }` fails open under current code (`it.fails`).
- **Loaded disabled-session / zero-weekly fixture (`DISABLED_SESSION_ZERO_WEEKLY`)**: Exact live payload where upstream reports 5h bucket as `disabled: true, remainingFraction: 1` alongside weekly `remainingFraction: 0`. Asserts normalization zeroes the session bucket, dashboard renders 0%, `isConnectionDepleted === true`, bulk-enable `eligible === false`, routing resolver treats models as exhausted, and credential selector skips the account.
- **Manually-disabled account with positive quota**: Account parked by Commander at ~10% weekly (`disabledBy: "user"`) is erroneously re-enabled by bulk action under current code (`it.fails`).
- **R2 cold cache & reserve floor routing**: Cold/absent cache allows routing dispatch (fail-permissive on first use to avoid startup lockout; `it`). Successful validated zero-weekly read proactively writes to routing cache (`it.fails`). Routing credential selector pre-filters on `minWeeklyReservePct` floor (`it.fails`). Upstream 401/403 message payload never overwrites known cache (`it`).
- **Strict boolean persistence**: `PUT /api/providers/[id]` and `connToRow` loosely coerce `0`, `"0"`, `"false"`, `null` to `isActive = 1` under current code (`it.fails.each`), whereas strict booleans `true` and `false` persist correctly.
- **R3 delete → re-create tombstone**: Under current code, a user-disabled connection that is deleted and re-created through OAuth with the same stable identity comes back active and loses `disabledBy` (`it.fails`). Truthful Antigravity identity contract: `provider` ("antigravity") + normalized lower-case email (mutable `projectId` ignored, `it.fails`). Antigravity 1:1 identity contract: Antigravity has no workspace/username discriminators, so matching email is strictly 1:1, never ambiguous (`it`). Multi-tenant ambiguity: multi-tenant provider (`codex` with `chatgptAccountId`) with same email but workspace mismatch does not silently inherit (`it`) and is flagged `requiresVerification` for operator review (`it.fails`). Today and after R3, `it(...)` guards hold for: the `disabledBy`/`disabledAt` SQLite round-trip precondition, no-match no-inherit, and a legacy parked row (no intent) not inheriting.

```bash
cd O:/workspaces/oss/9router/tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-quota-exhaustion.test.js unit/antigravity-disabled-isactive-persistence.test.js --reporter=verbose
```

Execution evidence (wall-clock ~2.3s, Tight Red Loop < 5s; re-run 2026-11-11 18:53 ICT after R2 routing policy and R3 Antigravity identity reconciliation):
```
Test Files  2 passed (2)
     Tests  22 passed | 11 expected fail (33)
  Duration  2.28s
```
*Note on test semantics*: `it(...)` asserts invariants that hold today and must keep holding after R1–R5. `it.fails(...)` documents desired target invariants that current defective code violates; Vitest reports them as expected failures (green suite). When R1–R5 fixes land, those assertions turn red until flipped to `it(...)` in the implementation change. Existing baseline suites continue to pass 100%: `antigravity-quota-routing` (18/18), `antigravity-weekly-quota` + `antigravity-weekly-dashboard` (33/33).

---

## 4. Phase 3: Ranked Falsifiable Hypotheses → Verdicts

| # | Hypothesis | Probe | Verdict |
|---|---|---|---|
| **H1** | `handleEnableAvailable()` re-enables disabled accounts because `isConnectionDepleted` **fails open**: it returns `false` when `quotaData[id]` is absent (page still loading, fetch 500) or `quotas: []` (401/403 message). It also ignores manual intent, so ~10% > threshold 5 counts as "available". | `antigravity-disabled-quota-exhaustion.test.js` (R1 tests) + §2.2 one-second dual flip | **CONFIRMED as primary mechanism.** Code path is proven. The trigger is inferred from logs (bulk flip in one second); no audit trail exists to prove who clicked. |
| H1′ (from brief) | The disabled 5h bucket (`remainingFraction: 1`) masks the 0% weekly bucket, so `isConnectionDepleted` returns false. | `antigravity-disabled-quota-exhaustion.test.js` (H1′ tests) | **DISPROVEN.** `antigravity-weekly.js:85-90` forces `remainingFraction = 0` for `disabled` session buckets. In `DISABLED_SESSION_ZERO_WEEKLY`, the `claude_gpt_weekly`, `claude_gpt_session`, `gemini_weekly`, and `gemini_session` rows all normalize to 0%, so `isConnectionDepleted` returns `true` and bulk eligibility is `false`. For the bulk action to re-enable caden, its quota data **must have been missing/unloaded** at click time, pointing back to H1. |
| **H2** | `getProviderCredentials()` pre-filters only on the lazy `antigravityQuotaCache` (filled after a 409/429). It never reads the weekly summary proactively, and there is no reserve floor. | `antigravity-disabled-quota-exhaustion.test.js` (R2 tests) | **CONFIRMED (contributing).** caden was routed until its first Gemini 429 at 09:15:49, and phuonglambert81 until 10:00:26. |
| H3 | OAuth re-create resets state. The new id `3f4f7556` started with empty cache and strike history. | `antigravity-disabled-isactive-persistence.test.js` (H3 + R3 durable tombstone tests) + §2.1 | **CONFIRMED (amplifier, minor).** It did not flip `isActive`: the row stayed inactive until 09:04:33. The delete erased the only intent record (`connectionsRepo.js:279-289`), so nothing could carry intent across the re-create. That requires the durable tombstone in R3. |
| **H4** | Rounding hides sub-1% remaining. | `antigravity-disabled-quota-exhaustion.test.js` (R4 test) | **CONFIRMED (display only).** `utils.js:313` gives `Math.round(0.358)=0` and `Math.round(0.95)=1`. Note: `ProviderLimitCard.js:156` is **dead code** (`rg ProviderLimitCard` finds no import). The live dashboard renders through `QuotaTable → getRemainingPercentage`. |
| **H5** | `connToRow` coerces `isActive` loosely. | `antigravity-disabled-isactive-persistence.test.js` (R5 tests) | **CONFIRMED (latent; not this incident's trigger).** `isActive === false ? 0 : 1` turns `0`, `"0"`, `"false"` and `null` into **active**. `PUT /api/providers/:id` passes `body.isActive` through unvalidated. The dashboard sends booleans, so this did not fire today. `rowToConn` and the `getProviderConnections` filter are correct. |

---

## 5. End-to-End Failure Architecture

```
 2026-11-10 ~13:20Z  Commander disables caden (+ old phuonglambert81 row) at ~10% weekly
 2026-11-11 02:47Z   phuonglambert81 re-created via OAuth -> new id 3f4f7556 (inactive, empty RAM cache)
                                   │
 2026-11-11 09:04:33Z  Usage page, "Turn on Available" ─────────────────────────────┐
                                   │                                                │
     ProviderLimits/index.js       ▼                                                │
     handleEnableAvailable:  filter(!isActive && !isConnectionDepleted(c))          │
                                   │                                                │
     isConnectionDepleted(c):  quotaData[c.id]?.quotas ── missing / [] ──► false ◄──┘ FAIL-OPEN (R1)
                               └─ loaded: any row ≤5% ──► true   (10% manual-disable ⇒ false)
                                   │
     bulkSetActive ─ Promise.all PUT /api/providers/:id {isActive:true} ─► connToRow ─► isActive=1
                                   │                                     (no actor/audit trail)
                                   ▼
     auth.getProviderCredentials(antigravity, model)
        getProviderConnections({isActive:true})  ⇒ 4 rows (N: 2 → 4 at 09:05:13)
        antigravityQuotaCache.get(id)  ── no Gemini entry (lazy) ──► not filtered (R2)
                                   │
                                   ▼
     82 successful gemini requests (13M input tokens) 09:06–09:17 → weekly 10% → 0.36–0.95%
                                   │
     first 429 → handleAntigravityQuotaError → CACHE_BLOCK until weekly reset (09:15:49 / 10:00:26)
                                   │
     Dashboard: getRemainingPercentage → Math.round(0.358) = "0%"   (R4)
```

---

## 6. Deep-Module & Seam Evaluation (`codebase-design`)

| Concern | Today (shallow, scattered) | Deepened interface (authoritative server-side module) |
|---|---|---|
| "Is this account usable?" | Three independent opinions: (a) `isConnectionDepleted`, client-only, component-local, untestable, fails open. (b) `auth.js` lazy cache filter. (c) `getAntigravityModelQuota`, which is sound but only fed after errors. | **One authoritative server-side module**: a new export `getConnectionAvailability` added to the existing production module `src/sse/services/antigravityQuota.js` (already imported by `src/sse/services/auth.js:6` and `src/sse/handlers/chat.js:11`; no relocation, no re-export shim). Signature: `getConnectionAvailability(conn, { model, requestedAt, purpose = "bulk-activate", minReservePct }) → { usable: boolean, reason: "AVAILABLE" \| "AVAILABLE_COLD_PERMISSIVE" \| "QUOTA_EXHAUSTED" \| "USER_DISABLED" \| "QUOTA_UNKNOWN" \| "RATE_LIMITED", resetAt: string \| null, source: "cache" \| "live" \| "strike" \| "cold" }`. Reconciles routing and bulk activation into a coherent contract: (1) Bulk activation (`purpose: "bulk-activate"`) strictly **fails closed**: missing, unvalidated, or error quota returns `usable: false, reason: "QUOTA_UNKNOWN"`. Inactive accounts are never bulk re-enabled without positive proven quota. (2) Routing dispatch (`purpose: "routing"`) in `getProviderCredentials`: If cache entry is fresh and indicates exhaustion (`remainingPercentage <= minReservePct`), the account is skipped (`usable: false, reason: "QUOTA_EXHAUSTED"`). If cache entry is absent or expired (cold cache on startup or expired TTL), routing allows dispatch (`usable: true, reason: "AVAILABLE_COLD_PERMISSIVE"`) — **fail-permissive on first use / cold cache** to prevent catastrophic lockouts of healthy accounts on restart or during upstream quota API downtime — and lazily populates the cache from the response / 409/429 error path or asynchronous `/api/usage` cache warming. |
| Manual vs automatic disable | One bit, `isActive`, conflates Commander intentional park with transient depletion. | Explicit intent model: persist `disabledBy: "user" \| "auto-depleted"` and `disabledAt: string` in connection `data`. Single manual toggles set `disabledBy: "user"`. Automated depletion sets `disabledBy: "auto-depleted"`. Bulk activation strictly skips `disabledBy === "user"`. |
| Bulk enable seam | Client decides using a possibly stale, empty, or error `quotaData` snapshot, then fires N parallel PUT requests. UI duplicates eligibility policy. | **Server-side bulk endpoint**: `POST /api/providers/bulk-activate { ids }`. The server evaluates `getConnectionAvailability` per id and only activates rows that are `usable === true` and `disabledBy !== "user"`. **The UI never duplicates eligibility policy**: it only disables the action button while queries are loading, calls the endpoint, and renders server-provided per-row outcomes and rejection reasons. |
| Proactive quota & cache warming | `antigravityQuotaCache` in `antigravityQuota.js` is lazy (populated only after 409/429 upstream rejections). Drained accounts receive traffic until the first 429. | Managed inside the existing server-side quota module `src/sse/services/antigravityQuota.js` (new export `warmAntigravityQuotaCache`). Successful validated responses from server route `GET /api/usage/[connectionId]` warm `antigravityQuotaCache` as an authoritative side effect. Error payloads (`message`, `quotas: []`) are ignored and never touch the cache. TTL is pinned to upstream `resetAt` (with 30s minimum safety interval). Optional reserve floor (`minWeeklyReservePct`) reserves quota for interactive use by treating accounts at or below that threshold as exhausted during routing. |
| `isActive` persistence | `connToRow`: `=== false ? 0 : 1` loosely coerces non-booleans. `PUT /api/providers/[id]` accepts arbitrary body values. | Strict validation at the API boundary (`PUT /api/providers/[id]` returns HTTP 400 for non-boolean `isActive`), plus defensive falsy normalization in `connToRow` (`0`, `"0"`, `"false"`, `null`, `undefined` all persist as `0` / inactive). |
| Disable intent across delete → re-connect | `deleteProviderConnection` physically removes the only row (`connectionsRepo.js:279-289`). `createProviderConnection` matches only **live** rows, so a re-connect after delete comes back `isActive: true` with no memory of the Commander's park. | **Durable tombstone store outside `providerConnections`**: a `connectionTombstones` table owned by one deep module, `connectionTombstonesRepo.js`. It is written in the delete transaction and only for `disabledBy === "user"`. It is read in the create transaction and only on the new-row branch. Truthful v1 identity model: for Antigravity, stable identity is `provider` ("antigravity") + `lower(trim(email))` (salted SHA-256); `projectId` is mutable across onboarding and excluded from hashing; Antigravity is strictly 1:1 on provider+email (no ambiguity exists). Multi-tenant providers (e.g. Codex with `chatgptAccountId`) include workspace ID in `identityHash`, where `accountHash`-only collision triggers AMBIGUOUS (no inheritance + `requiresVerification: true`). Retention is a 30-day TTL with explicit Purge. Full spec: §7 R3. |
| Percent display | `Math.round()` in `getRemainingPercentage` collapses 0.358% to 0% and 0.95% to 1%; dead `ProviderLimitCard`. | Precise formatting: render one decimal when `0 < pct < 1` (e.g. `0.4%`, `0.9%`). Dead `ProviderLimitCard.js` is isolated as dead code and left for separate cleanup. |

**Deletion test**: Deleting client-side `isConnectionDepleted` and the `auth.js` inline cache filter in favor of `getConnectionAvailability` concentrates quota and eligibility policy into a single deep module. Callers (routing and bulk activation) get high leverage from a simple interface; the UI becomes a purely presentational adapter with zero business-rule duplication.

---

## 7. Resolutions (R1 through R5)

All five resolutions are specified below with ownership, invariants, failure modes, and regression proofs.

### R1: Server-Side Authoritative Availability & Fail-Closed Bulk Activation
- **Purpose and causal defect addressed**: Eliminates H1 (primary root cause: client-side fail-open where missing or error quota payloads and positive manual quotas trigger unintended re-activation of depleted and user-disabled accounts).
- **Owning module/seam**:
  * Authoritative server module: `getConnectionAvailability`, a **new export added to the existing production module `src/sse/services/antigravityQuota.js`**. That module already owns `antigravityQuotaCache`, `getAntigravityQuotaCache`, `getAntigravityModelQuota`, strikes, and `handleAntigravityQuotaError`, and is already imported by `src/sse/services/auth.js:6` and `src/sse/handlers/chat.js:11`. No module relocation and no re-export shim are introduced, so no existing import migrates. The only new import edges are `src/app/api/providers/bulk-activate/route.js` (R1) and `src/app/api/usage/[connectionId]/route.js` (R2) importing from `@/sse/services/antigravityQuota.js`; `auth.js` extends its existing import.
  * Management API seam: `POST /api/providers/bulk-activate` in `src/app/api/providers/bulk-activate/route.js`.
  * Dashboard consumer: `src/app/(dashboard)/dashboard/usage/components/ProviderLimits/index.js` (UI only disables button during loading; does not duplicate eligibility policy).
- **Invariant**: An account is eligible for bulk re-enable if and only if `conn.isActive === false`, `conn.disabledBy !== "user"`, and `getConnectionAvailability(conn, { purpose: "bulk-activate" }).usable === true`. For `purpose: "bulk-activate"`, missing, expired, error, or unvalidated quota state strictly returns `usable: false` (`QUOTA_UNKNOWN`). This fail-closed rule applies only to *re-activating inactive rows*; the routing purpose for already-active rows is specified in R2.
- **Failure behavior**: Ineligible connections are skipped; the endpoint returns HTTP 200 with `{ activated: string[], skipped: Array<{ id: string, reason: "QUOTA_EXHAUSTED" | "QUOTA_UNKNOWN" | "USER_DISABLED" }> }`. The UI displays skipped reasons without altering server state.
- **Regression proof commands**:
  ```bash
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-quota-exhaustion.test.js -t "R1 bulk-enable eligibility"
  ```
- **Non-goals / compatibility effects**: Individual manual activation via `PUT /api/providers/:id { isActive: true }` remains an unrestricted operator override. Existing single-account toggles are preserved.

### R2: Proactive Quota Cache Warming & Routing Reserve Floor
- **Purpose and causal defect addressed**: Eliminates H2 (contributing cause: lazy-only cache in `auth.js` allowed 82 requests to drain caden and phuonglambert81 before the first 429). The causal fix is that the drained state becomes **known before dispatch** (proactive warming + reserve floor), not that unknown state blocks dispatch.
- **Owning module/seam**:
  * Server-side quota module: the existing production module `src/sse/services/antigravityQuota.js`. Existing exports reused: `getAntigravityQuotaCache` (`:197`), `getAntigravityModelQuota` (`:75`), `refreshAntigravityQuota` (`:206`), `handleAntigravityQuotaError` (`:262`). New exports added in the same module: `warmAntigravityQuotaCache` and `getConnectionAvailability(conn, { purpose: "routing", model, minReservePct })`.
  * Server usage endpoint: `src/app/api/usage/[connectionId]/route.js` (GET handler side effect).
  * Routing credential selector: `src/sse/services/auth.js` (`getProviderCredentials`), which consumes `getConnectionAvailability` with `purpose: "routing"` in place of today's inline cache filter.
- **Normative routing policy** (single contract; §6, R2, Q4 and the R2 tests all state this exactly):

  | Cache state for `(connectionId, model family)` | Routing decision | `reason` / `source` |
  |---|---|---|
  | Fresh entry, `remainingPercentage <= 0` before `resetAt` | **Skip** (`usable: false`) | `QUOTA_EXHAUSTED` / `cache` |
  | Fresh entry, `remainingPercentage <= minWeeklyReservePct` (when configured > 0) | **Skip** (`usable: false`) | `QUOTA_EXHAUSTED` / `cache` |
  | Fresh entry above the floor | Dispatch (`usable: true`) | `AVAILABLE` / `cache` |
  | Active strike block | **Skip** | `RATE_LIMITED` / `strike` |
  | **Absent** (cold start, new connection id, never warmed) or **expired** (past `resetAt`/TTL) | **Dispatch** (`usable: true`) — fail-permissive | `AVAILABLE_COLD_PERMISSIVE` / `cold` |

  * Rationale for fail-permissive cold routing: the quota cache is in-memory and empty after every restart, and the upstream quota API is noisy and can be unreachable (§2.4). Fail-closed routing would lock out every healthy active account on restart or during a quota-API outage, which is a full outage worse than the incident. Unknown state on an *already-active* row therefore dispatches; unknown state on an *inactive* row never re-activates it (R1, fail-closed).
  * Cold dispatch is self-healing: the cache is populated (a) asynchronously by the next validated `GET /api/usage/[connectionId]` read and (b) by the existing 409/429 path (`handleAntigravityQuotaError` → `refreshAntigravityQuota`). Neither adds a blocking network call to the chat critical path.
- **Invariant**: (1) Successful, validated responses from `GET /api/usage/[connectionId]` warm `antigravityQuotaCache` as an authoritative side effect. (2) Error payloads (`message`, `quotas: []`/`{}`) are ignored and never overwrite known cache. (3) A fresh cache entry at or below `max(0, providerStrategies.antigravity.minWeeklyReservePct)` (default 0) is skipped before upstream dispatch. (4) An absent or expired cache entry never blocks routing.
- **Failure behavior**: If the usage read fails or upstream is unreachable, cache entries remain unchanged (no speculative eviction). Entries expire at upstream `resetAt` (or after configurable TTL, default 180s). Expired or absent entries return `AVAILABLE_COLD_PERMISSIVE`, so routing dispatches and the cache is lazily re-populated from the response/error path or the next warm-up. If every active account is fresh-exhausted, `getProviderCredentials` returns today's `allRateLimited` payload with the earliest `resetAt`.
- **Regression proof commands**:
  ```bash
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-quota-exhaustion.test.js -t "R2 /api/usage → routing quota cache warming"
  ```
  * `it` (holds today and after R2): validated payload returned unchanged; 401/403 message payload never overwrites known cache; **cold/absent cache allows routing dispatch** (fail-permissive first use).
  * `it.fails` (target today): a successful zero-weekly `/api/usage` read writes the routing cache so the account is skipped before any 429; a fresh entry at/below `minWeeklyReservePct` is skipped by the credential selector.
  * The H1′ block also holds `it`: a fresh zero-weekly cache entry is skipped by the credential selector today.
- **Non-goals / compatibility effects**: Does not add blocking network calls to the chat request critical path; cache warming is purely asynchronous/side-effect-driven from usage polling. `minWeeklyReservePct` defaults to 0 (backward-compatible). No persistent quota cache is introduced in v1, so the cold-permissive window after restart is bounded by the first `/api/usage` poll or first 409/429.

### R3: Durable Disable-Intent Tombstones for Delete → OAuth Re-Connect
- **Purpose and causal defect addressed**: Addresses H3 (incident amplifier). Deleting and re-creating `phuonglambert81@gmail.com` produced a new connection id and lost both the RAM quota/strike history and the disable intent. **Why live-row matching cannot fix this**: `deleteProviderConnection` (`connectionsRepo.js:279-289`) runs `DELETE FROM providerConnections WHERE id = ?`. That removes the only record of the identity and its intent. `createProviderConnection` (`connectionsRepo.js:157-193`) matches identity only against **live** rows, so after a delete nothing is left to match. R3 therefore needs a **durable store outside `providerConnections`**. That store is written atomically at delete time and read atomically at create time.
- **Owning module/seam** (one deep module; callers see two verbs):
  * New repo `src/lib/db/repos/connectionTombstonesRepo.js` with an internal interface: `recordTombstoneInTx(db, conn)`, `resolveTombstoneInTx(db, identity) → { kind: "MATCH" | "AMBIGUOUS" | "NONE", tombstone? }`, `purgeTombstones({ provider?, identityHash?, expiredBefore? })`, `listTombstones()`. Identity hashing, TTL, and ambiguity rules live **only** here.
  * Callers inside `connectionsRepo.js`. `deleteProviderConnection` and `deleteProviderConnectionsByProvider` call `recordTombstoneInTx` inside their existing transaction. `createProviderConnection` calls `resolveTombstoneInTx` inside its existing transaction, but **only on the new-row branch** (no live `existing` match). The live re-login path is unchanged.
  * Schema: `src/lib/db/schema.js`, an additive `TABLES.connectionTombstones` entry auto-created by `syncSchemaFromTables` (`migrate.js:79`). Bump `SCHEMA_VERSION` 2 → 3 so `migrate.js` takes its pre-change safety backup.
  * Management API: `GET /api/providers/tombstones` returns hashes and metadata only. `DELETE /api/providers/tombstones/[id]` purges one tombstone. `DELETE /api/providers/[id]?purge=true` deletes the connection without recording intent and also purges matching tombstones.
  * Dashboard: a provider-connection warning banner (see failure behavior below).
- **Storage**: a dedicated table. The `settings` row is rejected as the store: it is a single-row JSON blob (`settings.id CHECK (id = 1)`), it would grow without bounds, every write would rewrite the whole blob, and it has no index for lookup.
  ```text
  connectionTombstones(
    id            TEXT PRIMARY KEY,      -- uuid
    provider      TEXT NOT NULL,
    identityHash  TEXT NOT NULL,         -- full stable identity (exact-match key)
    accountHash   TEXT NOT NULL,         -- provider + email only (ambiguity detector)
    disabledBy    TEXT NOT NULL,         -- "user" (only value written in v1)
    disabledAt    TEXT NOT NULL,         -- copied from the deleted row
    deletedAt     TEXT NOT NULL,
    expiresAt     TEXT NOT NULL,         -- deletedAt + TTL
    consumedAt    TEXT,                  -- set when inherited; kept for audit until expiry
    meta          TEXT NOT NULL          -- JSON: { v: 1, sourceConnectionId, authType, consumedBy? }
  )
  INDEX (provider, identityHash), INDEX (provider, accountHash), INDEX (expiresAt)
  ```
- **Stable identity (truthful v1 boundary) and PII minimization**:
  * **What Antigravity OAuth actually provides**: `mapTokens` in `src/lib/oauth/providers/antigravity.js:109-116` emits only `accessToken`, `refreshToken`, `expiresIn`, `scope`, `email` (Google `userinfo.email`) and `projectId` (`cloudaicompanionProject`). It emits **no** `providerSpecificData`, so there is no `username` and no `chatgptAccountId` for Antigravity. (Those fields come from other providers: `chatgptAccountId` from Codex, `codex.js:59-63`; `username` from GitLab/Kimchi/GLM.)
  * **Identity is defined per provider by one function inside `connectionTombstonesRepo.js`**, `identityTupleFor(conn)`:

    | Provider | Identity tuple (`identityHash`) | Account tuple (`accountHash`) | AMBIGUOUS reachable? |
    |---|---|---|---|
    | `antigravity` | `("antigravity", lower(trim(email)))` | same tuple | **No**: strictly 1:1 on provider + email |
    | `codex` (multi-workspace) | `("codex", lower(trim(email)), chatgptAccountId)` | `("codex", lower(trim(email)))` | Yes: same email, different workspace |
    | other OAuth providers that carry `providerSpecificData.username` | `(provider, lower(trim(email)), username)` | `(provider, lower(trim(email)))` | Yes: same email, different username |

  * For `antigravity`, `identityTupleFor` reads **only** `provider` and `email`. Any `providerSpecificData` sub-identifier on an Antigravity row (for example from a manual DB import) is ignored, so the Antigravity tombstone identity can never be split by a synthetic field.
  * `projectId` is **deliberately excluded** for every provider. Antigravity re-onboarding can return a different `cloudaicompanionProject` (`oauth/providers/antigravity.js:70`), and `tokenRefresh.js:139-141` rewrites `projectId` after refresh, so it is mutable state, not identity. Including it would make the incident's re-connect fail to match.
  * `identityHash = SHA-256(salt ‖ "tombstone-v1" ‖ 0x00-joined identity tuple)`. `accountHash` is computed the same way over the account tuple. For Antigravity the two hashes are equal by construction.
  * **Relationship to live-row dedupe**: `createProviderConnection` (`connectionsRepo.js:158-190`) compares `c.email !== data.email` **case-sensitively** and, with no `username`/`chatgptAccountId` on either side, falls through to `return true`, so for Antigravity live dedupe is also provider + email. The tombstone comparison is deliberately slightly broader (lower-cased, trimmed). Google `userinfo.email` is returned canonical lower-case in practice, so the two agree for real Antigravity grants; a case-variant re-connect that the live path would treat as new is still caught by the tombstone, which is the fail-closed direction.
  * **Collision risk, stated explicitly**:
    * Antigravity: one Google account has exactly one primary email, so provider + email is 1:1 and there is no ambiguity case. Residual risks: (a) a recycled Google address owned by a new person within the 30-day TTL would inherit `isActive:false` (fail-closed and visible through the inherited-row banner; the operator re-enables individually); (b) a Google primary-email change or a different alias (`googlemail.com` vs `gmail.com`, dot variants) yields NONE (no inheritance), because v1 does not normalise aliases.
    * Multi-tenant providers (Codex): one email can own several ChatGPT workspaces, so an email-only match is genuinely ambiguous. That is the only reason the AMBIGUOUS branch exists.
  * `salt` is a random 32-byte per-install value stored in `_meta.connectionTombstoneSalt`, created on first use.
  * Retained data: no email, name, token, or projectId is stored. `meta` holds only the source connection id and authType. Hashing a low-entropy email is pseudonymisation, not anonymisation; the per-install salt blocks precomputed dictionaries across installs.
  * Salt and data travel together: `_meta` is included in DB backups (`backup.js` excludes only `requestDetails`), so restored tombstones still resolve.
- **Write rule**:
  * A tombstone is written **only** when the deleted row has `disabledBy === "user"`, `authType === "oauth"`, and a non-empty email. The `disabledBy` field comes from R1's intent model, so R3 depends on R1 persisting it.
  * `auto-depleted` rows and legacy rows that have `isActive=0` but no intent get no tombstone. Quota resets make depletion stale, and silently inheriting an unknown intent would be a guess.
  * Every delete path writes tombstones: the UI `DELETE`, the web-login duplicate replacement (`web-login/route.js:79`), and the provider bulk delete. Each write happens in the same transaction as the row delete.
  * `?purge=true` is the only way to delete without leaving a tombstone.
- **Read rule (resolution), in the create transaction**:
  1. Run the opportunistic cleanup first: `DELETE … WHERE expiresAt < now`.
  2. **MATCH**: one or more unexpired, unconsumed tombstones have the same `(provider, identityHash)`. The new row is inserted with `isActive: false`, `disabledBy: "user"`, the original `disabledAt`, and `data.inheritedFrom = { tombstoneId, at }`. Multiple exact matches all encode the same intent, so the newest `disabledAt` is used, which is deterministic and fail-closed. Matched tombstones get `consumedAt` set.
     * Tombstone intent beats a caller-supplied `isActive: true` on OAuth/import create paths. The only way to re-enable is the operator's individual `PUT /api/providers/[id] { isActive: true }`, which also clears `disabledBy`.
  3. **AMBIGUOUS** (multi-tenant providers only; unreachable for `antigravity` because its `identityHash === accountHash`): no `identityHash` match, but at least one live tombstone has the same `(provider, accountHash)`. This means the same email arrived with a different workspace (`chatgptAccountId`) or username, so the account may or may not be the same one.
     * State is **not** inherited, and the row keeps the brand-new default.
     * The row gets `data.requiresVerification = true` and `data.verificationReason = "TOMBSTONE_AMBIGUOUS"`. The tombstone stays unconsumed.
  4. **NONE**: today's behavior is unchanged (new rows default to `isActive: true`).
- **Operator warning banner**:
  * Inherited rows show: "Re-connected account was previously disabled by you on `<disabledAt>`; kept disabled." The banner offers Enable (individual PUT) and Dismiss actions.
  * Ambiguous rows show: "This account may match one you deleted while disabled; verify before enabling."
  * Acknowledgement uses a new boolean PUT field, `acknowledgeVerification: true`, which clears `requiresVerification`. The field is strictly validated, consistent with R5.
- **Lifecycle**:
  * Retention TTL is **30 days** from `deletedAt`. It can be set through `settings.connectionTombstoneTtlDays`, clamped to 1–365.
  * Consumed tombstones are kept until expiry as an audit trail.
  * Purge triggers: an explicit Purge action (single tombstone, or connection delete with `?purge=true`), a TTL sweep at startup after `migrate`, and the opportunistic sweep on every record/resolve call. The sweeps are indexed on `expiresAt`, so no new scheduler or cron is needed.
  * Kill switch: `settings.connectionTombstonesEnabled` (default `true`). Setting it to `false` stops both writes and lookups without a schema change.
- **Migration and rollback**:
  * The change is additive (a new table plus a `SCHEMA_VERSION` bump that triggers the automatic pre-change backup), and there is no backfill.
  * Rows deleted before deploy (for example the incident's `ef27d876`) cannot be tombstoned retroactively; recovering those requires a manual restore from backup and is out of scope.
  * Rollback to older code is safe because the old code never reads the table, so it stays inert. Re-upgrading resumes with the existing tombstones.
  * Restoring a pre-R3 backup has no table; `syncSchemaFromTables` recreates it empty.
  * A `DROP TABLE connectionTombstones` is a safe manual reset.
- **Invariant**: If a connection whose persisted `disabledBy` is `"user"` is deleted (not purged), and an OAuth re-create with the same normalised stable identity happens within the TTL, the new row persists `isActive: false`, `disabledBy: "user"`, and the original `disabledAt`, and it is excluded from `getProviderConnections({ isActive: true })`. For `antigravity` the stable identity is exactly `provider + lower(trim(email))`; `projectId` differences and email case never defeat the match, and the result is MATCH or NONE, never AMBIGUOUS. A different identity never inherits. On multi-tenant providers, an email-only collision with a workspace/username mismatch never inherits silently and is flagged `requiresVerification: true`.
- **Failure behavior**:
  * Ambiguous or no-match lookups never inherit (see the read rule above).
  * If the tombstone lookup throws, for example because the table is missing during a partial migration, the create transaction **rolls back** and returns 500. A user-disabled account is never silently re-activated, which follows the same fail-closed rule as R1. With `connectionTombstonesEnabled: false`, today's behavior applies.
- **Regression proof commands**:
  ```bash
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-isactive-persistence.test.js -t "R3 durable tombstone"
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-isactive-persistence.test.js -t "H3 / R3 OAuth re-create after delete"
  ```
  * Test fixtures use the truthful Antigravity payload (`provider`, `authType: "oauth"`, `email`, `accessToken`, `projectId`; no `providerSpecificData`). The ambiguity cases use a real multi-tenant shape: `codex` with `providerSpecificData.chatgptAccountId`.
  * `it.fails` (target today): "user-disabled → delete → OAuth re-create with matching Antigravity identity inherits isActive:false + disabledBy:'user'" (different `projectId` and email case) and "ambiguous: multi-tenant provider (e.g. codex) with same email but workspace mismatch is flagged requiresVerification".
  * `it` (must hold today and after R3): the `disabledBy`/`disabledAt` SQLite round-trip precondition; no-match does not inherit; Antigravity 1:1 contract (same email re-create is never flagged `requiresVerification`); codex workspace mismatch does not silently inherit; a legacy parked row without intent does not inherit; live-row re-login stays parked.
  * Before flipping the `it.fails` cases, confirm with a temporary `it` copy that each fails on the intended assertion rather than on setup. Re-checked on 2026-11-11 after the fixture change: the Antigravity case fails at `expect(recreated.isActive).toBe(false)` (received `true`), and the codex case fails at `requiresVerification` (received `undefined`).
- **Non-goals / compatibility effects**:
  * No merging across providers or differing workspace/username identities.
  * No tombstones for apikey or access_token connections.
  * No retroactive recovery of rows deleted before the deploy.
  * RAM quota/strike history is not carried across ids. R2's proactive warming repopulates it on the first `/api/usage` read.
  * Brand-new unique accounts still default to `isActive: true`.

### R4: Sub-1% Precision in Dashboard Quota Display
- **Purpose and causal defect addressed**: Addresses H4 (display-only defect: `Math.round()` caused 0.358% to display as "0%" and 0.95% to display as "1%").
- **Owning module/seam**:
  * Display normalization: `src/app/(dashboard)/dashboard/usage/components/ProviderLimits/utils.js` (`getRemainingPercentage`).
  * Component renderer: `src/app/(dashboard)/dashboard/usage/components/ProviderLimits/QuotaTable.js`.
- **Invariant**: Any non-zero remaining percentage strictly below 1% (`0 < pct < 1`) formats with one decimal place (e.g. `0.4%`, `0.9%`). Exact 0% formats as `0%`. Values ≥ 1% format as integer rounded percentages.
- **Failure behavior**: Sub-1% quota is never rendered as `0%`, eliminating false-depleted visual confusion while real quota remains.
- **Regression proof commands**:
  ```bash
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-quota-exhaustion.test.js -t "R4 sub-1% display rounding"
  ```
- **Non-goals / compatibility effects**: Purely presentational; does not alter underlying numerical comparison logic or backend quota accounting.

### R5: Strict Boolean Validation on Connection Updates and Safe Falsy Persistence
- **Purpose and causal defect addressed**: Addresses H5 (latent defect: `connToRow: isActive === false ? 0 : 1` coerces `0`, `"0"`, `"false"`, `null` to `1` / active; `PUT /api/providers/[id]` does not enforce boolean type).
- **Owning module/seam**:
  * API validation: `src/app/api/providers/[id]/route.js` (PUT handler).
  * DB mapper: `src/lib/db/repos/connectionsRepo.js` (`connToRow`).
- **Invariant**: `PUT /api/providers/[id]` requires `isActive`, when present, to satisfy `typeof isActive === "boolean"`. `connToRow` safely treats all falsy representations (`false`, `0`, `"0"`, `"false"`, `null`, `undefined`) as `0` (inactive) unless strictly truthy (`=== true` or `=== 1`).
- **Failure behavior**: Non-boolean inputs to `PUT /api/providers/[id]` reject immediately with HTTP 400 `{"error": "isActive must be a boolean"}` without mutating the database.
- **Regression proof commands**:
  ```bash
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-isactive-persistence.test.js -t "R5 strict boolean isActive persistence"
  ```
- **Non-goals / compatibility effects**: Fully backward-compatible for all conforming clients passing standard JSON booleans (`true`/`false`).

---

## 8. Frontier Questions (Explore Exit Gate)

1. Should a **user-disabled** account ever be re-enabled by "Turn on Available"? ➡️ **No.** Only `auto-depleted` rows qualify. User-disabled accounts require an explicit individual toggle.
2. When quota data is unknown, should bulk enable skip the row or block the whole action? ➡️ **Skip the row** and return a per-row `QUOTA_UNKNOWN` reason. The UI displays skipped accounts without failing the entire batch.
3. Should an OAuth re-login inherit the disabled state? ➡️ **Yes.**
   - **Live row**: the existing `createProviderConnection` dedupe already updates the same row, which stays parked.
   - **After a delete**: inheritance goes through the durable `connectionTombstones` store (§7 R3), keyed on a salted SHA-256 of the per-provider stable identity, never on projectId. For **Antigravity** that identity is `provider` ("antigravity") + `lower(trim(email))`, because Antigravity OAuth supplies only `email` and a mutable `projectId`. Multi-tenant providers add their real sub-identifier (Codex `chatgptAccountId`, or `username` where the provider supplies one). It is written only for `disabledBy: "user"` and has a 30-day TTL with explicit Purge.
   - **Ambiguous or colliding candidates** (multi-tenant providers only; Antigravity is 1:1 on provider + email): never inherit silently. The new row gets `requiresVerification: true` and an operator warning banner.
4. How should successful server `/api/usage` reads warm routing quota state, including stale/unknown behavior and reserve semantics? ➡️ **Responsibility belongs to the existing server-side quota module `src/sse/services/antigravityQuota.js` (new exports `warmAntigravityQuotaCache` and `getConnectionAvailability`; see §7 R1/R2).** Server `/api/usage` routes warm `antigravityQuotaCache` as a side effect only upon validated 200 responses. TTL is anchored to upstream `resetAt` (with minimum 30s safety window). Routing (`purpose: "routing"`) follows the R2 table exactly: a **fresh** entry at or below `minWeeklyReservePct` (default 0; e.g. 5% guards interactive reserve) is skipped; an **absent or expired** entry (cold start, expired TTL, quota API down) is **dispatched fail-permissive** (`AVAILABLE_COLD_PERMISSIVE`) and the cache is filled lazily from the 409/429 path or the next warm-up. Unknown state is fail-closed only for bulk re-activation of inactive rows (R1).
5. Immediate ops action: caden and phuonglambert81 are still `isActive=1` at ~0.4–0.95% weekly (resets 11-13 23:42Z / 11-14 00:15Z). ➡️ The Commander should toggle both off individually now. Do **not** use bulk.

---

## 9. Hygiene & Reproduction Record

- Permanent regression probe test files were authored and retained in `tests/unit/`:
  - `tests/unit/antigravity-disabled-quota-exhaustion.test.js` (quota normalization, H1′ disproof, R1 fail-closed bulk eligibility, R2 proactive warming + cold-cache fail-permissive routing + reserve floor, R4 sub-1% display).
  - `tests/unit/antigravity-disabled-isactive-persistence.test.js` (R5 strict boolean validation and persistence, H3/R3 live-row re-login, R3 durable tombstone delete → re-create: Antigravity provider+email match / no-match / Antigravity 1:1 never ambiguous / codex workspace ambiguity).
- Both suites execute in ~2.3s wall-clock time (< 5s Tight Red Loop):
  ```bash
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-disabled-quota-exhaustion.test.js unit/antigravity-disabled-isactive-persistence.test.js --reporter=verbose
  ```
  Result: 2 test files, 22 passing invariants, 11 expected failures (`it.fails` documenting target defects) across 33 tests, exit 0.
- Baseline suites verified 100% clean:
  ```bash
  cd tests && npx vitest run -c vitest.config.js unit/antigravity-quota-routing.test.js unit/antigravity-weekly-quota.test.js unit/antigravity-weekly-dashboard.test.js
  ```
  Result: 3 files, 51 passed.
- Live DB reads used `sqlite3` SELECTs only. Container probes called upstream quota read endpoints with the stored tokens, which were never printed. No writes went to the NUC.
- Key inspection commands:
  - `ssh intel_nuc 'sqlite3 … "SELECT … FROM providerConnections WHERE provider=\"antigravity\""'`
  - `docker logs --since 2026-11-11T00:00:00Z 9router | grep "\[AUTH\] antigravity | all"`
  - `docker exec 9router node --input-type=module -e "import {getAntigravityUsage} …"`
