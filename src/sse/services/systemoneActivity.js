import * as usageDb from "@/lib/usageDb.js";

/**
 * Create an `onAttemptStart` lifecycle callback for `handleSystemoneCore`
 * that wraps each upstream attempt in `trackPendingRequest` so `/api/usage/stream`
 * emits real-time SSE `event: activity` updates across primary and failover hops.
 *
 * @param {Function} [trackFn]
 */
export function createSystemoneAttemptTracker(trackFn) {
  return ({ provider, model, connectionId = null } = {}) => {
    if (!provider || !model) return null;
    let pending = null;
    try {
      const tracker = typeof trackFn === "function" ? trackFn : usageDb.trackPendingRequest;
      if (typeof tracker !== "function") return null;
      pending = tracker(model, provider, connectionId, true, false, "systemone");
    } catch {
      return null;
    }
    return (failed = false) => {
      pending?.finish?.(Boolean(failed));
    };
  };
}
