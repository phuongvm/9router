import { afterEach, describe, expect, it, vi } from "vitest";
import REGISTRY from "../../open-sse/providers/registry/index.js";
import { PROVIDER_MEDIA } from "../../open-sse/providers/index.js";
import { AI_PROVIDERS, getProvidersByKind } from "@/shared/constants/providers";
import { getProviderIconSrc } from "@/shared/utils/providerIcon.js";
import { handleSystemoneCore } from "../../open-sse/handlers/systemoneCore.js";
import {
  SYSTEMONE_CLOUD_HOP_TIMEOUT_MS,
  SYSTEMONE_FAILOVER,
  SYSTEMONE_LOCAL_TIMEOUT_MS,
  SYSTEMONE_OVERFLOW_422_PATTERN,
  isSystemoneContextOverflowError,
  resolveSystemoneCloudHopTimeoutMs,
  resolveSystemoneLocalTimeoutMs,
} from "../../open-sse/config/systemoneConfig.js";
import { readFileSync } from "node:fs";

const OLLAYA_HOST = "192.168.100.130:11435";
const OPENROUTER_URL = "openrouter.ai/api/v1/systemone";
const ZEN_URL = "opencode.ai/zen/v1/systemone";

const body = { state: "test state", questions: { q: { type: "noul", instructions: "test" } } };
const ok = (payload) =>
  new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });

function abortableHangFetch(init) {
  return new Promise((_, reject) => {
    const abortErr = () => {
      const reason = init?.signal?.reason;
      if (reason instanceof Error) return reason;
      const err = new Error("The operation was aborted.");
      err.name = "AbortError";
      return err;
    };
    if (init?.signal?.aborted) {
      reject(abortErr());
      return;
    }
    init?.signal?.addEventListener("abort", () => reject(abortErr()), { once: true });
  });
}

describe("Ollaya System One provider (registry)", () => {
  const entry = REGISTRY.find((e) => e.id === "ollaya");

  it("is registered as a noAuth local System One provider", () => {
    expect(entry).toBeDefined();
    expect(entry.category).toBe("apikey");
    expect(entry.authType).toBe("none");
    expect(entry.noAuth).toBe(true);
    expect(entry.serviceKinds).toEqual(["systemone"]);
    expect(PROVIDER_MEDIA["ollaya"]?.systemoneConfig?.baseUrl).toBe(`http://${OLLAYA_HOST}/v1/systemone`);
  });

  it("appears in getProvidersByKind('systemone') with alias ollaya", () => {
    const found = getProvidersByKind("systemone").find((p) => p.id === "ollaya");
    expect(found).toBeDefined();
    expect(found.alias).toBe("ollaya");
  });

  it("uses 'Ollaya Local' branding, ollaya.dev website, and valid 128x128 RGBA PNG icon", () => {
    expect(entry.display?.name).toBe("Ollaya Local");
    expect(entry.display?.website).toBe("https://ollaya.dev");
    expect(AI_PROVIDERS.ollaya?.name).toBe("Ollaya Local");
    expect(getProviderIconSrc("ollaya")).toBe("/providers/ollaya.png");

    const png = readFileSync(new URL("../../public/providers/ollaya.png", import.meta.url));
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(png.subarray(12, 16).toString("ascii")).toBe("IHDR");
    expect(png.readUInt32BE(16)).toBe(128);
    expect(png.readUInt32BE(20)).toBe(128);
    expect(png[25]).toBe(6); // RGBA color type
  });

  it("exposes the System-1 decision models", () => {
    const ids = entry.models.map((m) => m.id);
    expect(ids).toEqual([
      "pplx-decider:flash-fp16",
      "jeb:4b",
      "d1:3b",
      "d3:mini",
      "credence:e4b-calibrated",
    ]);
    expect(entry.models.every((m) => m.kind === "systemone")).toBe(true);
  });

  it("does not register retired legacy laya provider (p998)", () => {
    expect(REGISTRY.find((e) => e.id === "laya")).toBeUndefined();
  });

  it("documents failover to openrouter/perplexity/pplx-decider-v1.3:free then opencode-zen/jev-1.13-free in ollaya notice", () => {
    expect(entry.display?.notice?.text).toContain("openrouter/perplexity/pplx-decider-v1.3:free");
    expect(entry.display?.notice?.text).toContain("opencode-zen/jev-1.13-free");
    expect(entry.display?.notice?.text).not.toContain("laya/typed-decisions");
  });

  it("exposes Perplexity Decider v1.3 free System One models under openrouter alongside typesafe/jev-1.13", () => {
    const openrouter = REGISTRY.find((e) => e.id === "openrouter");
    expect(openrouter).toBeDefined();
    const systemoneModels = (openrouter.models || []).filter((m) => m.kind === "systemone").map((m) => m.id);
    expect(systemoneModels).toContain("typesafe/jev-1.13");
    expect(systemoneModels).toContain("perplexity/pplx-decider-v1.3:free");
    expect(systemoneModels).toContain("perplexity/pplx-decider-flash-v1.3:free");
  });
});

