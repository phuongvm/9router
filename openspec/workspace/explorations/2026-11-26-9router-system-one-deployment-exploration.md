# 9Router System One: mechanism and deployment exploration

**Date:** 2026-11-26 · **Scope:** 9Router (`O:/workspaces/oss/9router`), Observe/Explore only · **Profile:** Designer

Evidence labels: **SOURCE** = inspected checkout; **DESIRED** = configuration declarations or compiler contract, not an apply receipt; **EFFECTIVE** = allowlisted observations from the running deployment; **HISTORICAL** = prior contract or record, not today's observation. No source, configuration, runtime, or formal OpenSpec change was authorized.

## Executive answer and end-to-end trace

**SOURCE:** System One is a typed decision/extraction dispatch mechanism. It is not the chat model. Direct requests return a decision payload to the caller; Smart Router constructs a decision internally, uses it to order chat candidates, and returns the chosen chat target's response. The two paths share transport and decision-provider failover but have different budgets, credentials handling, and telemetry semantics. Choosing a local decider does not by itself make either path local-only.

```mermaid
flowchart TD
    D[POST /v1/systemone] --> DH[Parse, authorize, resolve typed model]
    C[Chat request naming a Smart combo] --> CP[Resolve combo and session policy; filter and rank candidates]
    CP -->|evaluate when eligible| SR[Extract state and build route-choice question]
    DH --> CORE[System One core: typed JSON dispatch]
    SR --> CORE
    CORE --> E[Configured decision provider]
    CORE -->|eligible local failure| Z[OpenCode Zen decision provider]
    CORE -->|typed result| DH
    DH --> DR[Decision JSON]
    CORE -->|parse route, or no usable decision| CP
    CP -->|ordered attempts| CC[Chat model and account dispatch]
    CC --> CR[Chat JSON or stream]
```

### Direct typed requests

`src/sse/handlers/systemone.js:88–162` parses JSON, consults live `requireApiKey`, resolves the requested model, checks state and payload shape, and enforces key access on the requested/resolved model before looking up provider credentials. `open-sse/handlers/systemoneCore.js:65–97` requires a non-null state and a map: `questions` for normal registered decision models, `fields` for registered extraction models (e.g. Clairic), and either map for unregistered custom models. The provider owns validation within the map. There is no chat combo expansion or chat translation in this path. No-auth registry entries reach core with `credentials: null`; other providers use the credential picker, refresh tokens, and on eligible errors exclude/cool down the attempted connection and try another (`src/sse/handlers/systemone.js:170–272`). An optional custom System One upstream model ID is looked up from custom models and passed in the credentialed branch (`:140–153, :233–236`).

Core selects the registry System One endpoint or a saved credential URL override, joining its typed path without duplicating `/v1` or `/v1/systemone`. It optionally substitutes account/model path parameters and rewrites the JSON `model` through the custom upstream ID, registry upstream ID, then canonical model precedence. It returns decoded JSON, unwrapping a Cloudflare-style `result` when it contains `answers` and there's no top-level `answers` (`open-sse/handlers/systemoneCore.js:99–158, :171–199, :259–296`). The direct path does not require a route-shaped response.

### Smart Router chat: where a decision changes the answer

