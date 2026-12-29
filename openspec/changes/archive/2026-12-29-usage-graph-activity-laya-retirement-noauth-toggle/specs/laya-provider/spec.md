## REMOVED Requirements

### Requirement: Laya Provider Registration in 9Router
**Reason**: Legacy local ONNX provider `laya` (`p998`, `'Laya System One (Local GPU)'`, `:8000`) has been superseded by active `ollaya` (`p997`, `'Ollaya System One (Local GPU)'`, `:11435`) with 2-hop hybrid cloud failover.
**Migration**: Route local System One decision workloads to `ollaya/pplx-decider:flash-fp16` (or another registered `ollaya/*` model). Note: `ollama-local` embedding models named `laya*` remain unaffected.

### Requirement: Laya Model Resolution
**Reason**: Retired alongside provider `laya` (`p998`).
**Migration**: Replace `laya/laya-auto`, `laya/english`, `laya/multilingual`, and `laya/typed-decisions` with `ollaya/pplx-decider:flash-fp16` or `openrouter/perplexity/pplx-decider-v1.3:free`.

### Requirement: Automated Fallback to Cloud Jev
**Reason**: Replaced by the 2-hop hybrid failover ladder configured on `ollaya` (`openrouter/perplexity/pplx-decider-v1.3:free` -> `opencode-zen/jev-1.13-free`) in `systemone-dispatch`.
**Migration**: Use `ollaya/*` for automated local-to-cloud System One failover.

### Requirement: Unauthenticated Local LAN Dispatch
**Reason**: Local `noAuth` System One dispatch is now owned by `ollaya` (`p997`) and governed by `smart-router`, `systemone-dispatch`, and `noauth-provider-availability`.
**Migration**: Use `ollaya` (`OLLAYA_SYSTEMONE_URL`) for unauthenticated local LAN System One dispatch.
