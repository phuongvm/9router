## ADDED Requirements

### Requirement: Attempt Lifecycle Activity Callback Hook
`handleSystemoneCore` SHALL accept an optional `onAttemptStart` callback injected by callers and invoke it before each upstream `fetch` attempt with `{ provider, model, connectionId, attemptIndex }`, invoking its returned finish function in a `finally` block with `failed = false` on success or caller abort and `failed = true` on upstream failure, while preserving zero `src/` imports inside `open-sse/handlers/systemoneCore.js`.

#### Scenario: Primary and failover attempts invoke onAttemptStart in order
- **WHEN** `handleSystemoneCore` executes `ollaya/pplx-decider:flash-fp16`, local Ollaya fails with a network error, and Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` succeeds
- **THEN** `onAttemptStart` is called first for `"ollaya"` (finished with `failed = true`) and second for `"openrouter"` (finished with `failed = false`)
- **AND** omitting `onAttemptStart` remains a safe no-op.

#### Scenario: Caller abort finishes active attempt without error flag
- **WHEN** the caller `AbortSignal` aborts while an upstream System One attempt is in flight
- **THEN** the finish callback returned by `onAttemptStart` is invoked with `failed = false`.

## MODIFIED Requirements

### Requirement: Caller Cancellation Propagation and Zombie Failover Suppression
The System One core dispatcher and HTTP endpoint handler SHALL propagate caller `AbortSignal` cancellation to in-flight primary and all failover upstream requests, SHALL suppress automatic failover and failover warnings whenever the caller has already aborted, and SHALL NOT penalize provider account health on client disconnects.

#### Scenario: Caller aborts while local System One request is in flight
- **WHEN** a caller supplies an `AbortSignal` that aborts before the local `ollaya` upstream fetch settles
- **THEN** 9Router immediately aborts the in-flight local upstream `fetch`
- **AND** does NOT invoke failover to `openrouter/perplexity/pplx-decider-v1.3:free` or `opencode-zen/jev-1.13-free`
- **AND** does NOT emit a `"Failing over to"` warning log.

#### Scenario: Caller aborts during an active cloud failover hop
- **WHEN** local `ollaya` fails at 5,000ms, 9Router initiates a cloud failover hop (`openrouter/perplexity/pplx-decider-v1.3:free` or `opencode-zen/jev-1.13-free`), and the caller's `AbortSignal` aborts before that cloud hop responds
- **THEN** 9Router immediately aborts the in-flight cloud upstream `fetch`, suppresses any subsequent hop, and returns an aborted result without hanging in the background.

#### Scenario: HTTP client disconnects on credentialed System One endpoint
- **WHEN** an HTTP client disconnects (`request.signal` aborts) during `POST /v1/systemone` against a credentialed System One provider
- **THEN** `handleSystemone` aborts the upstream request, returns HTTP 408 without logging a `"Failing over to"` warning, and exits without calling `markAccountUnavailable`.

#### Scenario: Caller aborts while resolving credentials for a cloud failover hop
- **WHEN** local `ollaya` fails and the caller's `AbortSignal` aborts while the injected `resolveCredentials` callback is executing for Hop 1
- **THEN** 9Router aborts immediately after `resolveCredentials` settles without issuing any upstream fetch to OpenRouter or OpenCode Zen and returns HTTP 408 with `aborted: true`.

### Requirement: Accurate Timeout Versus Unreachable Failover Diagnostics
When a primary or intermediate System One hop fails while the caller is still waiting, the dispatcher SHALL distinguish per-attempt timeout expiration, network failures, overflow rejections, and missing credentials in operational failover warnings while preserving the target failover provider/model suffix.

#### Scenario: Logging local timeout expiration accurately
- **WHEN** a local `ollaya` request exceeds `SYSTEMONE_LOCAL_TIMEOUT_MS` while the caller has not aborted
- **THEN** 9Router logs a `SYSTEMONE` warning stating `Local Ollaya timed out after 5000ms at <url>. Failing over to openrouter/perplexity/pplx-decider-v1.3:free`.

#### Scenario: Logging local connection refusal accurately
- **WHEN** a local `ollaya` request fails with `ECONNREFUSED` while the caller has not aborted
- **THEN** 9Router logs a `SYSTEMONE` warning stating `Local Ollaya unreachable at <url> (<error>). Failing over to openrouter/perplexity/pplx-decider-v1.3:free`.

#### Scenario: Logging intermediate cloud hop failure accurately
- **WHEN** Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` times out at 2,000ms, returns HTTP `429`, or lacks available credentials while the caller has not aborted
- **THEN** 9Router logs a `SYSTEMONE` warning prefixed with `Cloud OpenRouter <reason>. Failing over to opencode-zen/jev-1.13-free`.