describe("System One failover topology lives in open-sse/config (AGENTS.md: no hardcode outside config/)", () => {
  it("SYSTEMONE_FAILOVER defines 2-hop ollaya ladder (openrouter -> opencode-zen), selective 422 overflow, and omits retired laya", () => {
    expect(SYSTEMONE_LOCAL_TIMEOUT_MS).toBe(5000);
    expect(SYSTEMONE_CLOUD_HOP_TIMEOUT_MS).toBe(2000);
    expect(SYSTEMONE_FAILOVER.openrouter).toBeUndefined();
    expect(SYSTEMONE_FAILOVER.laya).toBeUndefined();

    expect(SYSTEMONE_FAILOVER.ollaya.label).toBe("Ollaya");
    expect(SYSTEMONE_FAILOVER.ollaya.timeoutMs).toBe(5000);
    expect(SYSTEMONE_FAILOVER.ollaya.statuses).toEqual([500, 502, 503, 504]);
    expect(SYSTEMONE_FAILOVER.ollaya.overflowStatuses).toEqual([422]);
    expect(SYSTEMONE_FAILOVER.ollaya.next).toBeUndefined();
    expect(SYSTEMONE_FAILOVER.ollaya.hops).toEqual([
      {
        label: "OpenRouter",
        provider: "openrouter",
        model: "perplexity/pplx-decider-v1.3:free",
        requiresCredentials: true,
        timeoutMs: 2000,
        statuses: [401, 403, 404, 429, 500, 502, 503, 504],
      },
      {
        label: "OpenCode Zen",
        provider: "opencode-zen",
        model: "jev-1.13-free",
        credentials: { accessToken: "public" },
      },
    ]);
  });

  it("resolveSystemoneLocalTimeoutMs accepts valid positive integers and falls back to 5000 on invalid inputs", () => {
    expect(resolveSystemoneLocalTimeoutMs("3500")).toBe(3500);
    expect(resolveSystemoneLocalTimeoutMs(4200)).toBe(4200);
    expect(resolveSystemoneLocalTimeoutMs("")).toBe(5000);
    expect(resolveSystemoneLocalTimeoutMs("0")).toBe(5000);
    expect(resolveSystemoneLocalTimeoutMs("-500")).toBe(5000);
    expect(resolveSystemoneLocalTimeoutMs("abc")).toBe(5000);
    expect(resolveSystemoneLocalTimeoutMs("3500ms")).toBe(5000);
    expect(resolveSystemoneLocalTimeoutMs(undefined)).toBe(5000);
  });

  it("resolveSystemoneCloudHopTimeoutMs accepts valid positive integers and falls back to 2000 on invalid inputs", () => {
    expect(resolveSystemoneCloudHopTimeoutMs("1500")).toBe(1500);
    expect(resolveSystemoneCloudHopTimeoutMs(1800)).toBe(1800);
    expect(resolveSystemoneCloudHopTimeoutMs("")).toBe(2000);
    expect(resolveSystemoneCloudHopTimeoutMs("0")).toBe(2000);
    expect(resolveSystemoneCloudHopTimeoutMs("-250")).toBe(2000);
    expect(resolveSystemoneCloudHopTimeoutMs("abc")).toBe(2000);
    expect(resolveSystemoneCloudHopTimeoutMs("1500ms")).toBe(2000);
    expect(resolveSystemoneCloudHopTimeoutMs(undefined)).toBe(2000);
  });

  it("isSystemoneContextOverflowError matches HTTP 422 token/context overflow messages and rejects generic/schema 422s", () => {
    expect(SYSTEMONE_OVERFLOW_422_PATTERN).toBeInstanceOf(RegExp);
    expect(
      isSystemoneContextOverflowError(
        422,
        'question "q" needs 10081 tokens with the state, over the 8192-token limit'
      )
    ).toBe(true);
    expect(isSystemoneContextOverflowError(422, "Request exceeds maximum context length")).toBe(true);
    expect(isSystemoneContextOverflowError(422, "context_length exceeded")).toBe(true);
    expect(isSystemoneContextOverflowError(422, "Prompt exceeds token limit")).toBe(true);
    expect(isSystemoneContextOverflowError(422, "Input has too many tokens")).toBe(true);

    expect(isSystemoneContextOverflowError(422, "Input tag 'foo' does not match")).toBe(false);
    expect(isSystemoneContextOverflowError(422, "bad")).toBe(false);
    expect(isSystemoneContextOverflowError(422, "")).toBe(false);
    expect(isSystemoneContextOverflowError(422, null)).toBe(false);
    expect(
      isSystemoneContextOverflowError(
        400,
        'question "q" needs 10081 tokens with the state, over the 8192-token limit'
      )
    ).toBe(false);
    expect(
      isSystemoneContextOverflowError(
        500,
        'question "q" needs 10081 tokens with the state, over the 8192-token limit'
      )
    ).toBe(false);
  });

  it("systemoneCore.js carries no provider/model literals, src/ imports, or inline failover table", () => {
    const raw = readFileSync(new URL("../../open-sse/handlers/systemoneCore.js", import.meta.url), "utf8");
    const src = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const literal of [
      "ollaya",
      "laya",
      "openrouter",
      "opencode",
      "opencode-zen",
      "typed-decisions",
      "jev-1.13-free",
      "perplexity/pplx-decider-v1.3:free",
      "perplexity/pplx-decider-flash-v1.3:free",
      "public",
    ]) {
      expect(src).not.toContain(`"${literal}"`);
      expect(src).not.toContain(`'${literal}'`);
    }
    expect(src).not.toMatch(/from\s+["'](?:\.\.\/)+src\//);
    expect(src).not.toMatch(/from\s+["']@\//);
    expect(src).not.toMatch(/const SYSTEMONE_FAILOVER\s*=/);
    expect(src).toMatch(/from "\.\.\/config\/systemoneConfig\.js"/);
  });
});

describe("Ollaya 2-hop hybrid failover ladder, selective 422 overflow, AbortSignal & servedBy provenance", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("forwards to Ollaya with tag as body.model, no Authorization header, and direct servedBy provenance", async () => {
    const fetchMock = vi.fn(async () => ok({ model: "pplx-decider:flash-fp16", answers: {} }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
    });
    expect(res.success).toBe(true);
    expect(res.servedConnectionId).toBeUndefined();
    expect(res.servedBy).toEqual({
      provider: "ollaya",
      model: "pplx-decider:flash-fp16",
      failover: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`http://${OLLAYA_HOST}/v1/systemone`);
    expect(JSON.parse(init.body).model).toBe("pplx-decider:flash-fp16");
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("fails over to OpenRouter Hop 1 when Ollaya is unreachable and OpenRouter credentials are available", async () => {
    const log = { warn: vi.fn(), debug: vi.fn() };
    const resolveCredentials = vi.fn(async () => ({
      connectionId: "conn-or-1",
      apiKey: "sk-or-hop1-redacted",
    }));
    const fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) throw new Error(`connect ECONNREFUSED ${OLLAYA_HOST}`);
      if (url.includes(OPENROUTER_URL)) {
        return ok({
          model: "perplexity/pplx-decider-v1.3:free",
          answers: { q: { type: "noul", noul: 0.94 } },
          usage: { prompt_tokens: 18, completion_tokens: 4 },
        });
      }
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log,
    });

    expect(res.success).toBe(true);
    expect(resolveCredentials).toHaveBeenCalledWith("openrouter", "perplexity/pplx-decider-v1.3:free");
    expect(res.usage).toEqual({ prompt_tokens: 18, completion_tokens: 4, total_tokens: 22 });
    expect(res.servedConnectionId).toBe("conn-or-1");
    expect(res.servedBy).toEqual({
      provider: "openrouter",
      model: "perplexity/pplx-decider-v1.3:free",
      failover: true,
      failoverFrom: {
        provider: "ollaya",
        model: "pplx-decider:flash-fp16",
        reason: `unreachable at http://${OLLAYA_HOST}/v1/systemone (connect ECONNREFUSED ${OLLAYA_HOST})`,
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [orUrl, orInit] = fetchMock.mock.calls[1];
    expect(orUrl).toBe(`https://${OPENROUTER_URL}`);
    expect(orInit.headers.Authorization).toBe("Bearer sk-or-hop1-redacted");
    expect(JSON.parse(orInit.body)).toEqual({
      ...body,
      model: "perplexity/pplx-decider-v1.3:free",
    });
    expect(log.warn).toHaveBeenCalledWith(
      "SYSTEMONE",
      `Local Ollaya unreachable at http://${OLLAYA_HOST}/v1/systemone (connect ECONNREFUSED ${OLLAYA_HOST}). Failing over to openrouter/perplexity/pplx-decider-v1.3:free`
    );
  });

  it("aborts stalled local Ollaya at 5000ms and fails over to OpenRouter Hop 1 when credentials exist", async () => {
    vi.useFakeTimers();
    const log = { warn: vi.fn(), debug: vi.fn() };
    const resolveCredentials = vi.fn(async () => ({
      connectionId: "conn-or-timeout",
      apiKey: "sk-or-timeout-redacted",
    }));
    const fetchMock = vi.fn((url, init) => {
      if (url.includes(OLLAYA_HOST)) return abortableHangFetch(init);
      if (url.includes(OPENROUTER_URL)) {
        return Promise.resolve(ok({ model: "perplexity/pplx-decider-v1.3:free", answers: { q: { type: "noul", noul: 0.9 } } }));
      }
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const promise = handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log,
    });

    await vi.advanceTimersByTimeAsync(4999);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    const res = await promise;

    expect(res.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(log.warn).toHaveBeenCalledWith(
      "SYSTEMONE",
      `Local Ollaya timed out after 5000ms at http://${OLLAYA_HOST}/v1/systemone. Failing over to openrouter/perplexity/pplx-decider-v1.3:free`
    );
    expect(res.servedBy).toEqual({
      provider: "openrouter",
      model: "perplexity/pplx-decider-v1.3:free",
      failover: true,
      failoverFrom: {
        provider: "ollaya",
        model: "pplx-decider:flash-fp16",
        reason: `timed out after 5000ms at http://${OLLAYA_HOST}/v1/systemone`,
      },
    });
  });

  it.each([500, 502, 503, 504])("fails over to OpenRouter Hop 1 on Ollaya HTTP %i", async (status) => {
    const resolveCredentials = vi.fn(async () => ({ apiKey: "sk-or-5xx-redacted" }));
    const fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) return new Response(JSON.stringify({ error: "x", code: "MODEL_LOAD_FAILED" }), { status });
      if (url.includes(OPENROUTER_URL)) return ok({ model: "perplexity/pplx-decider-v1.3:free", answers: {} });
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "jeb:4b" },
      credentials: null,
      resolveCredentials,
      log: { warn: vi.fn(), debug: vi.fn() },
    });
    expect(res.success).toBe(true);
    expect(res.servedBy).toEqual({
      provider: "openrouter",
      model: "perplexity/pplx-decider-v1.3:free",
      failover: true,
      failoverFrom: {
        provider: "ollaya",
        model: "jeb:4b",
        reason: `returned status ${status}`,
      },
    });
    expect(fetchMock.mock.calls.map(([u]) => u.includes(OPENROUTER_URL))).toEqual([false, true]);
  });

  it("fails over to OpenRouter Hop 1 when Ollaya returns HTTP 422 over the 8192-token limit", async () => {
    const log = { warn: vi.fn(), debug: vi.fn() };
    const overflowMsg = 'question "q" needs 10081 tokens with the state, over the 8192-token limit';
    const resolveCredentials = vi.fn(async () => ({
      connectionId: "conn-or-262k",
      apiKey: "sk-or-overflow-redacted",
    }));
    const fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) {
        return new Response(JSON.stringify({ error: overflowMsg, code: "INVALID_REQUEST" }), { status: 422 });
      }
      if (url.includes(OPENROUTER_URL)) {
        return ok({ model: "perplexity/pplx-decider-v1.3:free", answers: { q: { type: "noul", noul: 0.85 } } });
      }
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log,
    });

    expect(res.success).toBe(true);
    expect(res.servedConnectionId).toBe("conn-or-262k");
    expect(res.servedBy).toEqual({
      provider: "openrouter",
      model: "perplexity/pplx-decider-v1.3:free",
      failover: true,
      failoverFrom: {
        provider: "ollaya",
        model: "pplx-decider:flash-fp16",
        reason: `returned status 422 (context overflow: ${overflowMsg})`,
      },
    });
    expect(log.warn).toHaveBeenCalledWith(
      "SYSTEMONE",
      `Local Ollaya returned status 422 (context overflow: ${overflowMsg}). Failing over to openrouter/perplexity/pplx-decider-v1.3:free`
    );
  });

  it.each([
    "Input tag 'foo' does not match",
    "bad",
  ])("does not fail over when Ollaya returns non-overflow HTTP 422 schema error (%s)", async (errText) => {
    const resolveCredentials = vi.fn();
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: errText, code: "INVALID_REQUEST" }), { status: 422 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "d1:3b" },
      credentials: null,
      resolveCredentials,
      log: { warn: vi.fn(), debug: vi.fn() },
    });
    expect(res.success).toBe(false);
    expect(res.status).toBe(422);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resolveCredentials).not.toHaveBeenCalled();
  });

  it.each([401, 403, 404, 429, 500, 502, 503, 504])(
    "cascades from OpenRouter Hop 1 HTTP %i to OpenCode Zen Hop 2 with failoverChain",
    async (orStatus) => {
      const log = { warn: vi.fn(), debug: vi.fn() };
      const resolveCredentials = vi.fn(async () => ({
        connectionId: "conn-or-1",
        apiKey: "sk-or-hop1-redacted",
      }));
      const fetchMock = vi.fn(async (url) => {
        if (url.includes(OLLAYA_HOST)) return new Response(JSON.stringify({ error: "down" }), { status: 503 });
        if (url.includes(OPENROUTER_URL)) return new Response(JSON.stringify({ error: { message: "upstream err" } }), { status: orStatus });
        if (url.includes(ZEN_URL)) return ok({ model: "jev-1.13-free", answers: {}, usage: { input_tokens: 9, output_tokens: 1 } });
        throw new Error(`unexpected url ${url}`);
      });
      vi.stubGlobal("fetch", fetchMock);

      const res = await handleSystemoneCore({
        body,
        modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
        credentials: null,
        resolveCredentials,
        log,
      });

      expect(res.success).toBe(true);
      expect(res.servedConnectionId).toBeUndefined();
      expect(res.servedBy).toEqual({
        provider: "opencode-zen",
        model: "jev-1.13-free",
        failover: true,
        failoverFrom: {
          provider: "ollaya",
          model: "pplx-decider:flash-fp16",
          reason: "returned status 503",
        },
        failoverChain: [
          {
            provider: "ollaya",
            model: "pplx-decider:flash-fp16",
            reason: "returned status 503",
          },
          {
            provider: "openrouter",
            model: "perplexity/pplx-decider-v1.3:free",
            reason: `returned status ${orStatus}`,
          },
        ],
      });
      const zenCall = fetchMock.mock.calls.find(([u]) => u.includes(ZEN_URL));
      expect(zenCall[1].headers.Authorization).toBe("Bearer public");
      expect(zenCall[1].headers["x-opencode-session"]).toBeDefined();
      expect(JSON.parse(zenCall[1].body).model).toBe("jev-1.13-free");
      expect(log.warn).toHaveBeenCalledWith(
        "SYSTEMONE",
        `Cloud OpenRouter returned status ${orStatus}. Failing over to opencode-zen/jev-1.13-free`
      );
    }
  );

  it("aborts stalled OpenRouter Hop 1 at 2000ms and cascades to OpenCode Zen Hop 2", async () => {
    vi.useFakeTimers();
    const log = { warn: vi.fn(), debug: vi.fn() };
    const resolveCredentials = vi.fn(async () => ({ apiKey: "sk-or-slow-redacted" }));
    const fetchMock = vi.fn((url, init) => {
      if (url.includes(OLLAYA_HOST)) return Promise.reject(new Error(`connect ECONNREFUSED ${OLLAYA_HOST}`));
      if (url.includes(OPENROUTER_URL)) return abortableHangFetch(init);
      if (url.includes(ZEN_URL)) return Promise.resolve(ok({ model: "jev-1.13-free", answers: {} }));
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const promise = handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log,
    });

    await vi.advanceTimersByTimeAsync(1999);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1);
    const res = await promise;

    expect(res.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(log.warn).toHaveBeenCalledWith(
      "SYSTEMONE",
      `Cloud OpenRouter timed out after 2000ms at https://${OPENROUTER_URL}. Failing over to opencode-zen/jev-1.13-free`
    );
    expect(res.servedBy.failoverChain).toEqual([
      {
        provider: "ollaya",
        model: "pplx-decider:flash-fp16",
        reason: `unreachable at http://${OLLAYA_HOST}/v1/systemone (connect ECONNREFUSED ${OLLAYA_HOST})`,
      },
      {
        provider: "openrouter",
        model: "perplexity/pplx-decider-v1.3:free",
        reason: `timed out after 2000ms at https://${OPENROUTER_URL}`,
      },
    ]);
  });

  it("cascades from OpenRouter Hop 1 network error and invalid JSON to OpenCode Zen Hop 2", async () => {
    const resolveCredentials = vi.fn(async () => ({ apiKey: "sk-or-net-redacted" }));
    // Case 1: network error on Hop 1
    let fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) throw new Error("ECONNREFUSED");
      if (url.includes(OPENROUTER_URL)) throw new Error("read ECONNRESET");
      if (url.includes(ZEN_URL)) return ok({ model: "jev-1.13-free", answers: {} });
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const resNet = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
    });
    expect(resNet.success).toBe(true);
    expect(resNet.servedBy.provider).toBe("opencode-zen");
    expect(resNet.servedBy.failoverChain[1]).toEqual({
      provider: "openrouter",
      model: "perplexity/pplx-decider-v1.3:free",
      reason: `unreachable at https://${OPENROUTER_URL} (read ECONNRESET)`,
    });

    // Case 2: invalid JSON on Hop 1
    const logJson = { warn: vi.fn(), debug: vi.fn() };
    fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) throw new Error("ECONNREFUSED");
      if (url.includes(OPENROUTER_URL)) return new Response("<<<not json>>>", { status: 200 });
      if (url.includes(ZEN_URL)) return ok({ model: "jev-1.13-free", answers: {} });
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const resJson = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log: logJson,
    });
    expect(resJson.success).toBe(true);
    expect(resJson.servedBy.provider).toBe("opencode-zen");
    expect(resJson.servedBy.failoverChain[1]).toEqual({
      provider: "openrouter",
      model: "perplexity/pplx-decider-v1.3:free",
      reason: "returned invalid JSON",
    });
    expect(logJson.warn).toHaveBeenCalledWith(
      "SYSTEMONE",
      "Cloud OpenRouter returned invalid JSON. Failing over to opencode-zen/jev-1.13-free"
    );
  });

  it.each([
    { label: "omitted", resolver: undefined, expectedReason: "no credentials available" },
    { label: "null", resolver: async () => null, expectedReason: "no credentials available" },
    { label: "throws", resolver: async () => { throw new Error("db unavailable"); }, expectedReason: "no credentials available" },
    { label: "missing token", resolver: async () => ({ connectionId: "conn-empty" }), expectedReason: "no credentials available" },
    { label: "allRateLimited", resolver: async () => ({ allRateLimited: true }), expectedReason: "all credentials rate limited" },
  ])("skips OpenRouter Hop 1 HTTP fetch and cascades to OpenCode Zen Hop 2 when credentials are $label", async ({ resolver, expectedReason }) => {
    const log = { warn: vi.fn(), debug: vi.fn() };
    const fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) throw new Error(`connect ECONNREFUSED ${OLLAYA_HOST}`);
      if (url.includes(ZEN_URL)) return ok({ model: "jev-1.13-free", answers: {}, usage: { input_tokens: 7, output_tokens: 0 } });
      throw new Error(`OpenRouter should have been skipped: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials: resolver,
      log,
    });

    expect(res.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.servedBy).toEqual({
      provider: "opencode-zen",
      model: "jev-1.13-free",
      failover: true,
      failoverFrom: {
        provider: "ollaya",
        model: "pplx-decider:flash-fp16",
        reason: `unreachable at http://${OLLAYA_HOST}/v1/systemone (connect ECONNREFUSED ${OLLAYA_HOST})`,
      },
      failoverChain: [
        {
          provider: "ollaya",
          model: "pplx-decider:flash-fp16",
          reason: `unreachable at http://${OLLAYA_HOST}/v1/systemone (connect ECONNREFUSED ${OLLAYA_HOST})`,
        },
        {
          provider: "openrouter",
          model: "perplexity/pplx-decider-v1.3:free",
          reason: expectedReason,
        },
      ],
    });
    expect(log.warn).toHaveBeenCalledWith(
      "SYSTEMONE",
      `Cloud OpenRouter ${expectedReason}. Failing over to opencode-zen/jev-1.13-free`
    );
  });

  it.each([400, 422])("does not cascade to OpenCode Zen when OpenRouter Hop 1 returns non-failover HTTP %i", async (clientStatus) => {
    const resolveCredentials = vi.fn(async () => ({ apiKey: "sk-or-client-err" }));
    const fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) return new Response("down", { status: 503 });
      if (url.includes(OPENROUTER_URL)) {
        return new Response(JSON.stringify({ error: { message: "invalid question schema" } }), { status: clientStatus });
      }
      throw new Error(`OpenCode Zen should not be called: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
    });

    expect(res.success).toBe(false);
    expect(res.status).toBe(clientStatus);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    { provider: "opencode-zen", model: "jev-1.13-free", credentials: { accessToken: "public" } },
    { provider: "openrouter", model: "perplexity/pplx-decider-v1.3:free", credentials: { apiKey: "sk-or-direct-redacted" } },
  ])("retains standard 60000ms connect timeout for direct cloud provider $provider without local failover", async ({ provider, model, credentials }) => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url, init) => abortableHangFetch(init));
    vi.stubGlobal("fetch", fetchMock);

    const promise = handleSystemoneCore({
      body,
      modelInfo: { provider, model },
      credentials,
    });

    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(55000);
    const res = await promise;
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.success).toBe(false);
  });

  it("scopes customUpstreamModelId and customPayloadShape strictly to primary attempt (i === 0)", async () => {
    const resolveCredentials = vi.fn(async () => ({ apiKey: "sk-or-override-check" }));
    const fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) return new Response("down", { status: 503 });
      if (url.includes(OPENROUTER_URL)) return new Response("rate limited", { status: 429 });
      if (url.includes(ZEN_URL)) return ok({ model: "jev-1.13-free", answers: {} });
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await handleSystemoneCore({
      body,
      modelInfo: {
        provider: "ollaya",
        model: "custom-ollaya-model",
        upstreamModelId: "custom-selector-v1",
        payloadShape: "questions",
      },
      credentials: null,
      resolveCredentials,
    });

    expect(res.success).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe("custom-selector-v1");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).model).toBe("perplexity/pplx-decider-v1.3:free");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).model).toBe("jev-1.13-free");
  });

  it("aborts in-flight local Ollaya fetch immediately on caller AbortSignal and suppresses zombie failover", async () => {
    const log = { warn: vi.fn(), debug: vi.fn() };
    const resolveCredentials = vi.fn();
    let capturedLocalSignal;
    const fetchMock = vi.fn((url, init) => {
      if (url.includes(OLLAYA_HOST)) {
        capturedLocalSignal = init.signal;
        return abortableHangFetch(init);
      }
      throw new Error(`zombie failover should never be called: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const callerController = new AbortController();
    const promise = handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log,
      signal: callerController.signal,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(capturedLocalSignal.aborted).toBe(false);

    callerController.abort(new Error("Smart Router 8000ms ceiling reached"));
    const res = await promise;

    expect(capturedLocalSignal.aborted).toBe(true);
    expect(res.success).toBe(false);
    expect(res.aborted).toBe(true);
    expect(res.status).toBe(408);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resolveCredentials).not.toHaveBeenCalled();
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("aborts immediately without issuing cloud fetches if caller AbortSignal fires during resolveCredentials", async () => {
    const log = { warn: vi.fn(), debug: vi.fn() };
    const callerController = new AbortController();
    const resolveCredentials = vi.fn(async () => {
      callerController.abort(new Error("Caller disconnected during credential lookup"));
      return { apiKey: "sk-or-after-abort" };
    });
    const fetchMock = vi.fn(async (url) => {
      if (url.includes(OLLAYA_HOST)) throw new Error(`connect ECONNREFUSED ${OLLAYA_HOST}`);
      throw new Error(`cloud fetch must not run after caller abort: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log,
      signal: callerController.signal,
    });

    expect(res.success).toBe(false);
    expect(res.aborted).toBe(true);
    expect(res.status).toBe(408);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resolveCredentials).toHaveBeenCalledTimes(1);
    expect(log.warn).not.toHaveBeenCalledWith("SYSTEMONE", expect.stringContaining("opencode-zen"));
  });

  it("propagates caller AbortSignal cancellation during active OpenRouter Hop 1 and suppresses Hop 2", async () => {
    vi.useFakeTimers();
    const log = { warn: vi.fn(), debug: vi.fn() };
    const resolveCredentials = vi.fn(async () => ({ apiKey: "sk-or-hop1-abort" }));
    let capturedOrSignal;
    const fetchMock = vi.fn((url, init) => {
      if (url.includes(OLLAYA_HOST)) return abortableHangFetch(init);
      if (url.includes(OPENROUTER_URL)) {
        capturedOrSignal = init.signal;
        return abortableHangFetch(init);
      }
      throw new Error(`Hop 2 should never run on caller abort: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const callerController = new AbortController();
    const promise = handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      log,
      signal: callerController.signal,
    });

    await vi.advanceTimersByTimeAsync(5000);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(capturedOrSignal.aborted).toBe(false);

    callerController.abort(new Error("Caller timed out during OpenRouter Hop 1"));
    const res = await promise;

    expect(capturedOrSignal.aborted).toBe(true);
    expect(res.success).toBe(false);
    expect(res.aborted).toBe(true);
    expect(res.status).toBe(408);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(log.warn).not.toHaveBeenCalledWith("SYSTEMONE", expect.stringContaining("opencode-zen"));
  });

  it("propagates caller AbortSignal cancellation during active OpenCode Zen Hop 2", async () => {
    vi.useFakeTimers();
    const log = { warn: vi.fn(), debug: vi.fn() };
    let capturedZenSignal;
    const fetchMock = vi.fn((url, init) => {
      if (url.includes(OLLAYA_HOST)) return abortableHangFetch(init);
      if (url.includes(ZEN_URL)) {
        capturedZenSignal = init.signal;
        return abortableHangFetch(init);
      }
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const callerController = new AbortController();
    const promise = handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      log,
      signal: callerController.signal,
    });

    await vi.advanceTimersByTimeAsync(5000);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(capturedZenSignal.aborted).toBe(false);

    callerController.abort(new Error("Caller timed out at 8000ms during Hop 2"));
    const res = await promise;

    expect(capturedZenSignal.aborted).toBe(true);
    expect(res.success).toBe(false);
    expect(res.aborted).toBe(true);
    expect(res.status).toBe(408);
  });

  it("invokes onAttemptStart before each upstream fetch and finishes with failed=true on upstream error and failed=false on success", async () => {
    const events = [];
    const resolveCredentials = vi.fn(async () => ({
      connectionId: "conn-or-activity",
      apiKey: "sk-or-activity-redacted",
    }));
    const fetchMock = vi.fn(async (url) => {
      events.push(`fetch:${url}`);
      if (url.includes(OLLAYA_HOST)) {
        throw new Error(`connect ECONNREFUSED ${OLLAYA_HOST}`);
      }
      if (url.includes(OPENROUTER_URL)) {
        return ok({ model: "perplexity/pplx-decider-v1.3:free", answers: { q: { type: "noul", noul: 0.9 } } });
      }
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const onAttemptStart = vi.fn(({ provider, model, connectionId, attemptIndex }) => {
      events.push(`start:${attemptIndex}:${provider}:${model}:${connectionId ?? "none"}`);
      return (failed) => {
        events.push(`end:${attemptIndex}:${provider}:failed=${Boolean(failed)}`);
      };
    });

    const res = await handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      resolveCredentials,
      onAttemptStart,
      log: { warn: vi.fn(), debug: vi.fn() },
    });

    expect(res.success).toBe(true);
    expect(events).toEqual([
      "start:0:ollaya:pplx-decider:flash-fp16:none",
      `fetch:http://${OLLAYA_HOST}/v1/systemone`,
      "end:0:ollaya:failed=true",
      "start:1:openrouter:perplexity/pplx-decider-v1.3:free:conn-or-activity",
      `fetch:https://${OPENROUTER_URL}`,
      "end:1:openrouter:failed=false",
    ]);
  });

  it("finishes onAttemptStart handle with failed=false when caller AbortSignal aborts in flight", async () => {
    const finishes = [];
    const fetchMock = vi.fn((_url, init) => abortableHangFetch(init));
    vi.stubGlobal("fetch", fetchMock);

    const callerController = new AbortController();
    const onAttemptStart = vi.fn(({ provider }) => (failed) => {
      finishes.push({ provider, failed });
    });

    const promise = handleSystemoneCore({
      body,
      modelInfo: { provider: "ollaya", model: "pplx-decider:flash-fp16" },
      credentials: null,
      onAttemptStart,
      signal: callerController.signal,
    });

    expect(onAttemptStart).toHaveBeenCalledTimes(1);
    callerController.abort(new Error("client aborted"));
    const res = await promise;

    expect(res.aborted).toBe(true);
    expect(finishes).toEqual([{ provider: "ollaya", failed: false }]);
  });
});