1. **Resolve the request.** `src/sse/handlers/chat.js:56–117, :140–167` derives session identity from headers/body, checks incoming key policy and requested-target access before expanding the combo, and filters any capacity-adapter additions. Authorized combo members are not separately authorized as if the client had requested each one. Only effective strategy `smart` injects the decision callback; `fusion`, ordinary fallback, and round-robin are not alternative names for System One.
2. **Choose the eligible set.** `open-sse/services/combo.js:84–123, :131–224, :389–406` checks trailing current-turn media, not all historical attachments. Hard requirements are vision, PDF, audio input and video input; search detection is disabled here. With auto-switch on, candidates meeting every required hard capability go to the classifier and sticky lookup. Incompatible candidates remain a last-resort tail; if none qualify, all are offered. This is a preference for preserving input, not a guarantee.
3. **Construct and parse the typed question.** `open-sse/services/systemoneRouter.js:10–81, :91–126, :135–191` extracts up to 2,000 characters from `messages`, Responses `input`, Gemini `contents`, or string prompt/input; the reverse scan prefers a user/message-like item and can fall back to the last item. Candidate IDs key the criteria, enriched with registry names and capabilities. `src/sse/services/systemoneRouter.js:33–93, :95–159` skips zero/one candidate or empty state, resolves one decider credential (none for no-auth), and calls core **in process**, not via a second gateway HTTP request. The default outer budget is 8,000 ms. `parseSystemOneRouteAnswer` trims `answers.route.choice`, accepts finite numeric confidence or null, and keeps finite probability entries. Membership is checked later by the combo, not by this parser. A valid member goes first; remaining members sort by probability, then stable order on ties.
4. **Apply session policy.** On a first evaluation, any eligible choice wins regardless of confidence. `strict` reuses an eligible sticky choice without reclassification. Adaptive policies reclassify but switch only for a different eligible choice at or above threshold (default 0.8; named 70/90 variants 0.7/0.9; positive configured threshold where supported). `per-turn` or `sessionSticky:false` skips the cache; without a session ID no cross-turn binding exists. The in-process map is keyed by combo and session, expires after two hours idle, and prunes at 5,000 entries. Missing/ineligible sticky entries are not reused. A failed decision retains the sticky member if available, else candidate order. `open-sse/services/combo.js:408–498`; `open-sse/services/systemoneRouter.js:194–238, :262–283`.
5. **Generate and retry separately.** The chat loop passes the request to `handleSingleModelChat` for each ordered candidate (which may itself resolve another combo); it does not send the classifier answer as the user prompt. A non-retryable error returns immediately. A request-scoped rejection can advance without penalizing the account; eligible transient failures may wait briefly. Even HTTP 200 can advance for zero usable JSON or empty SSE on a non-final candidate; content commits the stream, while a no-retry finish or last empty stream is returned. Failed sticky choices are cleared on the relevant branches. Thus **decider served by**, **candidate recommended**, and **chat model that returned usable output** are three different facts. `src/sse/handlers/chat.js:143–165, :197–260`; `open-sse/services/combo.js:506–589, :613–666`.

### Decision-provider fallback and cancellation

**SOURCE:** A fetch rejection (including the attempt deadline) or selected HTTP errors take the configured decision-provider hop. Ollaya falls directly to `opencode-zen/jev-1.13-free` on 500/502/503/504; Laya uses the same destination on 502/503/504. A 4xx or invalid success JSON is not a trigger for this hop. Caller abort is checked before fetch and before retrying on abort/error; direct callers get a 408 and the credentialed path returns before account cooldown. The local-attempt budget defaults to 5,000 ms; `SYSTEMONE_LOCAL_TIMEOUT_MS` accepts only positive safe integers. This timer is cleaned up in `finally` around `fetch`, before success JSON decoding: it is not a hard full-response deadline. A subsequent Zen fetch gets its own attempt budget, not the unused slice of the local budget. Smart Router additionally races core against an outer controller shared with child attempts, but only after resolution/credential refresh, so its timer is not an entire incoming-request SLA. Passing abort to fetch does not prove the upstream engine stops computing. See `open-sse/config/systemoneConfig.js:4–48`, `open-sse/handlers/systemoneCore.js:8–63, :163–169, :188–264`, `src/sse/services/systemoneRouter.js:61–157`, and `src/sse/handlers/systemone.js:181–183, :205–207, :244–262`.

## Desired configuration and effective deployment

```text
client ── chat or typed JSON ──► 9Router (Intel NUC :20128) ── typed JSON ──► Ollaya (AGENT-4070 :11435)
                                      │       └── eligible decision failure ──► OpenCode Zen
                                      ├── chat candidates ──► selected chat provider(s)
                                      └── SQLite: combo members, policy, usage
9Router DB ── fleet_gateway extract-baseline ──► workspace YAML ── reconcile ──► OmniRoute (:20129)
```

