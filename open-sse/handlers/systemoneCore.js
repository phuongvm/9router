import { createErrorResult, parseUpstreamError, formatProviderError } from "../utils/error.js";
import { HTTP_STATUS, FETCH_CONNECT_TIMEOUT_MS } from "../config/runtimeConfig.js";
import { PROVIDER_MEDIA } from "../providers/index.js";
import { getModelMeta, getModelUpstreamId } from "../config/providerModels.js";
import { generateSessionId } from "../executors/opencode-zen.js";
import {
  SYSTEMONE_FAILOVER,
  SYSTEMONE_OPENCODE_PROVIDERS,
  isSystemoneContextOverflowError,
} from "../config/systemoneConfig.js";

function createAttemptSignal(callerSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  let timer = null;

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason || new Error("System One request aborted by caller"));
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      onCallerAbort();
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  if (!controller.signal.aborted && Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      const err = new Error(`The operation was aborted due to timeout (${timeoutMs}ms)`);
      err.name = "TimeoutError";
      controller.abort(err);
    }, timeoutMs);
    timer?.unref?.();
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (callerSignal) {
        callerSignal.removeEventListener("abort", onCallerAbort);
      }
    },
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validate System One request payload at the trust boundary.
 * Decision models (Clef, Jev, Drex) take `questions`; extraction models such as
 * Cloudflare `@cf/cloudflare/clairic` declare `payloadShape: "fields"` and take
 * `fields` instead. Unregistered custom models accept either map shape.
 */
export function validateSystemonePayload(body, provider, model, customPayloadShape = null) {
  if (!body || body.state === undefined || body.state === null) {
    return "Missing required field: state";
  }
  const meta = provider && model ? getModelMeta(provider, model) : null;
  const shape = customPayloadShape || meta?.payloadShape || (meta ? "questions" : null);
  if (shape === "fields") {
    if (!isPlainObject(body.fields)) {
      return "Missing required field: fields";
    }
    return null;
  }
  if (shape === "questions") {
    if (!isPlainObject(body.questions)) {
      return "Missing required field: questions";
    }
    return null;
  }
  if (!isPlainObject(body.questions) && !isPlainObject(body.fields)) {
    return "Missing required field: questions";
  }
  return null;
}

/**
 * Resolve the System One URL. A saved host override is joined with the registry
 * `path` (e.g. "/v1/systemone") without doubling a "/v1" or "/v1/systemone" the
 * user already included. Without `path`, the override is used as a full URL.
 */
export function buildSystemoneUrl(override, cfg) {
  const base = override?.trim();
  if (!base) return cfg?.baseUrl;
  if (!cfg?.path) return base;
  const host = base.replace(/\/+$/, "");
  const path = cfg.path.replace(/\/+$/, "");
  if (host.endsWith(path)) return host;
  const prefix = path.slice(0, path.lastIndexOf("/"));
  if (prefix && host.endsWith(prefix)) return host + path.slice(prefix.length);
  return host + path;
}

/**
 * Core System One (Jev) handler — native decision payload pass-through.
 * URL/headers come from the registry's systemoneConfig; body and JSON response
 * are forwarded untouched (decision models have no chat translation layer), except that
 * Cloudflare's { result } envelope is unwrapped.
 *
 * @returns {Promise<{ success: boolean, response: Response, usage?: object, servedBy?: object, servedConnectionId?: string, aborted?: boolean, status?: number, error?: string }>}
 */
