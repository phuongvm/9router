import { getProviderCredentials } from "./auth.js";
import { checkAndRefreshToken } from "./tokenRefresh.js";

/**
 * Read-only credential lookup for intermediate System One cloud failover hops.
 * Resolves and refreshes stored provider credentials without mutating connection
 * availability (`markAccountUnavailable` is never called) and fails open to `null`
 * on unexpected DB/refresh errors so dispatch falls through to the next hop.
 */
export async function resolveSystemoneHopCredentials(provider, model) {
  try {
    const credentials = await getProviderCredentials(provider, new Set(), model);
    if (!credentials || credentials.allRateLimited) return credentials || null;
    return await checkAndRefreshToken(provider, credentials);
  } catch {
    return null;
  }
}
