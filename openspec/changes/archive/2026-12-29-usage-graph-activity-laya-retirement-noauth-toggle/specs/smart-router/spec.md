## MODIFIED Requirements

### Requirement: NoAuth Provider Dispatch in Smart Router
The `resolveSmartChoice` dispatcher SHALL support enabled unauthenticated local decision engines (`noAuth: true` or `authType: "none"`) without requiring stored credentials in the local database, and SHALL fail open to `null` if the configured `noAuth` router provider is disabled in `settings.disabledProviders`.

#### Scenario: Dispatching router choice to Ollaya
- **WHEN** a combo request evaluates Smart Router targeting `ollaya/pplx-decider:flash-fp16` and `ollaya` is not disabled
- **THEN** `resolveSmartChoice` forwards the choice query to `handleSystemoneCore` with `credentials: null`
- **AND** does not log a missing credentials warning or abort evaluation.

#### Scenario: Skipping disabled noAuth router provider cleanly
- **WHEN** a combo request evaluates Smart Router targeting `ollaya/pplx-decider:flash-fp16` while `settings.disabledProviders` includes `"ollaya"`
- **THEN** `resolveSmartChoice` logs a disabled-provider warning and returns `null` without calling `handleSystemoneCore`
- **AND** combo chat falls back to static model ordering.

### Requirement: Surface Local Decision Engines in UI Router Picker
The `ModelSelectModal` component SHALL include enabled registered System One decision engines with `noAuth: true` when `kindFilter="systemone"` is active, excluding retired `laya` (`p998`) and any provider disabled via `settings.disabledProviders`.

#### Scenario: Opening System One Router Model modal
- **WHEN** a user opens the Router Model selector on the Combos page with `ollaya` enabled
- **THEN** `ollaya` decision models appear in the available model list while retired `laya` does not appear
- **AND** `ollaya` models are selectable as the combo's `routerModel`.