**DESIRED — deployment ownership.** Workspace-relative `docker-compose/9router/docker-compose.yml:4–12` builds `9router:local` from the NUC checkout, requires `ROUTER_VCS_REF` as build argument `VCS_REF`, publishes port 20128 by default on `0.0.0.0`, and mounts persisted state at `/var/lib/9router`. `docker-compose/ollaya/docker-compose.yml:14–37` describes a separate CUDA image (`ghcr.io/ollaya-dev/ollaya:cuda`), NVIDIA reservation, host port default 11435, model storage `/root/.ollaya`, and keep-alive default `-1`. It does not set 9Router's combo membership. The Ollaya registry (`open-sse/providers/registry/ollaya.js:18–32`) marks it no-auth/System One only and resolves `OLLAYA_SYSTEMONE_URL` before the AGENT-4070 LAN default. The registry display text at `:14` mentions a Laya intermediate hop; the executable `SYSTEMONE_FAILOVER` table, not that text, governs dispatch.

**DESIRED — separate gateway.** `ai_agents/hermes-agent/deployments/ai-gateway-manifest.yaml` describes a baseline of 30 `cb-*` combos, with default/WireGuard endpoints on 20129 and fallback on 20128. Its consumer `ai_agents/hermes-agent/scripts/fleet_gateway.py:7–11, :48, :590–616` names the direction: extract a baseline **from** 9Router, reconcile to **OmniRoute**, optionally cut over a principal. A matching alias in YAML proves neither a live 9Router edit nor a completed OmniRoute cutover. No compiler command was run.

**SOURCE — configuration precedence.** `src/lib/db/repos/combosRepo.js:5–32` decodes ordered `combos.models`; `src/lib/db/repos/settingsRepo.js:74–77` decodes the separate settings document. The chat handler reads `comboStrategies[name].fallbackStrategy || comboStrategy || 'fallback'`. For `smart` only, per-combo router model wins over `DEFAULT_SYSTEMONE_ROUTER_MODEL` (`ollaya/pplx-decider:flash-fp16`); absent policy/stickiness/threshold resolve to `smart`/true/0.8. Direct typed calls resolve their explicit `model` instead. The 5 s local-attempt and 8 s evaluation budgets are source defaults, not measurements or proof of effective environment values.

**EFFECTIVE — selected SQLite rows, 05:35:40 UTC.** Global strategy `fallback`; `requireApiKey=1`. Members below are ordered. For all four rows `routerModel`, `smartPolicy`, `sessionSticky` and `confidenceThreshold` projected as SQL NULL (not explicit zero/false).

| Requested alias | Stored members in order | Per-combo strategy | Interpretation with inspected source |
|---|---|---|---|
| `cb-agent-designer` | `cb-gpt-astra` → `cb-gpt-sol` | `smart` | Classifies between nested aliases when eligible; does not guarantee Astra. |
| `cb-agent-reviewer` | `cb-gpt-sol` → `cb-gpt-astra` | `smart` | Same pool, reversed initial order; not proof of an independent leaf. |
| `cb-gpt-sol` | `cx/gpt-6.2-sol[1m]` | NULL | Inherits fallback; one configured member is not a serving receipt. |
| `cb-nous-free` | `nous/meituan/longcat-2.5:free` → `nous/tencent/hy4-flash:free` | `round-robin` | Not a Smart example in this snapshot. |

**Parent cross-check — fleet snapshot.** An earlier read-only query (2026-11-26 04:26 UTC) covered all 21 `combos` rows and found four with effective strategy `smart`: `cb-agent-designer`, `cb-agent-reviewer`, `cb-always-on`, and `cb-opencode`. The latter two were not part of the Designer's narrower query. To reproduce the exhaustive inventory without reading prompts, remove the name filter in the appendix combo query and compute the strategy as `fallbackStrategy || comboStrategy || 'fallback'`. The NUC manifest identified by the container's Compose label and the Windows workspace copy matched after CRLF normalization (`40b78e35e0c8419e98e5a8abf1f40156cfefb1f3f9a89521e4dae23807887903`). Allowlisted container inspection did not find `OLLAYA_SYSTEMONE_URL` or `SYSTEMONE_LOCAL_TIMEOUT_MS` overrides in Docker's configured environment; that is consistent with, but does not independently attest, the effective settings inside the running JavaScript process.