### Requirement: Serving Provider Provenance in Core Dispatch Result
Every successful System One dispatch result SHALL include structured `servedBy` provenance identifying the actual serving provider, serving model, boolean failover flag, original failure context on failover, and ordered `failoverChain` whenever more than one hop failed.

#### Scenario: Direct local System One success provenance
- **WHEN** `ollaya/pplx-decider:flash-fp16` responds with HTTP 200 and valid JSON without failing over
- **THEN** the core result contains `servedBy: { provider: "ollaya", model: "pplx-decider:flash-fp16", failover: false }`.

#### Scenario: Cloud failover System One success provenance
- **WHEN** a local System One request (`ollaya/pplx-decider:flash-fp16` failing over 1 hop to `openrouter/perplexity/pplx-decider-v1.3:free`) succeeds on its first failover hop
- **THEN** the core result contains `servedBy` with `provider`, `model`, `failover: true`, and `failoverFrom: { provider, model, reason }` with no extra `failoverChain` key.

#### Scenario: Multi-hop cloud failover System One success provenance
- **WHEN** `ollaya/pplx-decider:flash-fp16` fails, Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` fails or is skipped, and Hop 2 `opencode-zen/jev-1.13-free` responds with HTTP 200 and valid JSON
- **THEN** the core result contains `servedBy` with `provider: "opencode-zen"`, `model: "jev-1.13-free"`, `failover: true`, `failoverFrom` recording the original `ollaya` failure, and `failoverChain` listing both the `ollaya` and `openrouter` failure entries in order.

### Requirement: Multi-Hop Hybrid Cloud Failover Ladder for Local Ollaya
For local `ollaya` requests, the System One dispatcher SHALL execute an ordered 2-hop cloud failover ladder: Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` bounded by `SYSTEMONE_CLOUD_HOP_TIMEOUT_MS` (2,000ms default), followed by Hop 2 terminal safety net `opencode-zen/jev-1.13-free` (`accessToken: "public"`).

#### Scenario: Ollaya fails over to OpenRouter Hop 1 with configured API key
- **WHEN** local `ollaya/pplx-decider:flash-fp16` fails with a connection error, 5,000ms timeout, or HTTP `500`, `502`, `503`, or `504` and the injected `resolveCredentials` callback returns valid OpenRouter credentials
- **THEN** 9Router dispatches the identical System One `state` and `questions` payload to `https://openrouter.ai/api/v1/systemone` with `model: "perplexity/pplx-decider-v1.3:free"` and `Authorization: Bearer <apiKey>`
- **AND** returns HTTP 200 with `servedBy.provider === "openrouter"` and `servedBy.model === "perplexity/pplx-decider-v1.3:free"` without calling `opencode-zen`.

#### Scenario: OpenRouter Hop 1 triggers Hop 2 OpenCode Zen on retryable status or timeout
- **WHEN** Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` fails with HTTP `401`, `403`, `404`, `429`, `500`, `502`, `503`, or `504`, exceeds `SYSTEMONE_CLOUD_HOP_TIMEOUT_MS` (2,000ms default), throws a network error, or returns invalid JSON while the caller remains active
- **THEN** 9Router cascades to Hop 2 `opencode-zen/jev-1.13-free` using `{ accessToken: "public" }` and returns the resulting HTTP 200 response with `servedBy.provider === "opencode-zen"` and `servedBy.failoverChain` containing both failed hops.

#### Scenario: OpenRouter Hop 1 skipped to Hop 2 OpenCode Zen when credentials are missing or rate-limited
- **WHEN** local `ollaya` fails and `resolveCredentials` is omitted, throws, returns `null`, returns `{ allRateLimited: true }`, or returns credentials without an `apiKey` or `accessToken`
- **THEN** 9Router skips the OpenRouter HTTP request, logs a `Cloud OpenRouter` warning, and dispatches directly to Hop 2 `opencode-zen/jev-1.13-free`.

#### Scenario: OpenRouter Hop 1 returns non-failover client error as-is
- **WHEN** Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` returns HTTP `400` or `422` (client payload error outside the retryable status allowlist)
- **THEN** 9Router does NOT cascade to `opencode-zen` and returns the parsed client error status and message to the caller.

#### Scenario: Valid and invalid environment overrides for cloud hop timeout
- **WHEN** `resolveSystemoneCloudHopTimeoutMs` evaluates a positive integer string such as `"1500"`
- **THEN** it returns `1500`
- **AND** when it evaluates `""`, `"0"`, `"-250"`, `"abc"`, or `undefined`, it falls back to `2000`.

#### Scenario: Direct OpenRouter and Laya requests retain independent behavior
- **WHEN** a request targets `openrouter/*` directly
- **THEN** 9Router applies `FETCH_CONNECT_TIMEOUT_MS` and does NOT invoke the Ollaya failover ladder
- **AND** `SYSTEMONE_FAILOVER` contains no retired `laya` entry.
