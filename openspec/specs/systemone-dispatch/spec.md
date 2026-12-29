# systemone-dispatch Specification

## Purpose

Defines upstream request timeout bounds, caller cancellation propagation, failover suppression on caller abort, and serving-provider provenance for System One decision requests.

## Requirements

### Requirement: Dedicated Local System One Upstream Timeout
The System One core dispatcher SHALL enforce a dedicated local upstream timeout of 5,000ms by default (configurable via `SYSTEMONE_LOCAL_TIMEOUT_MS`) for local System One providers configured with cloud failover, while preserving the standard upstream connect timeout for direct cloud System One providers.

#### Scenario: Local Ollaya stalls and fails over within 5,000ms
- **WHEN** a System One request targets `ollaya/pplx-decider:flash-fp16` and the local Ollaya endpoint does not respond within `SYSTEMONE_LOCAL_TIMEOUT_MS` (5,000ms default) while the caller remains active
- **THEN** 9Router aborts the local Ollaya fetch at 5,000ms instead of waiting 60,000ms
- **AND** immediately dispatches Hop 1 failover to `openrouter/perplexity/pplx-decider-v1.3:free` when OpenRouter credentials are available, or cascades to Hop 2 `opencode-zen/jev-1.13-free` if OpenRouter is unavailable or fails.

#### Scenario: Cloud System One provider retains standard connect timeout
- **WHEN** a System One request directly targets a cloud provider without a local failover entry (such as `opencode-zen/jev-1.13-free` or `openrouter/perplexity/pplx-decider-v1.3:free`)
- **THEN** 9Router bounds the upstream fetch by `FETCH_CONNECT_TIMEOUT_MS` (60,000ms default) composed with any active caller `AbortSignal`.

#### Scenario: Valid and invalid environment overrides for local timeout
- **WHEN** `resolveSystemoneLocalTimeoutMs` evaluates a positive integer string such as `"3500"`
- **THEN** it returns `3500`
- **AND** when it evaluates `""`, `"0"`, `"-500"`, `"abc"`, or `undefined`, it falls back to `5000`.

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

### Requirement: Selective Context-Overflow HTTP 422 Failover for Local Ollaya
When local `ollaya` returns HTTP `422`, the dispatcher SHALL trigger the hybrid failover ladder if and only if the upstream error message matches a token or context-limit overflow pattern, and SHALL return non-overflow HTTP `422` client errors directly without failing over.

#### Scenario: Ollaya HTTP 422 token-limit overflow fails over to OpenRouter Hop 1
- **WHEN** local `ollaya/pplx-decider:flash-fp16` returns HTTP `422` with body `{"error":"question \"q\" needs 10081 tokens with the state, over the 8192-token limit","code":"INVALID_REQUEST"}`
- **THEN** `isSystemoneContextOverflowError(422, message)` evaluates to `true`
- **AND** 9Router fails over to Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` (262K context) and logs the overflow failover warning.

#### Scenario: Ollaya HTTP 422 schema validation error does not fail over
- **WHEN** local `ollaya` returns HTTP `422` with body `{"error":"Input tag 'foo' does not match","code":"INVALID_REQUEST"}` or `{"error":"bad","code":"INVALID_REQUEST"}`
- **THEN** `isSystemoneContextOverflowError(422, message)` evaluates to `false`
- **AND** 9Router returns `{ success: false, status: 422 }` without calling OpenRouter or OpenCode Zen.

### Requirement: OpenRouter Perplexity Decider Registration and Ollaya Notice Accuracy
The provider registry SHALL expose `perplexity/pplx-decider-v1.3:free` and `perplexity/pplx-decider-flash-v1.3:free` as `kind: "systemone"` models under `openrouter`, and the `ollaya` registry notice SHALL accurately describe failover to `openrouter/perplexity/pplx-decider-v1.3:free`, then `opencode-zen/jev-1.13-free`.

#### Scenario: OpenRouter registry exposes Perplexity Decider v1.3 free System One models
- **WHEN** a caller inspects the `openrouter` entry in the provider registry
- **THEN** its `models` list includes both `perplexity/pplx-decider-v1.3:free` and `perplexity/pplx-decider-flash-v1.3:free` with `kind: "systemone"` alongside `typesafe/jev-1.13`
- **AND** `tests/__baseline__/verify-providers.mjs` passes with zero transport baseline drift.

#### Scenario: Ollaya registry notice documents hybrid OpenRouter to OpenCode Zen failover
- **WHEN** a caller inspects `ollaya.display.notice.text` in the provider registry
- **THEN** the text states failover to `openrouter/perplexity/pplx-decider-v1.3:free`, then `opencode-zen/jev-1.13-free` and does not reference retired `laya/typed-decisions`.

### Requirement: Config-Driven System One Failover Separation
The core System One dispatcher in `open-sse/handlers/systemoneCore.js` SHALL remain free of provider or model string literals and inline failover tables, sourcing all failover topology, timeouts, status allowlists, and overflow predicates from `open-sse/config/systemoneConfig.js` and obtaining hop credentials strictly via caller-injected `resolveCredentials`.

#### Scenario: Core dispatcher contains zero hardcoded provider or model literals
- **WHEN** static inspection scans `open-sse/handlers/systemoneCore.js` with comments stripped
- **THEN** the file contains none of `"ollaya"`, `"laya"`, `"openrouter"`, `"opencode"`, `"opencode-zen"`, `"typed-decisions"`, `"jev-1.13-free"`, `"perplexity/pplx-decider-v1.3:free"`, `"perplexity/pplx-decider-flash-v1.3:free"`, or `"public"`
- **AND** imports zero modules from `src/`.

### Requirement: Attempt Lifecycle Activity Callback Hook
`handleSystemoneCore` SHALL accept an optional `onAttemptStart` callback injected by callers and invoke it before each upstream `fetch` attempt with `{ provider, model, connectionId, attemptIndex }`, invoking its returned finish function in a `finally` block with `failed = false` on success or caller abort and `failed = true` on upstream failure, while preserving zero `src/` imports inside `open-sse/handlers/systemoneCore.js`.

#### Scenario: Primary and failover attempts invoke onAttemptStart in order
- **WHEN** `handleSystemoneCore` executes `ollaya/pplx-decider:flash-fp16`, local Ollaya fails with a network error, and Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` succeeds
- **THEN** `onAttemptStart` is called first for `"ollaya"` (finished with `failed = true`) and second for `"openrouter"` (finished with `failed = false`)
- **AND** omitting `onAttemptStart` remains a safe no-op.

#### Scenario: Caller abort finishes active attempt without error flag
- **WHEN** the caller `AbortSignal` aborts while an upstream System One attempt is in flight
- **THEN** the finish callback returned by `onAttemptStart` is invoked with `failed = false`.