export async function handleSystemoneCore({
  body,
  modelInfo,
  credentials,
  resolveCredentials = null,
  onAttemptStart = null,
  log,
  onRequestSuccess,
  signal,
  failoverFrom = null,
}) {
  const { provider, model, upstreamModelId: customUpstreamModelId, payloadShape: customPayloadShape } = modelInfo;
  const initialCfg = PROVIDER_MEDIA[provider]?.systemoneConfig;
  let initialTargetUrl = buildSystemoneUrl(credentials?.providerSpecificData?.baseUrl, initialCfg);
  if (!initialTargetUrl) {
    return createErrorResult(
      HTTP_STATUS.BAD_REQUEST,
      `Provider '${provider}' does not support System One.`
    );
  }
  // Cloudflare-style endpoints embed the account and model in the path.
  if (initialTargetUrl.includes("{accountId}")) {
    const accountId = credentials?.providerSpecificData?.accountId;
    if (!accountId) {
      return createErrorResult(
        HTTP_STATUS.BAD_REQUEST,
        `Provider '${provider}' requires accountId in providerSpecificData.`
      );
    }
    initialTargetUrl = initialTargetUrl.replace("{accountId}", accountId);
  }
  if (initialTargetUrl.includes("{model}")) {
    initialTargetUrl = initialTargetUrl.replace(/\{model\}/g, model);
  }

  // Validate input at the trust boundary; field/question schema details are upstream's job.
  const payloadError = validateSystemonePayload(body, provider, model, customPayloadShape);
  if (payloadError) {
    return createErrorResult(HTTP_STATUS.BAD_REQUEST, payloadError);
  }

  if (signal?.aborted) {
    log?.debug?.("SYSTEMONE", "Request aborted by caller before fetch");
    return {
      ...createErrorResult(HTTP_STATUS.REQUEST_TIMEOUT, "System One request aborted"),
      aborted: true,
    };
  }

  const customSelector = typeof customUpstreamModelId === "string" && customUpstreamModelId.trim()
    ? customUpstreamModelId.trim()
    : null;

  const failoverCfg = SYSTEMONE_FAILOVER[provider];
  const configuredHops = Array.isArray(failoverCfg?.hops)
    ? failoverCfg.hops
    : failoverCfg?.next
      ? [failoverCfg.next]
      : [];

  const attempts = [
    {
      provider,
      model,
      label: failoverCfg?.label || provider,
      scope: "Local",
      credentials,
      requiresCredentials: false,
      timeoutMs: failoverCfg?.timeoutMs ?? FETCH_CONNECT_TIMEOUT_MS,
      statuses: failoverCfg?.statuses || null,
      overflowStatuses: failoverCfg?.overflowStatuses || null,
    },
    ...configuredHops.map((hop) => ({
      provider: hop.provider,
      model: hop.model,
      label: hop.label || hop.provider,
      scope: hop.scope || "Cloud",
      credentials: hop.credentials || null,
      requiresCredentials: Boolean(hop.requiresCredentials),
      timeoutMs: hop.timeoutMs ?? FETCH_CONNECT_TIMEOUT_MS,
      statuses: hop.statuses || null,
      overflowStatuses: hop.overflowStatuses || null,
    })),
  ];

  const failedAttempts = failoverFrom ? [failoverFrom] : [];

  for (let i = 0; i < attempts.length; i += 1) {
    const current = attempts[i];
    const nextAttempt = attempts[i + 1] || null;
    let attemptCredentials = current.credentials;
    let attemptCfg = initialCfg;
    let attemptUrl = initialTargetUrl;

    if (i > 0) {
      if (signal?.aborted) {
        log?.debug?.("SYSTEMONE", "Request aborted by caller before failover hop");
        return {
          ...createErrorResult(HTTP_STATUS.REQUEST_TIMEOUT, "System One request aborted"),
          aborted: true,
        };
      }

      if (current.requiresCredentials) {
        let resolved = null;
        if (typeof resolveCredentials === "function") {
          try {
            resolved = await resolveCredentials(current.provider, current.model);
          } catch {
            resolved = null;
          }
        }
        if (signal?.aborted) {
          log?.debug?.("SYSTEMONE", "Request aborted by caller during credential resolution");
          return {
            ...createErrorResult(HTTP_STATUS.REQUEST_TIMEOUT, "System One request aborted"),
            aborted: true,
          };
        }
        const hasToken = Boolean(resolved && !resolved.allRateLimited && (resolved.apiKey || resolved.accessToken));
        if (!hasToken) {
          const reason = resolved?.allRateLimited ? "all credentials rate limited" : "no credentials available";
          if (nextAttempt) {
            failedAttempts.push({ provider: current.provider, model: current.model, reason });
            log?.warn?.(
              "SYSTEMONE",
              `${current.scope} ${current.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}`
            );
            continue;
          }
          return createErrorResult(HTTP_STATUS.BAD_GATEWAY, `No credentials available for ${current.provider}`);
        }
        attemptCredentials = resolved;
      }

      attemptCfg = PROVIDER_MEDIA[current.provider]?.systemoneConfig;
      attemptUrl = buildSystemoneUrl(attemptCredentials?.providerSpecificData?.baseUrl, attemptCfg);
      if (!attemptUrl) {
        if (nextAttempt) {
          const reason = "missing System One endpoint configuration";
          failedAttempts.push({ provider: current.provider, model: current.model, reason });
          log?.warn?.(
            "SYSTEMONE",
            `${current.scope} ${current.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}`
          );
          continue;
        }
        return createErrorResult(
          HTTP_STATUS.BAD_REQUEST,
          `Provider '${current.provider}' does not support System One.`
        );
      }
      if (attemptUrl.includes("{accountId}")) {
        const accountId = attemptCredentials?.providerSpecificData?.accountId;
        if (!accountId) {
          if (nextAttempt) {
            const reason = "missing accountId in providerSpecificData";
            failedAttempts.push({ provider: current.provider, model: current.model, reason });
            log?.warn?.(
              "SYSTEMONE",
              `${current.scope} ${current.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}`
            );
            continue;
          }
          return createErrorResult(
            HTTP_STATUS.BAD_REQUEST,
            `Provider '${current.provider}' requires accountId in providerSpecificData.`
          );
        }
        attemptUrl = attemptUrl.replace("{accountId}", accountId);
      }
      if (attemptUrl.includes("{model}")) {
        attemptUrl = attemptUrl.replace(/\{model\}/g, current.model);
      }
    }

    // noAuth free lanes carry accessToken from the credential stub.
    const token = attemptCredentials?.apiKey || attemptCredentials?.accessToken;
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(attemptCfg?.headers || {}),
      // Zen lanes expect the official client session header; other providers don't need it.
      ...(SYSTEMONE_OPENCODE_PROVIDERS.has(current.provider) ? { "x-opencode-session": generateSessionId() } : {}),
    };
    // Apply customUpstreamModelId strictly on primary attempt (i === 0) so overrides never leak onto failover hops.
    const upstreamModel = i === 0 && customSelector
      ? customSelector
      : getModelUpstreamId(current.provider, current.model) || current.model;
    const requestBody = { ...body, model: upstreamModel };

    log?.debug?.("SYSTEMONE", `${current.provider.toUpperCase()} | ${current.model}`);

    let onAttemptEnd = null;
    if (typeof onAttemptStart === "function") {
      try {
        onAttemptEnd = onAttemptStart({
          provider: current.provider,
          model: current.model,
          connectionId: attemptCredentials?.connectionId ?? null,
          attemptIndex: i,
        });
      } catch {
        onAttemptEnd = null;
      }
    }

    let attemptFailed = true;
    try {
      const attempt = createAttemptSignal(signal, current.timeoutMs);
      let providerResponse;
      try {
        providerResponse = await fetch(attemptUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(requestBody),
          signal: attempt.signal,
        });
      } catch (error) {
        if (signal?.aborted) {
          attemptFailed = false;
          log?.debug?.("SYSTEMONE", "Request aborted by caller");
          return {
            ...createErrorResult(
              HTTP_STATUS.REQUEST_TIMEOUT,
              error?.message || "System One request aborted"
            ),
            aborted: true,
          };
        }
        if (nextAttempt) {
          const isTimeout = attempt.didTimeout() || error?.name === "TimeoutError";
          const reason = isTimeout
            ? `timed out after ${current.timeoutMs}ms at ${attemptUrl}`
            : `unreachable at ${attemptUrl} (${error.message})`;
          failedAttempts.push({ provider: current.provider, model: current.model, reason });
          log?.warn?.(
            "SYSTEMONE",
            `${current.scope} ${current.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}`
          );
          continue;
        }
        const errMsg = formatProviderError(error, current.provider, current.model, HTTP_STATUS.BAD_GATEWAY);
        log?.debug?.("SYSTEMONE", `Fetch error: ${errMsg}`);
        return createErrorResult(HTTP_STATUS.BAD_GATEWAY, errMsg);
      } finally {
        attempt.cleanup();
      }

      if (!providerResponse.ok) {
        if (signal?.aborted) {
          attemptFailed = false;
          return {
            ...createErrorResult(HTTP_STATUS.REQUEST_TIMEOUT, "System One request aborted"),
            aborted: true,
          };
        }
        if (nextAttempt && Array.isArray(current.statuses) && current.statuses.includes(providerResponse.status)) {
          const reason = `returned status ${providerResponse.status}`;
          failedAttempts.push({ provider: current.provider, model: current.model, reason });
          log?.warn?.(
            "SYSTEMONE",
            `${current.scope} ${current.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}`
          );
          continue;
        }
        const { statusCode, message } = await parseUpstreamError(providerResponse);
        if (signal?.aborted) {
          attemptFailed = false;
          return {
            ...createErrorResult(HTTP_STATUS.REQUEST_TIMEOUT, "System One request aborted"),
            aborted: true,
          };
        }
        if (
          nextAttempt &&
          Array.isArray(current.overflowStatuses) &&
          current.overflowStatuses.includes(statusCode) &&
          isSystemoneContextOverflowError(statusCode, message)
        ) {
          const reason = `returned status ${statusCode} (context overflow: ${message})`;
          failedAttempts.push({ provider: current.provider, model: current.model, reason });
          log?.warn?.(
            "SYSTEMONE",
            `${current.scope} ${current.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}`
          );
          continue;
        }
        const errMsg = formatProviderError(new Error(message), current.provider, current.model, statusCode);
        log?.debug?.("SYSTEMONE", `Provider error: ${errMsg}`);
        return createErrorResult(statusCode, errMsg);
      }

      let responseBody;
      try {
        responseBody = await providerResponse.json();
      } catch {
        if (signal?.aborted) {
          attemptFailed = false;
          return {
            ...createErrorResult(HTTP_STATUS.REQUEST_TIMEOUT, "System One request aborted"),
            aborted: true,
          };
        }
        if (nextAttempt) {
          const reason = "returned invalid JSON";
          failedAttempts.push({ provider: current.provider, model: current.model, reason });
          log?.warn?.(
            "SYSTEMONE",
            `${current.scope} ${current.label} ${reason}. Failing over to ${nextAttempt.provider}/${nextAttempt.model}`
          );
          continue;
        }
        return createErrorResult(HTTP_STATUS.BAD_GATEWAY, `Invalid JSON response from ${current.provider}`);
      }

      // Cloudflare's REST API wraps the answer as { result: {...}, success, errors, messages }.
      // Callers speak System One, so hand them the inner result like any other provider's.
      if (responseBody?.result?.answers && !responseBody.answers) {
        responseBody = responseBody.result;
      }

      attemptFailed = false;
      if (i === 0 && onRequestSuccess) await onRequestSuccess();

      const usage = responseBody?.usage;
      const prompt_tokens =
        usage?.input_tokens ?? usage?.prompt_tokens ?? (body?.state ? Math.max(1, Math.ceil(body.state.length / 4)) : 1);
      const completion_tokens = usage?.output_tokens ?? usage?.completion_tokens ?? 0;
      const didFailover = failedAttempts.length > 0;
      const servedConnectionId = i > 0 ? attemptCredentials?.connectionId : undefined;

      return {
        success: true,
        responseBody,
        usage: {
          prompt_tokens,
          completion_tokens,
          total_tokens: prompt_tokens + completion_tokens,
        },
        servedBy: {
          provider: current.provider,
          model: current.model,
          failover: didFailover,
          ...(didFailover ? { failoverFrom: failedAttempts[0] } : {}),
          ...(failedAttempts.length > 1 ? { failoverChain: failedAttempts } : {}),
        },
        ...(servedConnectionId ? { servedConnectionId } : {}),
        response: new Response(JSON.stringify(responseBody), {
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }),
      };
    } finally {
      if (typeof onAttemptEnd === "function") {
        try {
          onAttemptEnd(signal?.aborted ? false : attemptFailed);
        } catch {
          // Activity tracking callback must never disrupt System One dispatch
        }
      }
    }
  }

  return createErrorResult(HTTP_STATUS.BAD_GATEWAY, "System One dispatch exhausted all attempts");
}