**EFFECTIVE — deployment identity.** At 05:32:26 UTC, Docker reported `9router:local`, image `sha256:42957a253102d79723f4d9f63d6ee8f813f8174b20b5bc5badd267345d4f297d`, running, started `2026-11-25T14:29:07.400483793Z`, zero restarts, and host mapping `0.0.0.0:20128`. Its revision label matched checkout HEAD `da39d1c2fde4a7d0998c914d1e4a4378715dde69`. `Dockerfile:58–79` puts the supplied argument into a label and copies standalone build output plus `open-sse`. The tag is mutable, the image ID identifies the image, and the label identifies the revision **claimed at build time**. The GETs and SQLite rows below support specific runtime observations, not byte identity for every cited source branch.

**Parent cross-check — confirmed source-file drift.** The checkout and `/app` copies of `open-sse/services/combo.js` have different SHA-256 digests (`96d2610339ed24a1eae8f41b7c661be8de4fb4af84691e07b4645f019828cf74` after CRLF normalization versus container `958c5cadc5cf411392f6958d8d3acd2f394866f72458aedd60e949f8bb3bba47`). The actual Smart Router selection block matches after removing blank lines (SHA-256 `04f5721362c5003f54492b8ad13b3917a9c490a671a661409f3f1d6568625605`); the container copy contains `stampComboModel`/`x-model-id` handling not present in the checkout. The other four compared `open-sse` files (`config/systemoneConfig.js`, `handlers/systemoneCore.js`, `services/systemoneRouter.js`, `providers/registry/ollaya.js`) matched after CRLF normalization. Recheck the container file via `ssh -o BatchMode=yes -o ConnectTimeout=5 intel_nuc 'docker exec 9router sha256sum /app/open-sse/services/combo.js'` and compare with SHA-256 of local bytes after replacing CRLF with LF. This was a comparison of copied source artifacts, not a Next.js bundle attestation or proof of a clean build context.

## Data handling and evidence limits

**What crosses each connection.** A direct caller's state, questions/fields and other forwarded body properties can reach the decision provider; the 2,000-character cap applies to the internal chat classifier, not to direct dispatch. The internal classifier sends extracted text and candidate descriptors, not simply anonymous intent codes. A local first hop still crosses the LAN in HTTP. On eligible failure the decision body can leave the LAN for Zen. Separately, the generation path sends chat content to a chat provider, potentially more than one on fallback. Incoming API-key enforcement, provider credentials, and network isolation are distinct controls. `requireApiKey=1` does not authenticate Ollaya's own no-auth endpoint, attest firewall rules, or enforce a local-only leaf.

**What is retained.** Direct success accounting records the served provider/model, tokens and failover metadata, omitting the original connection ID on provider failover. Direct detail submission includes the body and response; internal details include the generated question (with state) and answer. `src/sse/handlers/systemone.js:20–79`; `src/sse/services/systemoneRouter.js:159–218`; `src/lib/db/repos/requestDetailsRepo.js:20–47, :61–71, :103–146`. Detail persistence is conditional and bounded; header sanitization is not general redaction of user text. Usage can be estimated from state length, and asynchronous saves can fail without failing the response. No detail bodies, logs, credentials, or retention settings were inspected. The actual retention period, encryption and provider-side retention are unknown.

**EFFECTIVE — recorded decisions, not unique chats.** Rolling 24-hour aggregate queried at 05:35:40 UTC; all returned groups had status `success`. `/v1/systemone`: 2,437 Ollaya `pplx-decider:flash-fp16` with failover false; 48 Zen `jev-1.13-free` with failover true. `/internal/smart-router`: 263 Ollaya, false; 2 Zen, true. `/api/v1/systemone`: 2 OpenRouter `perplexity/pplx-decider-flash-v1.3:free`, 1 Ollaya `pplx-decider:flash-fp16`, 1 OpenRouter `typesafe/jev-1.13`, all false. These are affirmative records of non-local decisions, not a reliability rate or evidence that any particular worker used Zen. Missing credentials, skipped evaluations, aborted races and early failures can produce no internal row; parser success only means a nonempty choice, not membership, final dispatch, or decision quality. A GET residency snapshot proves neither historical routing nor future availability.

