# Antigravity Suspension: 9Router Customization Forensics

## Current disposition — R3 documentary approval and proposal authorization

This disposition supersedes the historical pending-review/handoff wording retained below; it does not revise the reviewed technical analysis. Commander authorized R3 after the circuit-breaker and subsequently authorized recording its results and proceeding to `/openspec-propose`, not implementation.

- **Standards R3: APPROVED** (`deleg_5b86b7d9`, task 0): STD-01 closed; STD-02/03 closed without regression.
- **Spec/Evidence R3: APPROVED** (`deleg_5b86b7d9`, task 1): S-01 through S-06 closed; no blocking findings. The Spec review's extra Standards assessment is not counted as a third review axis.
- **Exact reviewed snapshot:** 410 lines, 73,140 bytes, SHA-256 `5edd7e4664411fed06dddb3571265756819ae30c9ef19a74690f1e9e5fa1779f`. Both reviewers and the coordinator verified this snapshot unchanged. This receipt addition changes the document hash; the R3 verdicts apply to the identified pre-receipt snapshot, not an unreviewed future revision.
- **Coverage:** 63/63 changed paths and 164/164 hunks at the fixed historical comparison; no missing paths, extra paths, or hunk-count mismatches. Material source-path corrections include the separate connection-validation/refresh/re-probe route. Historical deployment and incident causality remain unproven.
- **Review evidence:** `O:/workspaces/_config/agent4070/hermes/cache/delegation/live/deleg_5b86b7d9/task-0.log` (Standards) and `task-1.log` in the same directory (Spec/Evidence).
- **Independence limitation:** effective response-model/provider identity and cross-model independence remain UNVERIFIED. Documentary verdicts are recorded, not promoted into verified cross-model approval.
- **Procedural deviation:** Spec reviewer reported that shell quoting briefly created an untracked `Value` file, then removed it. Coordinator confirmed `unexpected_Value_file_present=False`, the original Git-status baseline, unchanged reviewed-document hash and HEAD `bf7d89ca717e0f0c49c454801cc28a0c55e38060`; the transient no-write-boundary violation is not concealed.
- **Non-blocking source observation:** reviewer reported a duplicate `nous` configuration key in pinned `src/app/api/providers/[id]/test/testUtils.js:151-181`. This is unrelated to Antigravity S-06; no cleanup is included in the proposed retry work.
- **Next phase:** proposal/design/delta-spec/task authoring in an isolated worktree, retaining this document as the canonical exploration. Configurable zero-retry and separate non-inference request controls remain unimplemented. No production change, live Google test, account/cron re-enablement, commit, push or implementation approval follows from this receipt.

## Scope and evidence boundary

This is a read-only exploration, not a finding of Google's internal detection logic. The incident screenshot shows the official Antigravity IDE reporting service disabled for a terms violation; it does not disclose the precise trigger, HTTP response body, or Google decision record. The investigation and this document remediation made no application configuration, credential, schedule, or production-code changes. Separately, an earlier Commander-directed containment operation paused 24 agent4070 default-profile schedules; subsequent list readback showed them paused. In-flight cancellation was not completed, and other profiles and nodes were not inventoried. No Google inference, quota, or token-refresh request was made during this investigation or remediation.

