## MODIFIED Requirements

### Requirement: Comprehensive Usage and Detail Persistence
The `handleSystemone` function SHALL persist usage metrics via `saveRequestUsage` and request metadata via `saveRequestDetail` for all successful System One requests, recording the actual serving provider and model alongside failover provenance metadata (including `failoverChain` on multi-hop cascades) when failover occurs.

#### Scenario: Storing usage and detail for noAuth System One provider
- **WHEN** a client executes a System One evaluation targeting an unauthenticated local provider such as `ollaya` and the local provider responds directly
- **THEN** 9Router calls `saveRequestUsage` with `provider` and `model` matching the local provider, the normalized `tokens` object, `status: "success"`, and `meta: { servedBy: "<provider>/<model>", failover: false }`
- **AND** calls `saveRequestDetail` with latency, request payload, response data, `meta`, and `status: "success"`
- **AND** the evaluation is visible in recent requests analytics.

#### Scenario: Recording actual serving provider when local System One fails over to cloud
- **WHEN** a client executes `POST /v1/systemone` targeting `ollaya/pplx-decider:flash-fp16`, the local endpoint fails or times out, Hop 1 OpenRouter fails or is skipped, and `opencode-zen/jev-1.13-free` serves the HTTP 200 response
- **THEN** 9Router calls `saveRequestUsage` and `saveRequestDetail` with `provider: "opencode-zen"`, `model: "jev-1.13-free"`, `status: "success"`, and `meta` containing `servedBy: "opencode-zen/jev-1.13-free"`, `failover: true`, `requestedProvider: "ollaya"`, `requestedModel: "pplx-decider:flash-fp16"`, and `failoverReason`
- **AND** daily provider/model aggregations in `usageDaily` attribute the request to `opencode-zen` / `jev-1.13-free` rather than `ollaya`.

#### Scenario: Recording OpenRouter Hop 1 attribution when local Ollaya fails over to OpenRouter
- **WHEN** a client executes `POST /v1/systemone` targeting `ollaya/pplx-decider:flash-fp16`, local Ollaya fails or returns HTTP `422` context overflow, and Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` serves the HTTP 200 response
- **THEN** 9Router calls `saveRequestUsage` and `saveRequestDetail` with `provider: "openrouter"`, `model: "perplexity/pplx-decider-v1.3:free"`, `status: "success"`, and `meta` containing `servedBy: "openrouter/perplexity/pplx-decider-v1.3:free"`, `failover: true`, `requestedProvider: "ollaya"`, `requestedModel: "pplx-decider:flash-fp16"`, and `failoverReason`
- **AND** daily provider/model aggregations attribute the request to `openrouter` / `perplexity/pplx-decider-v1.3:free`.

#### Scenario: Recording multi-hop failoverChain metadata when local Ollaya cascades to OpenCode Zen
- **WHEN** a client executes `POST /v1/systemone` targeting `ollaya/pplx-decider:flash-fp16`, local Ollaya fails, Hop 1 `openrouter/perplexity/pplx-decider-v1.3:free` fails or is skipped, and Hop 2 `opencode-zen/jev-1.13-free` serves the HTTP 200 response
- **THEN** `meta` persisted in `usageHistory` and `requestDetails` includes `failoverChain` listing both the `ollaya` and `openrouter` failure records in execution order alongside `servedBy: "opencode-zen/jev-1.13-free"`, `failover: true`, `requestedProvider: "ollaya"`, `requestedModel: "pplx-decider:flash-fp16"`, and `failoverReason`.