**Worker provenance.** Designer session `20261126_123010_88f066` and parent session `20261126_112056_839c7c` used different aliases (`cb-agent-designer` and `cb-gpt-sol`). The 05:37:06 UTC router DB projection showed `cb-gpt-astra` → `cx/gpt-6.2-astra[1m]`, `cb-agent-coder` → `cb-gpt-sol`, and `cb-agent-leader` → `cb-gemini-flash-high`, each with all five override fields NULL. That does not make the Designer alias a pinned route.

**Parent verification after continuation.** Read-only Hermes `state.db` inspection (`inspect_hermes_session.py <SESSION_ID> --summary --json`, exit 0 for both IDs above) recorded `cb-agent-designer` on `ai-router` at `http://192.168.100.110:20128/v1` for 38 API calls. The usage table also recorded the model label `gpt-6.2-sol[1m]` in both sessions: three calls in the child and one in the parent, via the same gateway base URL. This proves overlap in the **recorded model labels**, not identity of the physical provider for those calls or of the model that produced every section. There is no request-linked provider receipt. Accept this as a separate Designer investigation, not as a model-disjoint independent review.

## Module depth and decision frontier

| Module and interface | Depth and deletion test | Tradeoff / useful test surface |
|---|---|---|
| `handleSystemoneCore({body, modelInfo, credentials, signal, …})` → result including `servedBy` | Deep: deleting it sends URL construction, model selectors, envelope parsing, abort composition and local-to-Zen retry into both the direct and Smart callers. Provider-specific behavior stays together. | The interface includes timing and provenance, not just JSON. A fake HTTP adapter could exercise a local attempt, terminal external attempt and caller cancellation without real inference. Keep connection rotation outside: the direct caller can rotate accounts; the classifier deliberately fails open. |
| `resolveSmartChoice` → decision or null; `handleComboChat` accepts that callback and a single-model dispatcher | Real seam between recommendation and execution: the same combo loop can run with or without classification. Deleting the callback's module would push text extraction, authentication, timeout and typed-answer parsing into chat orchestration. It would not remove those responsibilities. | `null` simplifies ordering but hides skip versus failure from its caller. Test the combo interface by observing the ordered dispatches under a fixed decision, not the private sticky map. Real variation already exists; no new external port is required for pure ordering. |
| `persistSystemoneTelemetry` versus inline Smart accounting | The direct helper buys locality within one caller; deleting it does not remove the need to derive served identity. The Smart producer repeats that derivation but owns a different definition of success. | Sharing only the provenance projection could reduce drift; merging whole producers could wrongly equate parseable routes with direct HTTP success. SQLite is local-substitutable; a repository round trip would test persisted fields without inspecting production detail bodies. No refactor selected. |

**Explore exit gate — decisions for the operator, not defaults inferred from code.** (1) Is external decision failover acceptable for the workload's data class? Until explicitly accepted, describe the route as *local-first*, never local-only. A residency requirement must cover chat candidates and stored details too. (2) Is warm-cache affinity or per-turn adaptation more important for each named combo? Keep the observed policy as a baseline; no latency, cost or quality comparison here justifies changing it. (3) Is alias diversity enough for an independent review? If model diversity is required, require comparable, content-free serving receipts for both runs. (4) Is provenance by label sufficient for release decisions? If not, require an artifact-to-source verification before equating the deployment with the checkout.

**Untested:** no new typed/chat POST, induced failure, disconnect, threshold switch, cache-hit trace, load benchmark, credential rotation, retention audit, or release attestation. `openspec/specs/smart-router/spec.md:9–74` records historical contract intent for no-auth, logging, filtering, first-turn acceptance and cancellation; it is not a test execution. Stop at exploration: no proposal, deployment or policy decision follows from this note.

## Verification appendix

All observations below are dated 2026-11-26 UTC. Counts can change on replay. No command below sends a prompt. Use the repository as the local working directory; the SSH alias and paths identify the authorized target.

**Repository/context, 05:31:34.** `git --no-optional-locks rev-parse HEAD` returned the SHA quoted above. `OPENSPEC_ROOT=O:/workspaces/oss/9router/openspec openspec list --json` exited 0, root `nearest` at this checkout: `gemini-stream-stall-and-reasoning-timeout-resilience` 12/14 in progress; `fix-claude-cached-tokens-double-fold` 11/11 complete. Neither was modified. Trace citations refer to the inspected working files, not a diff review.

