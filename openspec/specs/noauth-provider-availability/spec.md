# noauth-provider-availability Specification

## Purpose

Governs operator-controlled enable and disable availability (`settings.disabledProviders` with legacy `disabledModels["*"]` read compatibility) for unauthenticated (`noAuth`) providers across dashboard toggles, model catalogs, topology views, and runtime dispatch while isolating internal System One failover hops.

## Requirements

### Requirement: Canonical Disabled Providers Persistence with Legacy Wildcard Compatibility
9Router SHALL persist disabled `noAuth` providers as a canonical provider-ID array `settings.disabledProviders` (default `[]`) updated via `PATCH /api/settings`, and SHALL expose a pure availability module that treats a provider as disabled when its canonical ID appears in `disabledProviders` OR when legacy `disabledModels` contains `"*"` under the provider's ID or alias.

#### Scenario: Toggling a noAuth provider persists canonical ID without touching per-model disables
- **WHEN** an operator disables `'OpenCode Free'` (`opencode`) via `PATCH /api/settings` with `disabledProviders: ["opencode"]` and later re-enables it with `disabledProviders: []`
- **THEN** `settings.disabledProviders` stores canonical `"opencode"` while disabled and removes it when re-enabled
- **AND** any per-model entries previously stored in `disabledModels` for `oc` or `opencode` remain untouched.

#### Scenario: Legacy disabledModels wildcard remains honored on read
- **WHEN** `disabledModels` contains `{ opencode: ["*"] }` or `{ oc: ["*"] }` while `settings.disabledProviders` is empty
- **THEN** `isProviderDisabled("opencode", { disabledProviders, disabledModels })` returns `true`
- **AND** `/api/v1/models` skips live catalog fetches and omits `opencode` models.

### Requirement: Dashboard Enable and Disable Toggles for All Visible NoAuth Providers
The dashboard SHALL render an enable/disable `<Toggle>` control for every visible `noAuth` provider across `/dashboard/providers`, `/dashboard/media-providers/[kind]`, `/dashboard/media-providers/web`, and `NoAuthProxyCard`, reflecting `Disabled` status and `"inactive"` status-filter classification when disabled and `Ready` / `"active"` when enabled.

#### Scenario: Disabling OpenCode Free from Providers grid and NoAuthProxyCard
- **WHEN** a user views `/dashboard/providers` or `/dashboard/providers/opencode`
- **THEN** `'OpenCode Free'` renders a `<Toggle>` switch even with zero rows in `providerConnections`
- **AND** toggling it OFF persists `"opencode"` to `settings.disabledProviders`, dims the card with a `Disabled` badge, classifies it under the `Inactive` status filter, and demotes it below active providers in sort order.

#### Scenario: Disabling a media or System One noAuth provider
- **WHEN** a user toggles OFF `ollaya` on `/dashboard/media-providers/systemone`, `edge-tts` on `/dashboard/media-providers/tts`, or `searxng` on `/dashboard/media-providers/web`
- **THEN** the card updates to `Disabled` status (taking precedence over `Ready`) and persists the canonical provider ID to `settings.disabledProviders`.

### Requirement: Additive Disabled Providers Snapshot and Catalog Exclusion
`GET /api/providers` SHALL include an additive `disabledProviders` string array alongside `connections`, and `ModelSelectModal`, `selectableModels`, `/api/v1/models`, and `/api/models` SHALL exclude models belonging to any disabled `noAuth` provider.

#### Scenario: Disabled OpenCode Free is absent from model pickers and /v1/models
- **WHEN** `settings.disabledProviders` includes `"opencode"`
- **THEN** `GET /api/providers` returns `disabledProviders: ["opencode"]` alongside existing `connections`
- **AND** `ModelSelectModal`, `buildSelectableModelGroups`, `/api/v1/models`, and `/api/models` exclude all `opencode` (`oc/*`) models without issuing an upstream live catalog fetch for `opencode`.

### Requirement: Runtime Dispatch Refusal with System One Hop 2 Failover Isolation
Runtime handlers SHALL refuse direct requests targeting a disabled `noAuth` provider across chat (`auth.js`), System One (`systemone.js`), Smart Router (`systemoneRouter.js`), and media `noAuth` endpoints (`tts.js`, `stt.js`, `search.js`, `fetch.js`, `imageGeneration.js`, `videoGeneration.js`), while preserving `SYSTEMONE_FAILOVER` Hop 2 (`opencode-zen/jev-1.13-free`) unaffected when `opencode` (`'OpenCode Free'`) is disabled.

#### Scenario: Direct chat and System One requests to disabled OpenCode Free are refused
- **WHEN** `settings.disabledProviders` includes `"opencode"` and a client sends `POST /v1/chat/completions` for `oc/big-pickle` or `POST /v1/systemone` for `opencode/jev-1.13-free`
- **THEN** `getProviderCredentials("opencode")` returns `null` (causing chat to reject with HTTP 400 or fall through in combos) and `handleSystemone` rejects with HTTP 400 indicating the provider is disabled.

#### Scenario: Direct media noAuth request to disabled provider is refused
- **WHEN** `settings.disabledProviders` includes `"edge-tts"` or `"searxng"` and a client sends a direct request to that provider
- **THEN** the corresponding handler rejects the request with HTTP 400 before invoking the upstream core handler.

#### Scenario: Disabling OpenCode Free preserves Ollaya System One Hop 2 OpenCode Zen failover
- **WHEN** `settings.disabledProviders` includes `"opencode"`, local `ollaya` fails, and OpenRouter Hop 1 is unavailable or fails
- **THEN** `handleSystemoneCore` still dispatches Hop 2 to `opencode-zen/jev-1.13-free` using its inline `{ accessToken: "public" }` failover config without consulting `getProviderCredentials("opencode")`
- **AND** returns HTTP 200 with `servedBy.provider === "opencode-zen"`.