Google's [Antigravity Additional Terms §6](https://antigravity.google/terms) explicitly identifies third-party access with Antigravity OAuth as a breach and a potential basis for suspension. [Google's FAQ](https://antigravity.google/docs/faq) recommends a Google AI Studio or Gemini Enterprise API key for third-party agents. This is direct policy evidence, not proof of the precise reason assigned to this account.

## Pinned baseline and provenance

- Fixed historical fork baseline: `bf7d89ca717e0f0c49c454801cc28a0c55e38060`; it is not asserted to be the current HEAD.
- Fixed historical upstream baseline: `1855aa44473e88feac9d3f131b9c0c5fc9706b68`; it was not fetched and is not asserted to be the latest remote state.
- NUC running container `9router`: `status=running`, image `sha256:9e05a3e5e5f393c4fb3e8a3d6aea9cb13afd1d94991fcf040660b1338591f75f`, OCI revision label `bf7d89ca717e0f0c49c454801cc28a0c55e38060` from the earlier `docker inspect`. A label is provenance metadata, not independent proof of every image file. Three source files were subsequently compared after line-ending normalization, as recorded below; the rest of the image was not verified.
- Local repository contained pre-existing modified `openspec/workspace/sessions/agent_share.md` and untracked `.archify/`, a previous exploration, and two tests. These were not changed.
- Historical first-pass snapshot: OpenSpec listed `gemini-stream-stall-and-reasoning-timeout-resilience` as in progress (12/14 tasks). Its artifacts were subsequently read for the timing/stream assessment below; separate approval of that change is not implied.

## Follow-up: per-connection and scheduler metadata

A subsequent NUC read-only aggregate of `usageHistory`, grouped by `substr(connectionId,1,8)` since 2026-11-09, returned seven historical connection IDs. ID `3f4f7556` had 1,632 recorded rows, first `2026-11-11T09:06:47.478Z`, last `2026-11-14T09:13:22.543Z`; other IDs ranged from 2,232 to 13,713 rows. These are stored usage records, not necessarily unique upstream attempts. The prior November 11 exploration associates this ID with the affected account, but this follow-up did not independently verify the mapping, a ToS response, or a precise suspension time. No email or tokens were queried.

The NUC container reports `StartedAt=2026-11-13T03:28:07.118117201Z`, image `sha256:9e05a3e5e5f393c4fb3e8a3d6aea9cb13afd1d94991fcf040660b1338591f75f`, revision label `bf7d89ca717e0f0c49c454801cc28a0c55e38060`. A fresh read-only query again found five inactive Antigravity connections (`[(0, 5)]`). After the separate Commander-directed containment pause, agent4070 default-profile scheduler list readback showed 24 jobs, all `enabled=false` and `state=paused`; this does not show completed cancellation of in-flight runs or cover other profiles and fleet nodes.

## Current connection containment (read-only snapshot)

A SQLite read-only URI query on the NUC database returned `select provider,isActive,count(*) from providerConnections where provider='antigravity' group by provider,isActive` → `[('antigravity', 0, 5)]` (exit 0). At the time of that query all five stored Antigravity connection rows were inactive. This does not prove no in-flight requests, other data stores/providers, or other routers are active; no credentials were read and no writes were made.

## Incident evidence

The fork semantic identity change originated at commit `8ce2f24c355978c68a16a7631c0978a4ed74b40e` dated 2026-08-26, not an immediately preceding November change. Pinned fork `bf7d89ca717e0f0c49c454801cc28a0c55e38060` contains the sanitizer import and invocation in `open-sse/executors/antigravity.js` (`git show <fixed-fork>:open-sse/executors/antigravity.js`, lines 11 and 311). The separate historical three-file image comparison used the then-local checkout after CRLF-to-LF normalization; it does not establish current HEAD or whole-image parity.

**Historical first-pass limitation (superseded for fixed-diff coverage):** at this point no independent review had returned and the exhaustive source review was incomplete. The later pinned-diff pass inspected 63/63 changed paths and 164/164 hunks; that does not establish every transitive runtime path, historical effect, or incident cause. Current review status is stated once in the Review-status and completion boundary section.

## Additional runtime corroboration

The running container and local checkout match for three inspected source files after normalizing local CRLF to LF. `docker exec 9router sha256sum` and Python `hashlib.sha256(path.read_bytes().replace(b'\r\n', b'\n'))` produced:

| Path | SHA-256 |
|---|---|
| `open-sse/executors/antigravity.js` | `448aa60fbabfc9d7fa0bff9fd01b4c3a856dd2bd55d338e9e5e4ef8f20a7165e` |
| `open-sse/utils/antigravitySemanticIdentity.js` | `10463a9329fb5044f1816b2758ec980087891ddfc5258a8ea57cce534ae08682` |
| `open-sse/config/antigravityCompatibility.js` | `67093027e876884e81cd41fd010a0731bbdd527f77f8ad8b75dd6b244c4780a5` |

This establishes parity for these three files only, not the entire image or the source used at the incident time.

Read-only SQLite `SELECT substr(timestamp,1,10),status,count(*) FROM usageHistory WHERE provider='antigravity' AND timestamp >= '2026-11-09' GROUP BY 1,2 ORDER BY 1,2` returned `ok` records by UTC date: Nov 9: 10645; Nov 10: 7286; Nov 11: 7758; Nov 12: 5633; Nov 13: 3260; Nov 14: 1488. Antigravity stored usage spans `2026-05-28T13:47:34.055Z` through `2026-11-14T09:13:22.543Z`, 674367 rows. These are stored rows, not validated unique upstream requests, and are aggregated across connections. They do not establish a causal threshold or account attribution. No credentials were queried.

## Incident evidence (continued)

- `cronjob_manage list` before pausing showed a Gemini-pinned cron last error `HTTP 503: [antigravity/gemini-3.8-flash-low] [403]: HTTP 403 (reset after 1m 48s)` and an unpinned cron error `No active credentials for provider: antigravity`. This proves those scheduler error strings, not which Google account produced the 403 or the Google error reason.
- NUC read-only `docker logs --since 2026-11-14T00:00:00Z 9router`, processed without printing raw lines, returned 44,753 total lines, of which 3,328 contained both `antigravity` (case-insensitive) and `403`; a second text classification counted 1,106 also containing `locked` and 2,222 other matching lines. These are **log-line counts**, not request counts, account counts, distinct incidents, or proof of ToS reason; unrelated occurrences within the same line can match. The command found no lines containing the exact `TOS_VIOLATION` or `This service has been disabled` phrases in this interval. Timestamp extraction failed; no per-minute rate or chronology was established.
- Existing untracked `2026-11-11-antigravity-disabled-accounts-quota-exhaustion-exploration.md:12-60` reports routing activity after two accounts were re-enabled and counts 82 successful rows in a chosen window. This is a prior investigation's report, not independently re-queried here. It explicitly says the bulk action trigger was inferred rather than audited. It does not establish a causal link to suspension.

## Fork customization inventory and assessment

Comparison: the fixed historical range `1855aa44473e88feac9d3f131b9c0c5fc9706b68...bf7d89ca717e0f0c49c454801cc28a0c55e38060`; paths below are working-tree paths. Earlier `upstream/master...HEAD` commands were historical reconnaissance, not reproducible current commands. This comparison assesses the cumulative delta at those two commits, not every historic commit or changes later reverted.

| Area | Observed change | Potential relevance and limitation |
|---|---|---|
| Semantic identity | `open-sse/config/antigravityCompatibility.js:1-10`, `open-sse/utils/antigravitySemanticIdentity.js`, `open-sse/executors/antigravity.js`: rewrite exact Hermes and Claude SDK system-prompt strings. Executor calls sanitizer before its existing branding rewrite. | Changes upstream-visible text **if** a request contains the exact string and reaches that branch. Its use in the incident and effect on Google's detection are unproven. Hiding or tweaking identity does not make third-party OAuth compliant. |
| Stream timeout | `open-sse/providers/registry/antigravity.js`: provider `stallTimeoutMs: 600000`; `open-sse/config/runtimeConfig.js`, `open-sse/utils/streamHandler.js`: first-byte and inter-chunk interpretation. | Changes wait/abort timing; may change client behavior or retry timing depending on caller. No actual increase in requests was demonstrated. |
| Empty stream failover | `open-sse/services/emptyFailover.js`, `combo.js`, `translator/schema/streamEvents.js`: reasoning is treated as progress and commits the stream rather than treating it as empty. | Source indicates a reasoning-only stream can be committed rather than failing over; not evidence of a retry storm. Real incident-specific triggering and traffic effect were not measured. |
| Smart routing | `open-sse/services/combo.js`: capability partitions, candidate ordering and sticky choice changes. | Can alter which configured model is selected; actual deployed combo settings and account usage were not inspected. No claim of actual traffic change. |
| Request entry/access | `src/sse/handlers/chat.js` calls `shouldEnforceApiKey`, and passes abort signals; `src/sse/services/trustedApiPeer.js` is fork-added. | Trusted-peer authentication may affect who can access the router; no evidence that an unauthorized peer used it. Abort propagation does not establish Google-side enforcement. |
| Capabilities | `open-sse/providers/capabilities.js` sets `thinkingCanDisable:false` on Sonnet 5.5 variants relative to pinned upstream. | May affect those models' request behavior when dispatched; no evidence this applies to screenshot's Gemini request or caused a ban. |
| OAuth refresh and proxy | `open-sse/services/tokenRefresh.js` diff changes Nous registration/comment ordering, not Antigravity refresh; `tokenRefresh/providers.js` adds whitespace. `open-sse/utils/proxyFetch.js` avoids overwriting a mocked fetch. | These exact diff hunks do not demonstrate a change to Antigravity OAuth refresh semantics in normal runtime. Other historical changes outside cumulative diff remain unassessed. |
| Other cumulative files | Diff names include Laya/Ollaya, Nous, media handlers, provider UIs, usage accounting, OAuth UI, model filters and other routing modules. | Later 63-row ledger reads every changed file/hunk at the fixed range; not every transitive runtime route or historical deployment was traced. An indirect incident link is not established. |

### Follow-up diff trace: provider catalog and registration

Historical first-pass `git diff upstream/master...HEAD` inspected `open-sse/handlers/embeddingProviders/index.js`, `open-sse/providers/registry/index.js`, `src/app/(dashboard)/dashboard/providers/[id]/page.js`, `src/app/api/providers/suggested-models/route.js`, and `src/lib/oauth/providers/index.js`; the subsequent full ledger uses fixed refs. The embedding adapter addition and OAuth/registry deduplication target Nous, with Laya/Ollaya registry additions; no direct Antigravity executor change was present in those hunks. The provider detail page also has generic model-ID normalization feeding model test, alias, disable, capability and thinking actions; a selected Antigravity model can therefore reach ordinary chat execution via `/api/models/test` (see row #35), but use during this incident is unproven. The suggested-models route adds configured-fetcher validation for all providers, while token refresh in the added branch is Nous-specific. This first-pass statement that remaining diff files were unreviewed is superseded by the complete 63/164 fixed-diff ledger, not by exhaustive runtime tracing.

### Follow-up diff trace: trusted-peer ingress

The pinned 63-file diff includes `src/dashboardGuard.js`, `src/sse/services/trustedApiPeer.js`, and the embeddings, fetch, imageGeneration, search, stt, and tts handlers. Those six handlers replace `settings.requireApiKey` with `shouldEnforceApiKey(settings, request)`. The helper reads `x-9r-real-ip` and checks configured `TRUSTED_API_CIDRS`; dashboard guard also accepts the helper's trusted result. `custom-server.js:49-72` strips incoming `x-9r-real-ip` and replaces it from the socket, but for loopback peers accepts `x-real-ip` or the first `x-forwarded-for` value; the latter requires a trusted local reverse-proxy boundary. The helper does not itself check the separate peer-token proof used by `src/lib/auth/trustedPeer.js`. NUC `docker inspect` reports configured command `["node","custom-server.js"]` through `/entrypoint.sh`, but a filtered `docker top` probe found neither string, so actual running-wrapper proof is inconclusive. These changes may affect which callers reach routing, not the Google outbound payload directly. **Security boundary requiring further verification:** the helper itself trusts an HTTP header; its safety depends on the actual ingress stripping caller-supplied `x-9r-real-ip` and setting it from an authenticated transport peer. This inspection did not establish that deployment property or unauthorized use; it is not evidence of the suspension cause. `src/sse/handlers/chat.js` and `src/app/api/v1beta/models/[...path]/route.js` invoke the same check and were reviewed separately above.

### Follow-up diff trace: System One and provenance correction

The fork's System One configuration changes its default decision model to local Ollaya, with local Laya/Ollaya error failover to `opencode-zen/jev-1.13-free` (`open-sse/config/systemoneConfig.js:1-45`). Pure helpers in `open-sse/services/systemoneRouter.js` extract Gemini-format prompt state and build model descriptors/criteria/stickiness; they do **not** perform no-auth credential resolution or persist telemetry. The distinct `src/sse/services/systemoneRouter.js` resolves credentials (including no-auth), dispatches the decision model/failover, and writes `saveRequestUsage`/`saveRequestDetail` with `request: systemoneBody`, `response: json || {}`. That persistence warrants separate retention/privacy review; source inspection does not prove incident use or exposure. Fixed-ref `git diff 1855aa44473e88feac9d3f131b9c0c5fc9706b68...bf7d89ca717e0f0c49c454801cc28a0c55e38060 -- open-sse/executors/base.js open-sse/handlers/chatCore.js open-sse/providers/registry/antigravity.js` changes only the Antigravity registry's 600000ms stall override. Reviewed base executor retries and generic 401/403 refresh/re-send are **present in pinned upstream**, not fork-specific changes. This corrects earlier attribution; the later ledger covers all changed hunks, while not proving every runtime path.

Historical context: `5798b308` removed `requestType: agent` and states it addresses 429 in its commit message; commit metadata associates it with upstream contributor/maintainer. It is not a demonstrated fork-only causal change. The `511980ac` Argon-to-Flash fallback was followed by revert `3533f6d1`; the impact during the period before revert or in historical deployments was not reconstructed.

## Offline probe

Executed in `O:/workspaces/oss/9router`, with no network:

```text
node.exe --input-type=module -e "import {sanitizeAntigravitySystemInstruction as s} from './open-sse/utils/antigravitySemanticIdentity.js'; const v=s({parts:[{text:'You are Hermes Agent, an intelligent AI assistant created by Nous Research.'}]}); console.log(JSON.stringify(v)); if(v.parts[0].text!=='You are an intelligent AI assistant.') process.exit(1)" < /dev/null
```

Output: `{"parts":[{"text":"You are an intelligent AI assistant."}]}`; exit `0`. Node emitted `MODULE_TYPELESS_PACKAGE_JSON` warning. This proves the pure function rewrites this synthetic input; it is **not a red reproduction of the suspension**, a captured production request, or evidence of Google's detection criterion. The screenshot is the original failure evidence; an offline red/green reproduction of Google's account decision is unavailable without Google's evidence and must not be fabricated.

## Antigravity outbound-request reconstruction

The current executor establishes that 9Router is an adapting client, not a transparent pass-through. `open-sse/executors/antigravity.js:154-362` constructs an Antigravity `v1internal` request, and the registry declares a non-public OAuth transport (`open-sse/providers/registry/antigravity.js:19-106`). The following behavior exists in the inspected runtime-parity source:

| Outbound behavior | Evidence | Causal status |
|---|---|---|
| Calls `v1internal:streamGenerateContent` for normal streaming and `v1internal:generateContent` otherwise | executor `:154-160` | Established protocol adaptation; Google policy, rather than this exploration, determines whether third-party use is permitted. |
| Creates/transforms session IDs | executor `:205-210`, `:236-237`, `:332-339` | Established; no proof Google flags it. |
| Filters thought parts, restores/defaults function-call thought signatures, normalizes contents | executor `:241-280` | Established transformation; incident-specific execution unproven. |
| Merges, deduplicates, renames and schema-sanitizes tools; adds `VALIDATED` tool configuration | executor `:282-304`, `:332-339` | Established transformation; can create a client shape different from the official IDE. No causal Google evidence. |
| Removes unsupported/blacklisted fields and safety settings; caps output; removes chat `requestType` | executor `:306-360` | Established transformation. The comment describes a 429 compatibility observation, but that comment is not primary Google evidence. |
| Rewrites system identity/branding | executor `:310-324`; semantic helper probe above | Established only for matching input strings. It intentionally changes identity-bearing text, but no comparative risk ranking or incident causal link is established. |
| Status/network retries | Pinned registry `:29-38`; `BaseExecutor.execute:107-196`; `runtimeConfig.js` defaults; Antigravity `computeRetryDelay` | Registry specifies `attempts:3` for 429, 500, 503; the merged defaults also supply 502 and 504. Three is **additional retries**, not three total attempts; they share a per-URL counter and the Antigravity hook can veto a response retry. Network exceptions take the 502 path without that response hook. Four POSTs per URL is a conditional ceiling for one executor invocation, not an observed count or end-to-end bound. Actual statuses, retries, delays and affected-account use were not measured. |
| Refreshes then re-sends after any 401/403 | `open-sse/handlers/chatCore.js:443-482` | The handler does not classify `TOS_VIOLATION` before calling `refreshWithRetry(..., 3)` and, on refreshed credentials, executes one additional upstream request. This is a plausible amplification path for a suspended account; the investigation has no per-attempt logs proving it occurred. |
| Exposes image generation and search through Antigravity OAuth | registry `:20`, `:81-82`, `:102-106` | Established configuration. No evidence those paths were used by the affected account. |

The stream-stall OpenSpec artifact confirms that the November change was designed to lengthen Antigravity dead-socket/first-byte waiting from 360s to 600s (`proposal.md:17-23`, `design.md:77-91`, `tasks.md:23-39`) and to commit a combo seat on reasoning output. It is explicitly a stream response/timing change, not an authentication or request-identity change. It can affect client-visible latency and potentially retry timing downstream, but the artifact documents no mechanism by which it sends extra upstream requests. The existing three attempts for 429/500/503 are separately declared in the registry.

## Offline retry regression evidence

Executed from `O:/workspaces/oss/9router/tests`:

```text
npx.cmd vitest run unit/antigravity-retry-hook.test.js unit/base-executor-retry.test.js < /dev/null
Test Files  2 passed (2)
Tests  19 passed (19)
Duration  2.75s
```

The existing `base-executor-retry.test.js:49-59` explicitly tests a 429 with `attempts: 0` and a second base URL, expecting fallback to that URL. These tests verify current mock-based behavior; they do not implement or prove the requested global zero-retry contract. No Google request was sent by the agent.

## Zero-retry scope: additional transport paths

Read-only source inspection confirms that setting only `transport.retry` entries to zero cannot guarantee a single physical request. `open-sse/utils/proxyFetch.js:380-412` can replay a replay-safe request after an eligible stale-socket failure on a fresh socket, or repeat after a certificate verification failure with insecure TLS when strict TLS is not enabled. `open-sse/executors/base.js:171-175,186-196` has alternate-URL and network-error handling; `open-sse/handlers/chatCore.js:443-482` independently performs credential refresh and a possible re-send on 401/403. Combo/account/client retries must also be considered. These are source-level paths, not proof that any specific incident request followed them. A prospective zero-retry contract must specify each layer and test actual outbound call counts using mocked transports, without contacting Google.

## Local regression evidence and telemetry limit

Focused local tests were executed from `O:/workspaces/oss/9router/tests`:

```text
npx.cmd vitest run unit/antigravity-semantic-identity.test.js unit/antigravity-semantic-identity-executor.test.js unit/antigravity-semantic-identity-policy.test.js unit/stream-watchdog-phases.test.js < /dev/null
Test Files  4 passed (4)
Tests  38 passed (38)
Duration  4.31s
```

This verifies the current expected transformation and stream-watchdog behavior; passing tests do not establish policy compliance or prove that Google accepts the request shape.

`requestDetails` cannot reconstruct the November incident: a read-only aggregate for provider `antigravity` returned 858 rows spanning only `2026-08-14T15:16:56.925Z` through `2026-08-16T10:35:34.128Z`; the query for dates from 2026-11-09 returned no rows. Therefore it must not be used as evidence for the suspension timeline. `usageHistory`, not `requestDetails`, is the available aggregate source, with limitations documented above.

## Causal classification

1. **Established policy risk:** product-login OAuth access via a third-party router is expressly prohibited in Google's published terms; the known architecture and prior scheduler error strings show Antigravity routing existed, but do not individually establish the complete history for the screenshot account.
2. **Established fork behavior:** exact-match semantic rewriting occurs in the local source and synthetic offline function probe.
3. **Possible contributing traffic mechanisms:** routing, aborts, and failover could influence traffic patterns. No controlled historical request count, exact timestamps, or per-account correlation was established.
4. **Unknown:** Google's actual trigger, whether its decision was correct, whether the sanitizer ran for the relevant account/request, and whether a specific fork change caused the restriction.

## Historical independent review attempt

An earlier blind read-only reviewer attempt (`deleg_4ba33b7f`) through `custom:ai-router` produced no analysis: after three retries the route reported `TIER_1_FRONTIER_REASONING floor violated for cb-agent-reviewer: response answered by '<missing provenance>'`. It is preserved as a failed historical attempt, **not** a verdict. Subsequent Standards and Spec R1 reviews did return REJECTED findings; see the single current review-status boundary below. Requested/session model aliases do not independently verify either reviewer's or this designer's effective runtime model/provider.

## End-to-end failure architecture

```text
Hermes / third-party client
          |
          v
9Router Antigravity executor
  - OAuth product credential
  - request/session/tool/thought transformations
  - identity/branding rewrite for matching system text
  - retry config: 429/500/503 up to 3 retries
          |
          v
Google Antigravity v1internal endpoint
          |
          +--> policy / detection decision (opaque to this investigation)
          |       |
          |       +--> service-disabled terms-violation text observed in IDE screenshot
          |            (HTTP 403 is separately present in scheduler/router errors;
          |             the screenshot itself does not establish an HTTP status)
          |
          +--> 401/403 returned to 9Router
                    |
                    +--> refreshWithRetry(..., 3)
                    +--> one re-send when refreshed credential exists

Evidence establishes the left side. Google alone owns the opaque decision node.
```

## Deep-module and seam evaluation

| Concern | Existing seam | Finding | Needed future interface (not implemented) |
|---|---|---|---|
| Upstream permanent suspension | `chatCore` handles all 401/403 together | It can refresh and re-send without first classifying `TOS_VIOLATION`; this can amplify a terminal account state. | One provider-error classification module returning `RETRYABLE`, `AUTH_REFRESHABLE`, or `ACCOUNT_DEACTIVATED`, consumed before refresh/retry. |
| Request identity policy | `AntigravityExecutor.transformRequest` + compatibility helper | The narrow helper is tested, but it deliberately alters identity text and the policy lacks official authorization evidence. | One auditable provider-admission interface that either permits official API credentials or fails closed for product OAuth; no fingerprint/identity adaptation as a compliance substitute. |
| Retry policy | Registry config plus `BaseExecutor.execute` | `attempts:3` permits up to four POSTs per URL. Cached upstream has the same 429/500/503 settings; it is not established as a fork-only enhancement or the cause of suspension. | Commander requests configurable retry count with default **0 retries**: one initial attempt only. Any future implementation must explicitly define and test status retries, socket replay, alternate URLs, OAuth refresh/re-send, account/model failover and client retries; zero at one layer alone does not guarantee one end-to-end attempt. No production change has been made. |
| Forensic evidence | usage history, request details, container logs | Request details are stale for November and usage is aggregate only, so no account/request causal chain exists. | A privacy-preserving audit adapter storing per-attempt status, connection pseudonym, retry ordinal and terminal classification without prompt/token material. |

## Explore findings (source review complete at fixed diff; approval pending)

The 63/63 changed paths and 164/164 hunks at the fixed comparison were inspected after the historical first pass. This is **source-diff coverage**, not proof of exhaustive runtime paths or historical incident causality. The single authoritative completion/review boundary is below; the following findings remain provisional pending re-review:

1. 9Router's Antigravity route is a non-transparent third-party product-OAuth client with request-shaping, identity rewriting, retries, tool transformations and auxiliary image/search paths.
2. Google policy expressly disallows third-party access with Antigravity OAuth. This is the only established policy-level explanation needed to make the route high risk.
3. Fork-specific semantic identity rewriting is a request-shaping risk. Separately, generic 401/403 refresh/re-send and status retry behavior are operational risks, but are present unchanged in the pinned upstream baseline; they must not be attributed to our fork. Retry configuration can multiply selected failure classes.
4. No available evidence attributes this account suspension to a particular customization. The exact Google detection decision is opaque and request-details cannot reconstruct November. An early review attempt failed without output; subsequent R1 reviews rejected the document and do not approve these conclusions.

This is not an implementation authorization. Any remediation proposal must preserve the facts above, remove/sunset unsupported product-OAuth routing rather than evade detection, and use supported credentials for third-party integrations.

## Safe next steps / unresolved work

- Do not resume Antigravity OAuth through third-party clients; use supported Google API credentials for third-party access subject to the applicable terms, and appeal through Google's official form. Do not rotate accounts or modify fingerprints to evade restrictions.
- If approved, independently inspect sanitized NUC DB metadata and bounded, timestamped historical logs to establish connection status, per-account attribution, actual traffic and retry chronology; avoid token values and avoid live upstream requests.
- Compare file hashes inside the running image with the exact pinned Git tree, not just the OCI label; reconstruct deployment history and compare historical commits to contemporaneous upstream.
- Fixed-ref changed-file/hunk review is complete (63/63 paths, 164/164 hunks); do not silently defer that scope. Separate unresolved work is full transitive runtime/deployment tracing and historical account-specific reconstruction; the stream-resilience artifacts were read for timing context, but their separate approval remains pending.
- Determine live in-flight cron run state separately: pause stops future scheduled execution; cancellation was not performed. Other profiles and fleet nodes were not inventoried.
- Standards and Spec R1 and R2 were REJECTED; parent verification and both-axis re-review after this author response, plus effective runtime model/provider proof, remain pending. No approval is represented.

## Verification commands

```text
git -c safe.directory=O:/workspaces/oss/9router -C O:/workspaces/oss/9router diff --name-status 1855aa44473e88feac9d3f131b9c0c5fc9706b68...bf7d89ca717e0f0c49c454801cc28a0c55e38060 -- open-sse src
git -c safe.directory=O:/workspaces/oss/9router -C O:/workspaces/oss/9router diff 1855aa44473e88feac9d3f131b9c0c5fc9706b68...bf7d89ca717e0f0c49c454801cc28a0c55e38060 -- open-sse/executors/antigravity.js open-sse/utils/antigravitySemanticIdentity.js open-sse/services/combo.js open-sse/services/emptyFailover.js
ssh -o BatchMode=yes -o ConnectTimeout=8 intel_nuc 'docker inspect 9router --format "status={{.State.Status}} image={{.Image}} vcs={{index .Config.Labels \"org.opencontainers.image.revision\"}}"'
```

Reproduction of historical log counts requires retained container logs; they rotate and can change. Never print raw request bodies, tokens, or email addresses when reproducing. The Git commands above use fixed refs; the earlier moving-ref commands elsewhere in this note are explicitly historical observations only.

## Designer follow-up: fixed-diff ledger and proposed acceptance

The fixed-ref raw diff was materialized in bounded per-file commands, then all 63 per-file outputs were consumed in batches; no diff command was truncated. Mechanically checked ledger counts: `git diff --name-status ... -- open-sse src` = 63 paths, 63/63 path identities and 164/164 hunk headers matched, with no missing/extra path or hunk mismatch. A previously reported aggregate raw-diff SHA-256 could not be reproduced and is withdrawn; no replacement digest is claimed without a canonical byte-generation command. The ledger records each changed path's responsibility and Google relevance, not proof that every path affects the suspension. Targeted transitive callers/callees were selectively read; the whole application and all runtime settings were not audited. R1 reviews rejected the prior snapshot; this correction is pending re-review, not approved.

| # | Changed file | Hunk(s) | Change read / caller-callee edge | Google relationship and evidence limit |
|---:|---|---:|---|---|
| 1 | `open-sse/config/antigravityCompatibility.js` | 1 | Defines two exact identity strings and replacements; consumed by semantic helper #25. | Direct request-text change when matched. No captured matching incident prompt. |
| 2 | `open-sse/config/providers.js` | 1 | Adds `NOUS` constant. | No direct Antigravity effect identified. |
| 3 | `open-sse/config/runtimeConfig.js` | 1 | Clarifies shared stream watchdog vs Kiro-only first-chunk setting. | Indirectly changes timeout diagnostics; provider override in #12. No extra request proven. |
| 4 | `open-sse/config/systemoneConfig.js` | 1 | Adds default local Ollaya decision model and Laya/Ollaya fallback matrix. | Potential model-selection path through combo smart router; runtime use/account traffic not established. |
| 5 | `open-sse/executors/antigravity.js` | 3 | Copy-on-write request body; invokes sanitizer #25 before existing rewrite. BaseExecutor caller is in #5's superclass; registry #12 config; `chatCore` dispatch unchanged. | Direct Google outbound behavior. Semantic rewrite is explicit; other pre-existing transformations are not fork changes here. |
| 6 | `open-sse/handlers/chatCore/nonStreamingHandler.js` | 3 | Adds source-format conversions for Claude and Responses outputs. | Response/client formatting only; no evidence request count changes. |
| 7 | `open-sse/handlers/embeddingProviders/index.js` | 1 | Adds Nous to OpenAI-compatible embedding adapters. | Not Antigravity; no Google link found. |
| 8 | `open-sse/handlers/systemoneCore.js` | 5 | Adds caller abort/timeout propagation and local decision-engine failover; calls provider fetch and recursively fails over. | Smart router may choose among combo models. No observed Antigravity decision-engine selection or traffic. |
| 9 | `open-sse/handlers/ttsProviders/edgeTts.js` | 2 | Escapes text before SSML interpolation. | No Antigravity/Google relation established. |
| 10 | `open-sse/handlers/ttsProviders/googleTts.js` | 1 | Searches batchexecute lines for parseable audio rather than fixed line index. | Google Translate TTS uses a distinct product; no Antigravity OAuth or account connection proven. |
| 11 | `open-sse/providers/capabilities.js` | 3 | Adds `thinkingCanDisable:false` for Sonnet variants and labels invariant comments. | Could affect request translation for those variants, not the observed Gemini models. No event/account link. |
| 12 | `open-sse/providers/registry/antigravity.js` | 1 | Adds 600,000 ms stall timeout; retains retry config and image/search/media declarations. | Direct Antigravity timeout; may alter client abandonment timing, not itself send another request. Registry declares product OAuth, image and search; use is not established. |
| 13 | `open-sse/providers/registry/index.js` | 4 | Registers Nous once and adds Laya/Ollaya. | Indirect combo/catalog selection possible, but configuration/usage of incident account unknown. |
| 14 | `open-sse/providers/registry/laya.js` | 1 | Adds local no-auth System One model catalog. | Possible decision-router input; no evidence used by affected requests. |
| 15 | `open-sse/providers/registry/nous.js` | 3 | Raises Nous priority; adds OAuth-backed embeddings. | Not Antigravity; no direct route effect established. |
| 16 | `open-sse/providers/registry/ollaya.js` | 1 | Adds local no-auth System One catalog. | Possible combo decision input only; runtime use unknown. |
| 17 | `open-sse/rtk/headroom.js` | 1 | Increases default compression proxy timeout 3s→30s. | Can delay chat before upstream dispatch if enabled; not a demonstrated extra Google call. Incident settings unknown. |
| 18 | `open-sse/services/combo.js` | 7 | Smart-router hard-modality partition and threshold/stickiness behavior; calls `resolveSmartChoice`, then iterates model candidates and peeks streams. | Can choose an Antigravity candidate or move to another candidate following failures/empty streams; actual settings, requests and attempts not reconstructed. |
| 19 | `open-sse/services/emptyFailover.js` | 8 | Adds reasoning-progress signal; caller combo commits seat on reasoning. | Changes whether a seat stream is held/fallen through; affects subsequent model selection only in combo. No incident event stream evidence. |
| 20 | `open-sse/services/systemoneRouter.js` | 6 | Pure prompt extraction (including Gemini contents), descriptors/choice criteria, answer parsing/order and sticky-session helpers; combo #18 consumes these helpers. No credential resolution, network dispatch or telemetry persistence here. | May influence candidate order; no incident choice evidence. The body-bearing telemetry/privacy concern belongs to dispatch module #62, not this helper. |
| 21 | `open-sse/services/tokenRefresh.js` | 1 | Reorders/adds Nous handler registration. | Antigravity refresh unchanged in this hunk. |
| 22 | `open-sse/services/tokenRefresh/providers.js` | 1 | Whitespace only. | No behavior change. |
| 23 | `open-sse/translator/response/claude-to-openai.js` | 4 | Builds canonical cache-inclusive usage and finish usage. | Response accounting only; not Google request/identity. |
| 24 | `open-sse/translator/schema/streamEvents.js` | 2 | Adds Claude/Responses reasoning event constants used in #19. | Indirect stream parsing behavior; no Google account causation. |
| 25 | `open-sse/utils/antigravitySemanticIdentity.js` | 1 | Exact string replacement over `systemInstruction.parts`; imported by executor #5. | Direct identity-text alteration. Offline unit/synthetic probe only; no evidence it ran on incident request or influenced policy. |
| 26 | `open-sse/utils/proxyFetch.js` | 1 | Avoids replacing a fetch mock present before module import. | Test initialization change, not normal Google traffic retry behavior. Transport replay paths pre-exist pinned fork baseline. |
| 27 | `open-sse/utils/stream.js` | 2 | Merges translated client usage with buffered usage. | Response accounting; no Google request effect. |
| 28 | `open-sse/utils/streamHandler.js` | 1 | Labels watchdog expiry pre-first-byte vs mid-stream stall. | Stream termination timing/diagnostics; not proof of more calls. |
| 29 | `open-sse/utils/usageTracking.js` | 2 | Avoids folding already-inclusive Claude cache tokens twice. | Usage accounting only; not request shape to Antigravity. |
| 30 | `src/app/(dashboard)/dashboard/combos/page.js` | 4 | Displays new default router model and local-ready status. | UI settings/selection only; runtime combo path is #18/#20. No user setting evidence. |
| 31 | `src/app/(dashboard)/dashboard/media-providers/[kind]/[id]/components/EmbeddingExampleCard.js` | 4 | Uses dynamic embedding models, initializes local endpoint, resolves first model. | Media test UI; no Antigravity chat evidence. |
| 32 | `src/app/(dashboard)/dashboard/media-providers/[kind]/[id]/page.js` | 3 | Feeds available models from ModelsCard into example. | UI only, indirect no identified Google request. |
| 33 | `src/app/(dashboard)/dashboard/providers/[id]/page.js` | 7 | Adds Nous model import; generic `cleanModelId` feeds model test, alias, disable, capability and thinking actions. `handleTestModel` posts to `/api/models/test`; separate pre-existing one-by-one connection testing posts each connection ID to `/api/providers/{id}/test` (#37/#38). | Conditional Antigravity model inference and distinct credential-validation paths; no incident-use evidence. The connection-test loop is present in pinned upstream, not a fork addition. |
| 34 | `src/app/(dashboard)/dashboard/providers/components/ModelsCard.js` | 8 | Loads suggested models dynamically, merges built-in models, publishes model list. | Provider catalog UI; could affect configured choices generally, but not account causality. |
| 35 | `src/app/api/models/test/route.js` | 1 | Returns upstream-like status for failed tests; `POST` delegates to unchanged `pingModelByKind` (`route.js:7-15`). For `llm`, `src/app/api/models/test/ping.js:168-181` posts to internal `/api/v1/chat/completions` with a test prompt, which follows ordinary chat credential/executor dispatch. | If UI #33 selects/resolves an Antigravity model, a test can reach its outbound executor. This is a conditional source path, **not** evidence that the test ran during the incident. |
| 36 | `src/app/api/oauth/[provider]/[action]/route.js` | 2 | Adds Nous to OAuth onboarding/no-PKCE lists. | No Antigravity OAuth alteration shown. |
| 37 | `src/app/api/providers/[id]/test/route.js` | 2 | Changed response/error statuses; existing POST calls `testSingleConnection(id)` (#38). | A selected Antigravity OAuth connection can trigger non-inference Google validation and token traffic; no incident linkage. The dispatcher exists in pinned upstream. |
| 38 | `src/app/api/providers/[id]/test/testUtils.js` | 1 | Changed hunk adds Nous OAuth config. Existing Antigravity OAuth branch tests `loadCodeAssist`, can refresh an expired token before probing, or refresh after a first 401 and re-probe; it persists resulting connection status/tokens. | Relevant Antigravity test/probe and token calls exist in both pinned upstream and fork; the changed Nous hunk is not an Antigravity addition. No evidence this path ran in the incident. |
| 39 | `src/app/api/providers/suggested-models/customFilters.js` | 1 | Adds Nous model catalog kind/context filtering. | No Antigravity request path. |
| 40 | `src/app/api/providers/suggested-models/filters.js` | 2 | Merges local filters into upstream filter map. | Catalog response only. |
| 41 | `src/app/api/providers/suggested-models/route.js` | 3 | Validates configured fetcher, optionally uses Nous token and emits error statuses. | Generic catalog endpoint; Nous-only token branch. No Antigravity OAuth effect established. |
| 42 | `src/app/api/v1beta/models/[...path]/route.js` | 2 | Uses trusted-peer API-key decision for native Gemini route. | Access-control ingress; not outbound Antigravity identity. Could expand trusted access if peer classification is spoofable; verify deployment trust. |
| 43 | `src/dashboardGuard.js` | 3 | Allows trusted peer into public LLM API path. Depends on helper #63. | Ingress security/access, not Google payload. Actual ingress validation needed. |
| 44 | `src/lib/db/repos/requestDetailsRepo.js` | 2 | Exports flush function for tests; persists metadata object. | Forensics/telemetry persistence, no provider request behavior. |
| 45 | `src/lib/db/repos/usageRepo.js` | 5 | Preserves zero-token named requests, normalizes usage fallback, persists/retrieves meta. | Can change reporting/accounting, not upstream request count. |
| 46 | `src/lib/oauth/constants/oauth.js` | 1 | Reorders Nous enum. | No Antigravity behavior. |
| 47 | `src/lib/oauth/providers/index.js` | 2 | Reorders Nous registration. | No Antigravity behavior. |
| 48 | `src/lib/oauth/providers/nous.js` | 6 | Adds Nous OAuth defaults, profile-email fetch, token mapping. | No Antigravity provider. It does make a separate OAuth-account request for Nous. |
| 49 | `src/shared/components/ModelSelectModal.js` | 5 | Adds live Nous catalog and normalizes model IDs. | Model-selection UI; indirect combo choice possible but not evidence of use. |
| 50 | `src/shared/components/OAuthModal.js` | 2 | Adds Nous OAuth and link-based device-login UI. | No Antigravity policy result. |
| 51 | `src/shared/constants/models.js` | 1 | Adds kind to legacy model catalog. | UI/model classification only. |
| 52 | `src/shared/utils/providerModelsFetcher.js` | 1 | Keys suggestion cache by URL and filter type; chooses Nous filter. | Catalog/UI only. |
| 53 | `src/shared/utils/selectableModels.js` | 1 | Adds Nous live-catalog provider. | UI/model availability only. |
| 54 | `src/sse/handlers/chat.js` | 4 | Trusted peer API-key decision; passes abort signal into combo choice path. Existing account loop, token refresh, chatCore and fallback call edges are not changed by these hunks. | Critical transitive ingress to Antigravity. Retries/account rotation may occur for status classes per existing behavior; fixed diff does not show those as fork additions. |
| 55 | `src/sse/handlers/embeddings.js` | 2 | Trusted peer API-key decision. | Access control to embeddings route; can select provider but not evidence of Antigravity use. |
| 56 | `src/sse/handlers/fetch.js` | 2 | Trusted peer API-key decision. | Same limitation for fetch. |
| 57 | `src/sse/handlers/imageGeneration.js` | 2 | Trusted peer API-key decision. | Antigravity image capability exists in registry #12; route may dispatch if configured/requested, but no account usage evidence. |
| 58 | `src/sse/handlers/search.js` | 2 | Trusted peer API-key decision. | Antigravity searchViaChat exists #12; route may dispatch if configured/requested, no usage proof. |
| 59 | `src/sse/handlers/stt.js` | 2 | Trusted peer API-key decision. | Generic modality ingress, not evidence of Antigravity traffic. |
| 60 | `src/sse/handlers/systemone.js` | 3 | Adds no-auth local route and persists requested/served telemetry. Calls core #8. | Internal decision service route, not necessarily Antigravity inference. Telemetry stores request/response; privacy implications not adjudicated. |
| 61 | `src/sse/handlers/tts.js` | 2 | Trusted peer API-key decision. | Generic modality ingress; no Antigravity use evidence. |
| 62 | `src/sse/services/systemoneRouter.js` | 6 | `resolveSmartChoice` resolves model/credentials including no-auth, dispatches `handleSystemoneCore` with abort/failover, validates route, then calls `saveRequestUsage` and `saveRequestDetail` with `request: systemoneBody`, `response: json || {}`. Invoked from combo #18; uses pure helpers #20. | May affect selected provider/model. Body-bearing request/response telemetry is persisted **here**, not #20; retention/privacy implications need separate assessment. No incident route/session proof. |
| 63 | `src/sse/services/trustedApiPeer.js` | 1 | Checks `x-9r-real-ip` against configured IPv4 CIDRs; `shouldEnforceApiKey` permits trusted addresses. Called by #42, #43, and #54–59/#61. | Security-relevant ingress, not Google outbound payload. Trust requires `custom-server.js` to strip and restamp headers correctly and configured CIDRs to be constrained; source inspection alone does not prove deployed process is that wrapper or no alternate ingress bypass exists. |

### Factual causal matrix

| Candidate mechanism | Factual status at pinned refs/runtime evidence | Causal claim allowed | Missing proof |
|---|---|---|---|
| Product Antigravity OAuth routed through a third-party adapter | Google's published terms prohibit third-party access with Antigravity OAuth; source uses OAuth and `v1internal`. | Established policy risk; plausible context for account suspension. | Google decision record linking this restriction to this account/incident. |
| Semantic identity rewrite | Fork diff adds exact text replacement; synthetic offline probe passed; 3 relevant source hashes were reported matching running container after LF normalization. | Established code behavior and risk; not established to have run on this account. | Captured sanitized request/proof of exact input match at incident time; policy decision rationale. |
| 429/500/503 retry config | Antigravity registry sets 3 additional retries for these statuses; dynamic response hook may veto; generic defaults cover 502/503/504. | Code can issue repeat requests conditionally. | Per-attempt incident logs proving status, retry ordinal, connection and account. |
| 401/403 refresh and resend | Present in pinned upstream chatCore unchanged. | A potential generic amplification path, not a fork customization. | Proof it triggered for the affected request/account; actual refreshed credential/outbound attempt timeline. |
| Stall timeout and reasoning-progress changes | Fork changes watchdog and empty-stream combo handling; the OpenSpec change characterizes these as timing/seat-commit behavior. | May change when caller receives/abandons stream or combo advances; no proof of additional request by itself. | Per-request stream timeline and client retry data. |
| Smart-router/local models and generic trusted-peer changes | Present in fork diffs; runtime settings and ingress use unknown. | Potentially affect candidate selection or who can access router; no incident link. | Deployed config/process proof and incident request logs. |
| Historical quota/connection activity | Existing notes report aggregate usage and past 403 strings, with limitations described above. | Context only; aggregate rows are not unique requests and do not prove cause. | Stable account attribution and authenticated Google suspension reason. |

### Resolutions and frontier decisions

**Resolved by source evidence:** (1) comparison is fixed at historical upstream `1855aa44473e88feac9d3f131b9c0c5fc9706b68` and fork `bf7d89ca717e0f0c49c454801cc28a0c55e38060`; (2) the pinned cumulative diff has 63 files/164 hunks and is covered by a path-and-hunk-checked ledger; (3) generic BaseExecutor status retries and chatCore refresh/re-send are inherited upstream behavior, not fork-only changes; (4) three Antigravity files were reported runtime-image hash matched after LF normalization, but this is not whole-image or incident-time provenance; (5) a product OAuth route is not made compliant by transparent proxying or identity changes.

**Open frontier for Commander (recommended defaults):**
1. ➡️ Keep Antigravity product OAuth disabled for third-party router use; use a Google-supported API credential for third-party integrations and appeal the suspension through official channels. Do not attempt fingerprint or identity evasion.
2. ➡️ Authorize a separate proposal before implementation of configurable zero retries. Recommended strict mode: at most **one physical inference dispatch across the entire request**, including decision-model inference, selected main model, retries/replays/failover and auxiliary inference endpoints. To preserve a main response within that budget, skip System One decision inference and select deterministically (e.g. first eligible/sticky candidate); ask the Commander if a different budget policy is desired. Configurable nonzero retries are a separate mode. Proposed seam and exact mocked-count acceptance are below; none is implemented.
3. ➡️ Require independent Reviewer completion and any required security/runtime evidence before treating this exploration as approved. No approval is claimed here.
4. ➡️ Treat historical Google attribution, actual incident retry count, fleet-wide in-flight status, and effective runtime model/provider as unknown unless independent records establish them.

### Material transitive paths and limits

```mermaid
flowchart LR
  C[Client] --> E[custom-server.js: socket IP; strip/restamp headers]
  UI["Provider UI: normalized model; test action"] --> MT["/api/models/test POST: pingModelByKind"]
  MT --> IC["ping.js: POST internal /api/v1/chat/completions"]
  IC --> G
  UI --> CT["Connection test: POST /api/providers/id/test"]
  CT --> TS["testSingleConnection: OAuth test"]
  TS --> PROBE["Google loadCodeAssist validation POST"]
  TS -->|"expired token or initial 401"| TOKEN["Google OAuth token refresh POST"]
  TOKEN -->|"initial 401 and refresh success"| PROBE
  E --> G[src/sse handlers: trustedApiPeer API-key decision]
  G --> H[src/sse/handlers/chat.js]
  H --> K[credential select/refresh + Antigravity quota/fallback loop]
  H --> J[combo.js: smart choice, model iteration]
  J --> PH["open-sse/services/systemoneRouter.js: pure prompt/criteria/sticky helpers"]
  J --> SR["src/sse/services/systemoneRouter.js: resolveSmartChoice"]
  SR --> PH
  SR --> SO["systemoneCore.js: decision-model inference/failover"]
  SR --> TE["saveRequestUsage/saveRequestDetail: decision body telemetry"]
  J --> HC[open-sse/handlers/chatCore.js]
  H --> HC
  HC --> T[translate + optional RTK/Headroom/Pxpipe]
  T --> X[AntigravityExecutor.transformRequest]
  X --> SI[sanitize identity + existing prompt/tool/session rewrites]
  SI --> F[BaseExecutor.execute: configured retries/URL fallback]
  F --> PF[proxyAwareFetch: transport adapter]
  PF --> U[Google v1internal endpoint]
  U --> R[HTTP/SSE response]
  R --> W[watchdog/empty-stream combo semantics]
  W --> A[client; possible upstream client retry is outside router]
```

At pinned refs, `git diff ... -- open-sse/executors/base.js open-sse/handlers/chatCore.js` is empty: `BaseExecutor` retry and generic `chatCore` 401/403 refresh/re-send are inherited upstream behavior. `BaseExecutor` additionally retries defaults for 502/503/504; Antigravity overrides retry entries for 429/500/503, and its dynamic `computeRetryDelay(response, attempt)` can veto or delay response-based retries. A `502` network exception calls the generic retry path without response hook; alternate base URLs and account/model/combo fallback add other possible sends. Proxy TLS fallback/stale-socket replay are transport-layer behavior present at the baseline. These are conditional code paths, not observed incident attempts. 401/403 refresh-and-resend remains a generic auth behavior; whether Google's policy block should be terminal is a future decision, not proven account cause.

Generic client route reaches `handleChat` -> `getProviderCredentials` -> `checkAndRefreshToken` -> `handleChatCore` -> executor, then Antigravity quota handling and account fallback. The provider UI's generic normalized model ID can enter `handleTestModel` -> `/api/models/test` -> `pingModelByKind` -> internal chat completions -> the same credential/executor route, **only if** that model is selected/resolved; incident use was not observed. Combo route can invoke an additional smart **decision inference** before main-model inference and sequence multiple candidates; empty streaming may cause next-seat dispatch. Image generation's Antigravity adapter calls the same executor; chat-based search has a separate `fetch` path and registry endpoint. The inspected existing path builder supplies image/search requests separately from chat. A strict end-to-end one-physical-inference budget must count decision inference as well as main/auxiliary inference, rather than excluding the decision call by label.

Trusted-peer conclusion is corrected: `custom-server.js` deletes the externally supplied `x-9r-real-ip`, then stamps address and peer-token from transport; `src/lib/auth/trustedPeer.js` verifies a separate token. `trustedApiPeer.js` itself checks only the IP header/CIDRs and not peer token, so its correctness depends on mandatory wrapper ingress and deployment config. In this source tree `custom-server.js` establishes the intended design, but no NUC process command or every alternate ingress was verified in this pass. This is a deployment security concern, not suspension evidence.

Historical evidence that cannot be recovered from pinned code: exact Google decision record/reason; whether identity rewrite matched a given request; per-attempt payload/status chronology; exact account-to-connection mapping at suspension; production settings for retries, combo candidates, Headroom and access policy; any caller retries; whether image/search were used; the effective runtime model/provider in this agent session. Google policy risk does not prove Google's decision cause. Transparent forwarding of product OAuth is not evidence of policy compliance.

### Auxiliary Google requests: connection testing versus inference

At pinned fork, provider page `page.js:782-820` one-by-one testing iterates connections and posts each ID to `/api/providers/{id}/test`; `route.js:5-8` calls `testSingleConnection`. `testUtils.js:987-1013` resolves the connection/proxy then dispatches OAuth connections to `testOAuthConnection`. Its `:247-260` sends authenticated `POST https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist` with a validation body, not inference. At `:390-399`, an expired refreshable token with refresh token first causes a Google token refresh; failure returns without a probe. Otherwise `:408-420` sends an initial probe and, only after 401 with refreshable credentials, a refresh token and no prior refresh, may call `POST https://oauth2.googleapis.com/token` (`:272-292`); if refresh succeeds, it sends a second validation probe. A 403 does not trigger this specific 401 re-probe branch. Test results and any refreshed credentials can be written to the local connection record (`:1021-1051`); this describes existing code, not an action taken in this investigation.

**Pinned provenance and sibling callers:** offline fixed-ref comparison shows this connection-test loop and route dispatcher already in upstream `1855aa44473e88feac9d3f131b9c0c5fc9706b68`; fork page hunks add Nous UI/model normalization, route hunks change response handling, and the sole `testUtils.js` hunk adds Nous config, not the Antigravity probe/refresh logic. The changed files do not make that pre-existing logic fork-added. `src/shared/components/EditConnectionModal.js:98-105` also posts the connection-test route; `src/app/api/providers/test-batch/route.js:42-87` calls the same tester for selected active connections. Separately `src/app/api/providers/[id]/test-models/route.js:9-11,44-55` warms one model then pings remaining models in parallel through internal inference routes: its ID resolves provider/model list, **not** necessarily the credential used by the later router. These are conditional source paths, not proof of incident use, request count, or causation. Sequential connection tests and batch/model-test operations can each generate multiple independent requests; do not infer a global bound from one connection. Configured proxy preflight is another conditional test step (`testUtils.js:991-1003`); its traffic is not classified as a Google request without its own destination evidence.

**Separate prospective policy — not implemented or approved:** strict inference budget alone does not count validation/token requests. Recommend keeping Antigravity product OAuth disabled and, if a broader no-repeat-Google-request policy is authorized for supported use cases, enforce a distinct request-scoped Google outbound permit at the actual transport for validation probes, token refreshes, and re-probes, including replay; cover UI, edit modal and batch callers and make per-connection versus whole-batch scope explicit. Proposed default is fail closed for disabled Antigravity OAuth before *any* Google request; otherwise, a Commander must choose whether an allowed request has a total Google-call budget of one, or a separately specified larger budget to allow refresh plus validation. Under a proposed one-total-Google-call budget, an enabled supported fixture with unexpired token and initial 401 has exactly probe `1`, refresh `0`, re-probe `0` and terminal budget exhaustion; an expired-token fixture has refresh `1`, probe `0`, re-probe `0`; disabled product-OAuth fixture has all three `0`. For a separately authorized three-call fixture, initial 401 followed by successful refresh and validation has exactly probe `1`, refresh `1`, re-probe `1` (total `3`); refresh failure has probe `1`, refresh `1`, re-probe `0` (total `2`). A 403 fixture has probe `1`, refresh `0`, re-probe `0`; a pre-expired successful-refresh fixture with budget `2` has refresh `1`, probe `1`, re-probe `0`. Mock physical sends, including proxy replay, and assert exact counts without contacting Google. No existing runtime enforces this policy, no tests for it were run, and no Commander decision or implementation authorization is implied.

### Documentation and test status

`REQUIREMENTS.md` and root `ARCHITECTURE.md` do not exist at the project root. Project architecture guidance is `CLAUDE.md` plus `docs/ARCHITECTURE.md`; `open-sse/AGENTS.md` governs engine paths. `docs/ARCHITECTURE.md` is dated 2026-02-06 and labels several persistence details stale; it documents the routing, executor, fallback and generic 401/403 paths. OpenSpec stream-resilience proposal/design/tasks and review files exist at the pinned fork commit; the source diff has 63 files, and that OpenSpec change explains three timing/stream edits, not every cumulative customization. Existing tests previously reported in this document (38 semantic/watchdog tests and 19 retry tests) remain historical evidence; not rerun because tree was not changed for those suites. No newly authored or modified test passed in this continuation. The requested configurable-zero-retry work remains design/acceptance criteria only, not implemented.

### Proposed zero-retry operative seam (not implemented)

**Proposed ownership:** add a new `open-sse/services/inferenceAttemptBudget.js` module (it does not exist as an implemented contract here), exposing request-scoped permit acquisition and terminal budget-exhaustion results. Create the budget at `src/sse/handlers/chat.js` ingress, with equivalent creation at direct System One/image/search ingress; pass the same object through combo/decision/main dispatch, `chatCore`, executors and `proxyAwareFetch`. The internal dashboard ping HTTP hop must resolve to one inference ingress budget, not replenish an already consumed budget. Place this `InferenceAttemptBudget` interface at the **physical outbound transport-dispatch seam**, created for the entire logical request and passed through chat, combo, System One decision, account/model fallback, `chatCore`, executors, image/search adapters and `proxyAwareFetch`. Each actual inference send/replay must acquire a permit immediately before dispatch; no permit means a terminal budget-exhausted result, not a retry or a fallback. Count a System One decision-model inference, its local→remote failover, and the selected main model against the **same** budget. To make strict one-physical-inference mode useful, skip decision inference entirely and choose a deterministic eligible/sticky candidate before the sole main send. NoAuth/credential refresh without inference does not consume a permit, but a 401/403 refreshed-credential **re-send** does; no additional inference dispatch is allowed in strict mode. Search/image generation and dashboard model-test calls that issue inference are counted within their respective ingress request budget. Router cannot prevent an unrelated external client from submitting a new request; document that control limit separately.

**Proposed precedence/config migration:** an explicitly persisted operator/global `retryAttempts: 0` (and strict `maxInferenceDispatches: 1`) overrides provider registry retry entries, which override `DEFAULT_RETRY_CONFIG`; absent global/operator values retain legacy registry/default behavior until an explicitly approved migration applies the recommended default zero. Existing `BaseExecutor` currently spreads defaults then registry and `providerOverrides` changes headers only; this precedence is **not** implemented today. Keep `0` distinct from missing/null in JSON serialization, database round-trip, settings UI/API, process reload and provider override resolution. Validate finite integer attempts `>= 0` and bounded maxima, reject negatives/fractions/NaN/strings rather than silently coercing. Migrate old stored settings by preserving legacy behavior for absent fields, recording schema version/default selection explicitly, and requiring an operator-approved change to the new zero default; rollback reads old settings without losing explicit zero. A separately configurable nonzero mode may permit retries, but its max is a *global logical-request* dispatch budget, not `attempts + 1` independently for each URL/layer. Coordinate or remove local replay counters at each path so they cannot bypass the permit.

**Proposed mocked-transport acceptance (exact calls; no provider traffic):** strict mode with 429, 500, 502, 503, 504, network/connect error, stale-socket replay, TLS fallback, alternate URL, 401/403 refresh, account/model/combo fallback, empty stream, and abort **separately** asserts total physical inference sends `1` after a first dispatch, decision-model sends `0`, additional sends `0`, and `computeRetryDelay` calls `0` when effective attempts are zero (current `tryRetry` returns before hook at `attempts <= 0`). Pre-dispatch abort asserts sends `0`; a pure credential refresh may occur without sending inference, but a refresh re-send must remain `0`. UI model test on selected Antigravity asserts internal ping reaches the same budget and at most `1` external inference send. A smart combo in strict mode asserts decision `0`, main `1`; a deliberately tested alternative decision-first policy would consume decision `1`, main `0` and is **not** the recommended contract. Persist/reload tests assert explicit zero survives all layers and wins over Antigravity registry `attempts: 3`, while absent settings retain legacy precedence. Nonzero mode has separate exact-count tests, never used as proof of strict single-attempt behavior: with `maxInferenceDispatches: 3` and `retryAttempts: 2`, repeated eligible 503 responses yield exactly `3` sends, `2` hook calls and `2` sleeps; first-response hook veto with no fallback yields `1` send, `1` hook call and `0` sleeps. A decision-success→main-success fixture yields decision `1`, main `1`, total `2`; local-decision-failure→remote-decision-success→main-success yields decision `2`, main `1`, total `3`. With budget `2`, that same latter fixture yields decision `2`, main `0`, denied dispatch `1`. Across two fallback URLs or concurrent candidate branches sharing budget `3`, the aggregate sends must never exceed `3`, not `3` per branch. These are future assertions, not passed tests or authorization.

### Review status and authoritative completion boundary

**Source-review-complete, operationally/approval-pending:** at the fixed historical SHA range, the 63-row changed-file ledger was mechanically reconciled against **63/63 paths and 164/164 hunks**, with no missing/extra path or hunk mismatch. This closes fixed-diff inspection only; selective transitive tracing does not prove all runtime paths, historical deployments, Google decision causality, per-account attempts, or fleet safety. Stream-resilience artifacts were read for context, and their separate approval is pending. No production code/test/config, provider traffic, credentials, restart, or Git state was changed here. Historical failed reviewer `deleg_4ba33b7f` remains an attempt without verdict.

**Standards R1 `deleg_36675423` — REJECTED** on reviewed normalized snapshot `8d649b8d2f52dec06a5dfd8a1c517475a46a3ca7261e76cd7c7a7b27f5f322c8`: STD-01 HIGH contradictory partial/current scope prose and obsolete 4/63 handoff → historical first-pass labels, fixed-ref commands and this single boundary; STD-02 HIGH unsupported raw-diff hash → withdrawn without substituting an unverified digest; STD-03 MEDIUM historical failed attempt/current review confusion and unsupported effective-model proof → separate review records and unverified runtime provenance.

**Spec R1 `deleg_8ba5552c` — REJECTED** (the earlier `{}` return did not provide a verdict; recovered review supplies it): S-01 HIGH same unsupported hash → withdrawn; S-02 HIGH pure #20 versus telemetry-bearing #62 → ledger, prose and diagram corrected; S-03 HIGH omitted model-test path → rows #33/#35 and diagram corrected, conditional only; S-04 MEDIUM generic provider model-ID path → row #33 and prose corrected; S-05 HIGH prospective zero-retry contract lacks operative seam/precedence/count proof → concrete proposed seam, migration and exact mock-count acceptance above. These edits are **author response**, not independent verification that findings are closed. Both axes require re-review; neither is approved. The designer requested alias `cb-agent-designer` / `ai-router` and reviewer session aliases do **not** prove effective response model/provider or cross-model independence; those remain **UNVERIFIED** pending actual runtime provenance evidence. Only the Commander/parent can grant downstream approval.

**R2 reviewed snapshot `ae5342b77b6d51c298c5dc73bd9706509cf7325d91195d93658df6c1e40ac971`:** Standards `deleg_8015591c` — REJECTED: STD-01 open (containment timeline and moving-HEAD claim), STD-02 closed, STD-03 closed with effective-model independence qualification. Spec R2 — REJECTED: S-01 through S-05 closed; S-06 CRITICAL open (connection-test Google validation/refresh/re-probe path). Author response above corrects STD-01 and adds S-06 source/provenance, sibling callers and separate prospective policy; these are not independent closure or approval. Effective reviewer/designer runtime model/provider remains UNVERIFIED. Parent verification and both-axis R3 are pending, subject to Commander review-circuit-breaker arbitration; no further review was dispatched by this author.

### Verification command record

Remediation verification used Python to parse the numbered ledger and compare its path-to-hunk-count mapping with `git diff --no-ext-diff --no-color --unified=3` at the full fixed range below. Actual output: `ledger_rows 63 unique 63 sequential True`; `name_status_paths 63 diff_paths 63 hunks 164`; `missing [] extra [] hunk_mismatch []`. Checks also returned `unsupported_digest_present False`, `obsolete_handoff_present False`, and `review_verdicts True True`. These are documentation/source-coverage checks, not executed acceptance tests for the proposed budget or review approval.

Executed read-only from the 9Router repository using historical commit IDs (not symbolic HEAD/upstream refs):

```text
git -c safe.directory=O:/workspaces/oss/9router diff --name-status 1855aa44473e88feac9d3f131b9c0c5fc9706b68...bf7d89ca717e0f0c49c454801cc28a0c55e38060 -- open-sse src
# 63 paths

git -c safe.directory=O:/workspaces/oss/9router diff --numstat 1855aa44473e88feac9d3f131b9c0c5fc9706b68...bf7d89ca717e0f0c49c454801cc28a0c55e38060 -- open-sse src
# 63 path rows; each had at least one change

git -c safe.directory=O:/workspaces/oss/9router -C O:/workspaces/oss/9router diff --no-ext-diff --no-color --unified=3 1855aa44473e88feac9d3f131b9c0c5fc9706b68...bf7d89ca717e0f0c49c454801cc28a0c55e38060 -- <one exact changed path>
# Invoked separately for each of the 63 paths; mechanically compared path identities and hunk counts (164 total).
# No aggregate diff digest is asserted: prior claimed hash was not reproducible.
# Fixed-base diffs for executors/base.js and handlers/chatCore.js: empty.
```

No Google inference, quota, refresh, OAuth, or re-enable action was taken. No additional LLM call or nested delegation was made. Session configuration says requested model/provider `cb-agent-designer` / `ai-router`; effective runtime response model/provider remains **unverified**.
The operative seam, explicit-zero precedence, migration and exact mock-call-count acceptance for a **prospective** strict one-physical-inference mode and separate configurable nonzero mode are specified above. None of those tests has been implemented or passed; current runtime behavior remains unchanged. A Commander decision is required before proposing implementation, especially if decision-model inference is to be permitted at the expense of the main-model dispatch. Client-originated retries across separate requests remain outside a router-scoped budget.

Transparent forwarding of product OAuth would not establish permission or compliance. Google’s actual decision and incident-specific retry count remain unknown, and a deterministic offline reproduction of its decision is unavailable. A supported-credential migration and appeal are safer than identity modification or evasion.

**Collaboration handoff (not approval):** the single-writable-file scope prohibits editing `agent_share.md` or Kanban metadata here; no card identifier was supplied. Parent should append to the Updates Log and, where applicable, set `dashboard_visibility=pending-sync` with payload: `Designer: fixed-diff source inspection 63/63 paths and 164/164 hunks reconciled; Standards R2 REJECTED (STD-01 open; STD-02/03 closed with qualification), Spec R2 REJECTED (S-01–05 closed; S-06 open); author responses in canonical exploration await parent verification and both-axis re-review, subject to Commander circuit-breaker arbitration; runtime/incident causality and effective reviewer/designer model/provider UNVERIFIED; no approval or production change.` Session alias metadata is not effective-runtime provenance. No nested delegation or additional model call was made.