**Runtime identity and reachability.** Repeat the successful 9Router projection and the narrow GETs as follows:

```bash
ssh -o BatchMode=yes -o ConnectTimeout=5 intel_nuc 'date -u +%FT%TZ; docker inspect --type=container --format "{{.Name}} ref={{.Config.Image}} image={{.Image}} started={{.State.StartedAt}} state={{.State.Status}} restarts={{.RestartCount}} revision={{index .Config.Labels \"org.opencontainers.image.revision\"}} compose={{index .Config.Labels \"com.docker.compose.project.config_files\"}} ports={{json .NetworkSettings.Ports}}" 9router'
ssh -o BatchMode=yes -o ConnectTimeout=5 intel_nuc 'date -u +%FT%TZ; docker exec -i 9router node' <<'JS'
(async()=>{for(const u of ['http://127.0.0.1:20128/v1/models','http://192.168.100.130:11435/api/ps']){const r=await fetch(u,{signal:AbortSignal.timeout(5000)});console.log(new URL(u).pathname,r.status);if(r.ok&&u.endsWith('/ps'))console.log('resident',JSON.stringify((await r.json()).models.map(m=>m.name||m.model)));}})();
JS
```

First inspection at 05:32:26 also named `ollaya` on the NUC, so its combined exit was 1: `No such container: ollaya` **after** the successful `/9router` projection (`compose=/home/ubuntu/workspaces/docker-compose/9router/docker-compose.yml`). Wrong host for engine identity; this was not an outage. Corrected GET probe at 05:34:51 exited 0: `/v1/models 200`, `/api/ps 200`, `resident ["pplx-decider:flash-fp16"]`. This tests the known AGENT-4070 address from the router container. It is not a decision POST, a measurement of inference latency, or evidence of how every request resolved its URL.

**SQLite projections.** Reproduction below combines the two allowlisted member lists. The aggregate uses the SQL clock at query time and returns at most 12 groups. The original global/member/usage query exited 0 at 05:35:40; the extra three member rows exited 0 at 05:37:06. Exact values are reported in the deployment and data sections. Do not select full settings, individual requests, connection records, or details.

```bash
ssh -o BatchMode=yes -o ConnectTimeout=5 intel_nuc 'date -u +%FT%TZ; python3 -' <<'PY'
import sqlite3
c = sqlite3.connect('file:/home/ubuntu/volumes/9router/db/data.sqlite?mode=ro', uri=True, timeout=2)
c.execute('PRAGMA query_only=ON')
print('global', c.execute("SELECT json_extract(data,'$.comboStrategy'),json_extract(data,'$.requireApiKey') FROM settings WHERE id=1").fetchone())
names = ('cb-gpt-sol','cb-agent-designer','cb-agent-reviewer','cb-nous-free','cb-gpt-astra','cb-agent-coder','cb-agent-leader')
keys = ('fallbackStrategy','routerModel','smartPolicy','sessionSticky','confidenceThreshold')
for n,m in c.execute('SELECT name,models FROM combos WHERE name IN ('+','.join('?' for _ in names)+') ORDER BY name', names):
    paths = tuple('$.comboStrategies."'+n+'".'+k for k in keys)
    print(n, m, c.execute('SELECT '+','.join('json_extract(data,?)' for _ in keys)+' FROM settings WHERE id=1', paths).fetchone())
print(c.execute("""SELECT endpoint,provider,model,status,json_extract(meta,'$.failover'),count(*)
FROM usageHistory WHERE timestamp>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')
AND endpoint IN ('/internal/smart-router','/v1/systemone','/api/v1/systemone')
GROUP BY 1,2,3,4,5 ORDER BY 6 DESC LIMIT 12""").fetchall())
c.close()
PY
```

**Outcome:** the source trace, declared topology and dated observations support a local-first decision lane with recorded external failover. They do not establish local-only processing, a per-session chat leaf, or an exact deployed source tree. The only project deliverable is this exploration.
