// System One (decision models) routing config — consumed by handlers/systemoneCore.js

// Default System One model that decides Smart Router combo routing (local Ollaya engine).
export const DEFAULT_SYSTEMONE_ROUTER_MODEL = "ollaya/pplx-decider:flash-fp16";

function parsePositiveIntTimeoutMs(raw, def) {
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : def;
  }
  if (typeof raw !== "string") return def;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return def;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) && n > 0 ? n : def;
}

/**
 * Parse a positive integer timeout override (ms) for local System One providers.
 * Falls back to `def` (5000ms) for empty, zero, negative, or non-integer inputs.
 */
export function resolveSystemoneLocalTimeoutMs(raw = process.env.SYSTEMONE_LOCAL_TIMEOUT_MS, def = 5000) {
  return parsePositiveIntTimeoutMs(raw, def);
}

/**
 * Parse a positive integer timeout override (ms) for intermediate cloud System One failover hops.
 * Falls back to `def` (2000ms) for empty, zero, negative, or non-integer inputs.
 */
export function resolveSystemoneCloudHopTimeoutMs(raw = process.env.SYSTEMONE_CLOUD_HOP_TIMEOUT_MS, def = 2000) {
  return parsePositiveIntTimeoutMs(raw, def);
}

export const SYSTEMONE_LOCAL_TIMEOUT_MS = resolveSystemoneLocalTimeoutMs();
export const SYSTEMONE_CLOUD_HOP_TIMEOUT_MS = resolveSystemoneCloudHopTimeoutMs();

export const SYSTEMONE_OVERFLOW_422_PATTERN =
  /\b(?:over\s+the\s+\d+[- ]token\s+limit|exceeds?\s+(?:the\s+)?(?:max(?:imum)?\s+)?(?:context|token)\s*(?:length|window|limit)?|context(?:_|\s+)(?:length|window)\s+(?:exceeded|limit)|token\s+limit|too\s+many\s+tokens)\b/i;

export function isSystemoneContextOverflowError(status, message) {
  if (status !== 422) return false;
  return typeof message === "string" && SYSTEMONE_OVERFLOW_422_PATTERN.test(message);
}

/**
 * Local System One failover table.
 * - `ollaya`: ordered 2-hop hybrid cloud ladder (`openrouter/perplexity/pplx-decider-v1.3:free`
 *   -> `opencode-zen/jev-1.13-free`) with selective >8K HTTP 422 overflow routing.
 * - `laya`: 1-hop failover to `opencode-zen/jev-1.13-free` (preserves 9ROUTER-INV-7).
 */
export const SYSTEMONE_FAILOVER = {
  ollaya: {
    label: "Ollaya",
    timeoutMs: SYSTEMONE_LOCAL_TIMEOUT_MS,
    statuses: [500, 502, 503, 504],
    overflowStatuses: [422],
    hops: [
      {
        label: "OpenRouter",
        provider: "openrouter",
        model: "perplexity/pplx-decider-v1.3:free",
        requiresCredentials: true,
        timeoutMs: SYSTEMONE_CLOUD_HOP_TIMEOUT_MS,
        statuses: [401, 403, 404, 429, 500, 502, 503, 504],
      },
      {
        label: "OpenCode Zen",
        provider: "opencode-zen",
        model: "jev-1.13-free",
        credentials: { accessToken: "public" },
      },
    ],
  },
  laya: {
    label: "Laya",
    timeoutMs: SYSTEMONE_LOCAL_TIMEOUT_MS,
    statuses: [502, 503, 504],
    // noAuth free lane: accessToken "public" is the credential stub.
    next: { provider: "opencode-zen", model: "jev-1.13-free", credentials: { accessToken: "public" } },
  },
};

// Zen lanes expect the official client session header (x-opencode-session).
export const SYSTEMONE_OPENCODE_PROVIDERS = new Set(["opencode", "opencode-zen"]);
