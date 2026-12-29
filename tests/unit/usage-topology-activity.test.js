import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transformWithOxc } from "vite";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "9router-topology-activity-"));
process.env.DATA_DIR = TEST_DATA_DIR;

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "open-sse" || specifier.startsWith("open-sse/")) {
      return nextResolve(pathToFileURL(path.resolve(REPO_ROOT, specifier)).href, context);
    }
    if (specifier.startsWith("@/")) {
      const base = path.resolve(REPO_ROOT, "src", specifier.slice(2));
      const resolved = fs.existsSync(base) && fs.statSync(base).isFile()
        ? base
        : fs.existsSync(`${base}.js`)
          ? `${base}.js`
          : fs.existsSync(path.join(base, "index.js"))
            ? path.join(base, "index.js")
            : base;
      return nextResolve(pathToFileURL(resolved).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const localDb = await import("@/lib/localDb");
const usageDb = await import("@/lib/usageDb.js");
const authService = await import("@/sse/services/auth.js");
const modelService = await import("@/sse/services/model.js");
const keyAccessService = await import("@/sse/services/keyAccess.js");
const tokenRefreshService = await import("@/sse/services/tokenRefresh.js");
const usageRepoMod = await import("@/lib/db/repos/usageRepo.js");
const { getActiveProviders, statsEmitter } = usageRepoMod;
const { handleSystemone } = await import("@/sse/handlers/systemone.js");
const { resolveSmartChoice } = await import("@/sse/services/systemoneRouter.js");
const { handleEmbeddings } = await import("@/sse/handlers/embeddings.js");
const { handleChat } = await import("@/sse/handlers/chat.js");
const chatCoreMod = await import("open-sse/handlers/chatCore.js");
const { BaseExecutor } = await import("open-sse/executors/base.js");
const { handleFetch } = await import("@/sse/handlers/fetch.js");
const { handleSearch } = await import("@/sse/handlers/search.js");
const { handleImageGeneration } = await import("@/sse/handlers/imageGeneration.js");
const { handleTts } = await import("@/sse/handlers/tts.js");
const { handleStt } = await import("@/sse/handlers/stt.js");
const { handleVideoCreate, handleVideoGet } = await import("@/sse/handlers/videoGeneration.js");
const usageStreamRoute = await import("@/app/api/usage/stream/route.js");

afterAll(() => {
  global._dbAdapter?.instance?.close?.();
  delete global._dbAdapter;
  fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
});

const JSX_STUB_SPECIFIERS = new Map([
  ["react/jsx-runtime", "export const jsx = (type, props, key) => ({ type, props, key: key ?? null }); export const jsxs = (type, props, key) => ({ type, props, key: key ?? null }); export const Fragment = Symbol.for('react.fragment');"],
  ["react", "export const memo = (x) => x; export const useState = (v) => [v, () => {}]; export const useEffect = () => {}; export const useMemo = (fn) => fn(); export const useCallback = (fn) => fn; export const useRef = (v) => ({ current: v }); export default {};"],
  ["prop-types", "const chain = new Proxy(() => null, { get: () => chain }); export default chain;"],
  ["next/navigation", "export const useSearchParams = () => new URLSearchParams(); export const useRouter = () => ({ replace: () => {} });"],
  ["next/dynamic", "export default () => () => null;"],
  ["@xyflow/react", "export const ReactFlow = () => null; export const Handle = () => null; export const Position = { Top: 'top', Bottom: 'bottom', Left: 'left', Right: 'right' }; export const Controls = () => null; export const BaseEdge = (props) => ({ type: 'BaseEdge', props, key: null }); export const getBezierPath = () => ['', 0, 0]; export const useStore = () => ''; export const useUpdateNodeInternals = () => () => {};"],
  ["@xyflow/react/dist/style.css", "export default {};"],
  ["./Badge", "export default () => null;"],
  ["./Card", "export default () => null;"],
  ["./Loading", "export const Skeleton = () => null; export default () => null;"],
  ["@/app/(dashboard)/dashboard/usage/components/OverviewCards", "export default () => null;"],
  ["@/app/(dashboard)/dashboard/usage/components/UsageTable", "export const fmt = (v) => String(v ?? 0); export const fmtTime = (v) => String(v ?? ''); export default () => null;"],
]);

function resolveRealModuleHref(specifier, importerDir) {
  if (JSX_STUB_SPECIFIERS.has(specifier)) {
    return `data:text/javascript,${encodeURIComponent(JSX_STUB_SPECIFIERS.get(specifier))}`;
  }
  let candidate = null;
  if (specifier.startsWith("@/")) {
    candidate = path.resolve(REPO_ROOT, "src", specifier.slice(2));
  } else if (specifier.startsWith("open-sse/")) {
    candidate = path.resolve(REPO_ROOT, specifier);
  } else if (specifier === "open-sse") {
    candidate = path.resolve(REPO_ROOT, "open-sse/index.js");
  } else if (specifier.startsWith(".")) {
    candidate = path.resolve(importerDir, specifier);
  }
  if (!candidate) return specifier;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return pathToFileURL(candidate).href;
  }
  if (fs.existsSync(`${candidate}.js`)) {
    return pathToFileURL(`${candidate}.js`).href;
  }
  if (fs.existsSync(path.join(candidate, "index.js"))) {
    return pathToFileURL(path.join(candidate, "index.js")).href;
  }
  return pathToFileURL(candidate).href;
}

async function loadJsxModule(relPath) {
  const absPath = path.resolve(REPO_ROOT, relPath);
  const importerDir = path.dirname(absPath);
  const raw = fs.readFileSync(absPath, "utf8");
  const transformed = await transformWithOxc(raw, absPath, { lang: "jsx" });
  const rewritten = transformed.code.replace(
    /(\bfrom\s+["']|\bimport\s*\(\s*["']|\bimport\s+["'])([^"']+)(["'])/g,
    (_m, prefix, spec, suffix) => `${prefix}${resolveRealModuleHref(spec, importerDir)}${suffix}`
  );
  const encoded = Buffer.from(rewritten, "utf8").toString("base64");
  return import(`data:text/javascript;base64,${encoded}`);
}

const UsageStatsMod = await loadJsxModule("src/shared/components/UsageStats.js");
const ProviderTopologyMod = await loadJsxModule(
  "src/app/(dashboard)/dashboard/usage/components/ProviderTopology.js"
);
const {
  GRAPH_SERVICE_KINDS,
  MIN_ACTIVITY_FLASH_MS,
  buildGraphProviders,
  createActivityFlashController,
  isGraphProvider,
  normalizeActivityPayload,
} = UsageStatsMod;
const { buildLayout, countVisibleActiveProviders, TopologyEdge } = ProviderTopologyMod;

const OLLAYA_HOST = "192.168.100.130:11435";
const OPENROUTER_SYS1_URL = "openrouter.ai/api/v1/systemone";

describe("UsageStats topology node inclusion (llm, embedding, systemone)", () => {
  it("includes llm, embedding, and systemone serviceKinds while excluding media-only kinds", () => {
    expect(GRAPH_SERVICE_KINDS).toEqual(new Set(["llm", "embedding", "systemone"]));
    expect(isGraphProvider("ollaya")).toBe(true);
    expect(isGraphProvider("selfhosted-embedding")).toBe(true);
    expect(isGraphProvider("openrouter")).toBe(true);
    expect(isGraphProvider("edge-tts")).toBe(false);
    expect(isGraphProvider("local-device")).toBe(false);
    expect(isGraphProvider("searxng")).toBe(false);
  });

  it("renders connected embedding/systemone/llm providers and enabled non-hidden noAuth providers, excluding disabled noAuth and media-only noAuth", () => {
    const graphProviders = buildGraphProviders({
      connections: [
        { id: "c1", provider: "selfhosted-embedding", name: "Local Embed", isActive: true },
        { id: "c2", provider: "openrouter", name: "OR Primary", isActive: true },
        { id: "c3", provider: "openrouter", name: "OR Backup", isActive: true },
        { id: "c4", provider: "brave-search", name: "Brave", isActive: true },
        { id: "c5", provider: "openai", name: "Inactive OpenAI", isActive: false },
      ],
      nodes: [],
      disabledProviders: [],
    });

    const ids = graphProviders.map((p) => p.provider);
    expect(ids).toContain("selfhosted-embedding");
    expect(ids).toContain("openrouter");
    expect(ids.filter((id) => id === "openrouter")).toHaveLength(1);
    expect(ids).toContain("ollaya");
    expect(ids).toContain("opencode");
    expect(ids).not.toContain("laya");
    expect(ids).not.toContain("brave-search");
    expect(ids).not.toContain("edge-tts");
    expect(ids).not.toContain("searxng");
    expect(ids).not.toContain("mimo-free");
    expect(ids).not.toContain("openai");

    const withOpencodeDisabled = buildGraphProviders({
      connections: [{ id: "c1", provider: "selfhosted-embedding", isActive: true }],
      nodes: [],
      disabledProviders: ["opencode"],
    }).map((p) => p.provider);

    expect(withOpencodeDisabled).not.toContain("opencode");
    expect(withOpencodeDisabled).toContain("ollaya");
    expect(withOpencodeDisabled).toContain("selfhosted-embedding");
  });
});

describe("Task 3.1: 2500ms readable activity flash hold, per-flow burst extension, and legacy string[] normalization", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds sub-40ms local Ollaya enriched flow visibly for 2500ms", () => {
    expect(MIN_ACTIVITY_FLASH_MS).toBe(2500);
    let now = 1000;
    const snapshots = [];
    const controller = createActivityFlashController({
      flashMs: MIN_ACTIVITY_FLASH_MS,
      nowFn: () => now,
      onChange: (list) => snapshots.push({ t: now, list }),
    });

    const ollayaFlow = { provider: "ollaya", model: "pplx-decider:flash-fp16", serviceKind: "systemone", count: 1 };
    controller.showActivity([ollayaFlow]);
    expect(snapshots.at(-1)).toEqual({ t: 1000, list: [ollayaFlow] });

    // Request finishes 30ms later
    now = 1030;
    controller.showActivity([]);
    expect(snapshots.at(-1)).toEqual({ t: 1030, list: [ollayaFlow] });

    // Still visible at t = 3499ms (2499ms after start)
    now = 3499;
    vi.advanceTimersByTime(2469);
    expect(snapshots.at(-1).list).toEqual([ollayaFlow]);

    // Extinguishes at t = 3500ms (2500ms after start)
    now = 3500;
    vi.advanceTimersByTime(1);
    expect(snapshots.at(-1)).toEqual({ t: 3500, list: [] });
  });

  it("extends visibleUntil per-(provider, serviceKind, model) flow on back-to-back bursts and normalizes legacy string[] SSE payloads", () => {
    expect(typeof normalizeActivityPayload).toBe("function");
    expect(normalizeActivityPayload(["ollaya"])).toEqual([
      { provider: "ollaya", model: "", serviceKind: "llm", count: 1 },
    ]);
    expect(normalizeActivityPayload([{ provider: "openrouter", model: "suno-v4", serviceKind: "ttm", count: 2 }])).toEqual([
      { provider: "openrouter", model: "suno-v4", serviceKind: "music", count: 2 },
    ]);

    let now = 2000;
    let currentActive = [];
    const controller = createActivityFlashController({
      flashMs: MIN_ACTIVITY_FLASH_MS,
      nowFn: () => now,
      onChange: (list) => {
        currentActive = list;
      },
    });

    const flow = { provider: "ollaya", model: "pplx-decider:flash-fp16", serviceKind: "systemone", count: 1 };
    // Request 1 starts at t=2000, ends at t=2030 (initial deadline = 4500)
    controller.showActivity([flow]);
    now = 2030;
    controller.showActivity([]);
    expect(currentActive).toEqual([flow]);

    // Request 2 arrives 2000ms after Request 1 (t=4000, inside initial 2500ms window!) and finishes 30ms later
    now = 4000;
    vi.advanceTimersByTime(1970);
    controller.showActivity([flow]);
    now = 4030;
    vi.advanceTimersByTime(30);
    controller.showActivity([]);

    // At t=4600 (past Request 1's 4500 deadline, before Request 2's 6500 deadline), MUST remain visible!
    now = 4600;
    vi.advanceTimersByTime(570);
    expect(currentActive).toEqual([flow]);

    // Legacy string[] frame also works cleanly through controller
    controller.showActivity(["openrouter"]);
    expect(currentActive).toEqual([
      flow,
      { provider: "openrouter", model: "", serviceKind: "llm", count: 1 },
    ]);

    // Flow 1 expires at t=6500 while openrouter (started at t=4600 -> deadline 7100) stays until t=7100
    now = 4630;
    vi.advanceTimersByTime(30);
    controller.showActivity([]);
    now = 6500;
    vi.advanceTimersByTime(1870);
    expect(currentActive).toEqual([{ provider: "openrouter", model: "", serviceKind: "llm", count: 1 }]);
    now = 7100;
    vi.advanceTimersByTime(600);
    expect(currentActive).toEqual([]);
  });
});

describe("ProviderTopology static nodes & visible activeCount consistency", () => {
  it("computes RouterNode activeCount strictly from rendered providers without mounting transient failover nodes", () => {
    const providers = [
      { provider: "ollaya", name: "Ollaya Local" },
      { provider: "selfhosted-embedding", name: "Self-Hosted Embedding" },
    ];

    // Unconfigured Hop 2 failover target "opencode-zen" is active in SSE, but not rendered as a node
    const unconfiguredActive = new Set(["opencode-zen"]);
    expect(countVisibleActiveProviders(providers, unconfiguredActive)).toBe(0);
    const layoutUnconfigured = buildLayout(providers, unconfiguredActive, new Set(), false);
    expect(layoutUnconfigured.nodes.map((n) => n.id)).toEqual([
      "router",
      "provider-ollaya",
      "provider-selfhosted-embedding",
    ]);
    expect(layoutUnconfigured.nodes[0].data.activeCount).toBe(0);

    // Configured node "ollaya" + unconfigured "opencode-zen" -> activeCount is 1 (only rendered matches)
    const mixedActive = new Set(["ollaya", "opencode-zen"]);
    const layoutMixed = buildLayout(providers, mixedActive, new Set(), false);
    expect(layoutMixed.nodes[0].data.activeCount).toBe(1);
  });
});

describe("Real-time SSE activity emission for System One, Smart Router, and Embeddings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(localDb, "getSettings").mockResolvedValue({ requireApiKey: false, disabledProviders: [] });
    vi.spyOn(localDb, "getCustomModels").mockResolvedValue([]);
    vi.spyOn(usageDb, "saveRequestUsage").mockResolvedValue({});
    vi.spyOn(usageDb, "saveRequestDetail").mockResolvedValue({});
    vi.spyOn(keyAccessService, "getKeyAccessContext").mockResolvedValue(null);
    vi.spyOn(keyAccessService, "enforceKeyAccessResolved").mockResolvedValue(null);
    vi.spyOn(tokenRefreshService, "checkAndRefreshToken").mockImplementation(async (_p, c) => c);
    vi.spyOn(authService, "clearAccountError").mockResolvedValue(undefined);
    vi.spyOn(authService, "markAccountUnavailable").mockResolvedValue({ shouldFallback: false });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("emits live statsEmitter 'activity' frames per hop across System One and Smart Router failover, and omits error flag on abort", async () => {
    const observedFrames = [];
    const observedEnriched = [];
    const onActivity = () => {
      observedFrames.push(getActiveProviders());
      observedEnriched.push(usageDb.getActiveActivities());
    };
    statsEmitter.on("activity", onActivity);

    try {
      vi.spyOn(modelService, "getModelInfo").mockResolvedValue({
        provider: "ollaya",
        model: "pplx-decider:flash-fp16",
      });
      vi.spyOn(authService, "getProviderCredentials").mockResolvedValue({
        connectionId: "conn-or-sse",
        connectionName: "openrouter-sse",
        apiKey: "sk-or-sse-redacted",
      });

      const fetchMock = vi.fn(async (url) => {
        if (url.includes(OLLAYA_HOST)) {
          throw new Error(`connect ECONNREFUSED ${OLLAYA_HOST}`);
        }
        if (url.includes(OPENROUTER_SYS1_URL)) {
          return new Response(
            JSON.stringify({
              model: "perplexity/pplx-decider-v1.3:free",
              answers: {
                q: { type: "noul", noul: 0.9 },
                route: {
                  type: "choice",
                  choice: "ds/deepseek-v4",
                  confidence: 0.94,
                  probabilities: { "ds/deepseek-v4": 0.94, "cx/gpt-5-mini": 0.06 },
                },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`unexpected url ${url}`);
      });
      vi.stubGlobal("fetch", fetchMock);

      const res = await handleSystemone(
        new Request("http://localhost:20128/v1/systemone", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "ollaya/pplx-decider:flash-fp16",
            state: "live SSE activity",
            questions: { q: { type: "noul", instructions: "Assess" } },
          }),
        })
      );
      expect(res.status).toBe(200);
      expect(observedFrames).toEqual([["ollaya"], [], ["openrouter"], []]);
      expect(observedEnriched).toEqual([
        [{ provider: "ollaya", model: "pplx-decider:flash-fp16", serviceKind: "systemone", count: 1 }],
        [],
        [{ provider: "openrouter", model: "perplexity/pplx-decider-v1.3:free", serviceKind: "systemone", count: 1 }],
        [],
      ]);

      observedFrames.length = 0;
      observedEnriched.length = 0;
      const choice = await resolveSmartChoice({
        body: { messages: [{ role: "user", content: "live Smart Router SSE activity" }] },
        models: ["cx/gpt-5-mini", "ds/deepseek-v4"],
        routerModel: "ollaya/pplx-decider:flash-fp16",
        log: { debug: vi.fn(), warn: vi.fn(), info: vi.fn() },
      });
      expect(choice?.choice).toBe("ds/deepseek-v4");
      expect(observedFrames).toEqual([["ollaya"], [], ["openrouter"], []]);
      expect(observedEnriched).toEqual([
        [{ provider: "ollaya", model: "pplx-decider:flash-fp16", serviceKind: "systemone", count: 1 }],
        [],
        [{ provider: "openrouter", model: "perplexity/pplx-decider-v1.3:free", serviceKind: "systemone", count: 1 }],
        [],
      ]);

      // Reset errorProvider state and verify caller abort sets failed=false (does not mark errorProvider)
      global._lastErrorProvider.provider = "";
      global._lastErrorProvider.ts = 0;
      const abortCtrl = new AbortController();
      vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
        abortCtrl.abort();
        const err = new Error("This operation was aborted");
        err.name = "AbortError";
        if (init?.signal?.aborted) throw err;
        throw err;
      }));
      await handleSystemone(
        new Request("http://localhost:20128/v1/systemone", {
          method: "POST",
          signal: abortCtrl.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "ollaya/pplx-decider:flash-fp16",
            state: "abort test",
            questions: { q: { type: "noul", instructions: "Assess" } },
          }),
        })
      );
      expect((await usageDb.getActiveRequests()).errorProvider).toBe("");
      expect(usageDb.getActiveActivities()).toEqual([]);
    } finally {
      statsEmitter.off("activity", onActivity);
    }
  });

  it("emits live statsEmitter 'activity' frames on POST /v1/embeddings while keeping embeddingsCore.js free of src/ imports", async () => {
    const observedFrames = [];
    const observedEnriched = [];
    const onActivity = () => {
      observedFrames.push(getActiveProviders());
      observedEnriched.push(usageDb.getActiveActivities());
    };
    statsEmitter.on("activity", onActivity);

    try {
      vi.spyOn(modelService, "getModelInfo").mockResolvedValue({
        provider: "ollama-local",
        model: "laya",
      });
      vi.spyOn(authService, "getProviderCredentials").mockResolvedValue({
        connectionId: "conn-ollama-local",
        connectionName: "Ollama Local",
        apiKey: "",
      });

      const fetchMock = vi.fn(async () => {
        expect(getActiveProviders()).toContain("ollama-local");
        expect(usageDb.getActiveActivities()).toEqual([
          { provider: "ollama-local", model: "laya", serviceKind: "embedding", count: 1 },
        ]);
        return new Response(
          JSON.stringify({
            object: "list",
            data: [{ object: "embedding", index: 0, embedding: [0.1, 0.2, 0.3] }],
            model: "laya",
            usage: { prompt_tokens: 4, total_tokens: 4 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      });
      vi.stubGlobal("fetch", fetchMock);

      const res = await handleEmbeddings(
        new Request("http://localhost:20128/v1/embeddings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: "ollama-local/laya", input: "hello world" }),
        })
      );
      expect(res.status).toBe(200);
      expect(observedFrames).toEqual([["ollama-local"], []]);
      expect(observedEnriched).toEqual([
        [{ provider: "ollama-local", model: "laya", serviceKind: "embedding", count: 1 }],
        [],
      ]);

      // Verify 9ROUTER-INV-8 & zero src/ imports in open-sse/handlers/embeddingsCore.js and systemoneCore.js
      const coreSrc = fs.readFileSync(
        new URL("../../open-sse/handlers/embeddingsCore.js", import.meta.url),
        "utf8"
      );
      expect(coreSrc).not.toMatch(/from\s+["'](?:\.\.\/)+src\//);
      expect(coreSrc).not.toMatch(/from\s+["']@\//);
      expect(coreSrc).toContain("buildEmbeddingProxyOptions");
      expect(coreSrc).toContain("shouldUseProxyFetch");

      const sys1CoreSrc = fs.readFileSync(
        new URL("../../open-sse/handlers/systemoneCore.js", import.meta.url),
        "utf8"
      );
      expect(sys1CoreSrc).not.toMatch(/from\s+["'](?:\.\.\/)+src\//);
      expect(sys1CoreSrc).not.toMatch(/from\s+["']@\//);
    } finally {
      statsEmitter.off("activity", onActivity);
    }
  });
});

describe("Task 1.1 & 1.2: Enriched activity registry and SSE /api/usage/stream payload", () => {
  it("normalizes ttm -> music and empty/unknown -> llm, aggregates concurrent counts across connections, preserves getActiveProviders(), and supports legacy 4/5-arg stop", () => {
    expect(typeof usageRepoMod.normalizeServiceKind).toBe("function");
    expect(typeof usageDb.getActiveActivities).toBe("function");

    expect(usageRepoMod.normalizeServiceKind("ttm")).toBe("music");
    expect(usageRepoMod.normalizeServiceKind("music")).toBe("music");
    expect(usageRepoMod.normalizeServiceKind("")).toBe("llm");
    expect(usageRepoMod.normalizeServiceKind(undefined)).toBe("llm");
    expect(usageRepoMod.normalizeServiceKind("unknown-kind")).toBe("llm");
    expect(usageRepoMod.normalizeServiceKind("imageToText")).toBe("imageToText");

    const frames = [];
    const onActivity = () => {
      frames.push(usageDb.getActiveActivities());
    };
    statsEmitter.on("activity", onActivity);

    try {
      const h1 = usageDb.trackPendingRequest("anthropic/claude-sonnet-4-6", "openrouter", "conn-1", true, false, "llm");
      const h2 = usageDb.trackPendingRequest("anthropic/claude-sonnet-4-6", "openrouter", "conn-2", true, false, "llm");
      const hMusic = usageDb.trackPendingRequest("suno-v4", "openrouter", "conn-1", true, false, "ttm");

      expect(getActiveProviders()).toEqual(["openrouter"]);
      expect(usageDb.getActiveActivities()).toEqual([
        { provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 2 },
        { provider: "openrouter", model: "suno-v4", serviceKind: "music", count: 1 },
      ]);

      h1.finish(false);
      expect(usageDb.getActiveActivities()).toEqual([
        { provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 1 },
        { provider: "openrouter", model: "suno-v4", serviceKind: "music", count: 1 },
      ]);

      // Legacy 4-arg stop without handle or serviceKind must clean up matching (connId, model, provider) group
      usageDb.trackPendingRequest("suno-v4", "openrouter", "conn-1", false);
      expect(usageDb.getActiveActivities()).toEqual([
        { provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 1 },
      ]);

      h2.finish(false);
      expect(usageDb.getActiveActivities()).toEqual([]);
      expect(getActiveProviders()).toEqual([]);

      // Live count transitions emitted on every start and finish: 1 -> 2 -> (2 + 1) -> (1 + 1) -> 1 -> 0
      expect(frames.map((f) => f.map((x) => `${x.serviceKind}:${x.count}`))).toEqual([
        ["llm:1"],
        ["llm:2"],
        ["llm:2", "music:1"],
        ["llm:1", "music:1"],
        ["llm:1"],
        [],
      ]);
    } finally {
      statsEmitter.off("activity", onActivity);
    }
  });

  it("streams JSON.stringify(getActiveActivities()) synchronously on SSE event: activity", async () => {
    await usageDb.getUsageStats();
    const ac = new AbortController();
    const res = await usageStreamRoute.GET(new Request("http://localhost:20128/api/usage/stream", { signal: ac.signal }));
    expect(res.headers.get("Content-Type")).toBe("text/event-stream");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const readUntilActivityCount = async (targetCount) => {
      const matches = [];
      while (matches.length < targetCount) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const evt of events) {
          if (evt.startsWith("event: activity\ndata: ")) {
            matches.push(JSON.parse(evt.slice("event: activity\ndata: ".length)));
          }
        }
      }
      return matches;
    };

    try {
      // Initial SSE activity frame on connect
      const initial = await readUntilActivityCount(1);
      expect(initial).toEqual([[]]);

      const handle = usageDb.trackPendingRequest("pplx-decider:flash-fp16", "ollaya", null, true, false, "systemone");
      const activeFrame = await readUntilActivityCount(1);
      expect(activeFrame).toEqual([
        [{ provider: "ollaya", model: "pplx-decider:flash-fp16", serviceKind: "systemone", count: 1 }],
      ]);

      handle.finish(false);
      const clearedFrame = await readUntilActivityCount(1);
      expect(clearedFrame).toEqual([[]]);
    } finally {
      ac.abort();
      reader.releaseLock();
    }
  });
});

describe("Task 2.1 & 2.3: Post-combo leaf serviceKind classification across chatCore and all 6 media/search/fetch handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(localDb, "getSettings").mockResolvedValue({ requireApiKey: false, disabledProviders: [] });
    vi.spyOn(localDb, "getCombos").mockResolvedValue([]);
    vi.spyOn(localDb, "getCustomModels").mockResolvedValue([]);
    vi.spyOn(usageDb, "saveRequestUsage").mockResolvedValue({});
    vi.spyOn(usageDb, "saveRequestDetail").mockResolvedValue({});
    vi.spyOn(usageDb, "appendRequestLog").mockResolvedValue({});
    vi.spyOn(keyAccessService, "getKeyAccessContext").mockResolvedValue(null);
    vi.spyOn(keyAccessService, "enforceKeyAccess").mockResolvedValue(null);
    vi.spyOn(keyAccessService, "enforceKeyAccessResolved").mockResolvedValue(null);
    vi.spyOn(keyAccessService, "enforceKeyAccessProvider").mockResolvedValue(null);
    vi.spyOn(keyAccessService, "filterAdapterModels").mockImplementation(async (_ctx, models) => models);
    vi.spyOn(tokenRefreshService, "checkAndRefreshToken").mockImplementation(async (_p, c) => c);
    vi.spyOn(tokenRefreshService, "updateProviderCredentials").mockResolvedValue(undefined);
    vi.spyOn(authService, "clearAccountError").mockResolvedValue(undefined);
    vi.spyOn(authService, "markAccountUnavailable").mockResolvedValue({ shouldFallback: false });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("classifies chat serviceKind with deterministic precedence (imageToText -> image -> tts -> music -> vision -> llm) and emits post-combo leaf model (never combo name)", async () => {
    expect(typeof chatCoreMod.resolveChatServiceKind).toBe("function");
    const visionBody = {
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "What is in this photo?" },
            { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } },
          ],
        },
      ],
    };
    const textBody = { messages: [{ role: "user", content: "Hello" }] };

    // Precedence checks
    expect(chatCoreMod.resolveChatServiceKind({ body: textBody, modelType: "imageToText", model: "qwen-image-reader" })).toBe("imageToText");
    // imageGen with reference image MUST classify as "image", not "imageToText"
    expect(chatCoreMod.resolveChatServiceKind({ body: visionBody, modelType: "imageGen", model: "gpt-image-1" })).toBe("image");
    expect(chatCoreMod.resolveChatServiceKind({ body: visionBody, modelType: "image", model: "dall-e-3" })).toBe("image");
    expect(chatCoreMod.resolveChatServiceKind({ body: textBody, modelType: "tts", model: "gpt-4o-mini-tts" })).toBe("tts");
    expect(chatCoreMod.resolveChatServiceKind({ body: textBody, modelType: "music", model: "suno-v4" })).toBe("music");
    expect(chatCoreMod.resolveChatServiceKind({ body: textBody, modelType: "ttm", model: "udio-v2" })).toBe("music");
    expect(chatCoreMod.resolveChatServiceKind({ body: visionBody, modelType: null, model: "claude-sonnet-4-6" })).toBe("imageToText");
    expect(chatCoreMod.resolveChatServiceKind({ body: textBody, modelType: null, model: "claude-sonnet-4-6" })).toBe("llm");

    // 1. Combo resolution -> exact leaf model ("anthropic/claude-sonnet-4-6"), NEVER combo name ("my-smart-combo")
    vi.spyOn(modelService, "getComboModels").mockImplementation(async (name) =>
      name === "my-smart-combo" ? ["openrouter/anthropic/claude-sonnet-4-6"] : null
    );
    vi.spyOn(modelService, "getModelInfo").mockImplementation(async (m) => {
      if (m === "openrouter/anthropic/claude-sonnet-4-6") {
        return { provider: "openrouter", model: "anthropic/claude-sonnet-4-6" };
      }
      if (m === "deepseek/deepseek-chat") {
        return { provider: "deepseek", model: "deepseek-chat" };
      }
      return { provider: null, model: m };
    });
    vi.spyOn(authService, "getProviderCredentials").mockImplementation(async (prov) => ({
      connectionId: `conn-${prov}`,
      connectionName: `${prov}-primary`,
      apiKey: "sk-test-redacted",
    }));

    const seenDuringChat = [];
    vi.spyOn(BaseExecutor.prototype, "execute").mockImplementation(async ({ model: upstreamModel, body: upstreamBody }) => {
      seenDuringChat.push(usageDb.getActiveActivities());
      return {
        url: "https://mock.upstream/v1/chat/completions",
        headers: { "Content-Type": "application/json" },
        transformedBody: upstreamBody,
        response: new Response(
          JSON.stringify({
            id: "chatcmpl-1",
            object: "chat.completion",
            model: upstreamModel,
            choices: [{ index: 0, message: { role: "assistant", content: "hi" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
      };
    });

    const comboRes = await handleChat(
      new Request("http://localhost:20128/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          model: "my-smart-combo",
          stream: false,
          messages: [{ role: "user", content: "Ping" }],
        }),
      })
    );
    expect(comboRes.status).toBe(200);
    expect(seenDuringChat).toEqual([
      [{ provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 1 }],
    ]);
    expect(JSON.stringify(seenDuringChat)).not.toContain("my-smart-combo");

    // 2. Vision request on non-vision model (deepseek-chat strips image modality at line 174)
    // proves resolveChatServiceKind ran BEFORE stripUnsupportedModalities!
    seenDuringChat.length = 0;
    const visionRes = await handleChat(
      new Request("http://localhost:20128/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          model: "deepseek/deepseek-chat",
          stream: false,
          messages: visionBody.messages,
        }),
      })
    );
    expect(visionRes.status).toBe(200);
    expect(seenDuringChat).toEqual([
      [{ provider: "deepseek", model: "deepseek-chat", serviceKind: "imageToText", count: 1 }],
    ]);
  });

  it("tracks post-combo leaf activity across fetch, search, imageGeneration, tts, stt, and videoGeneration (excluding handleVideoGet) with abort safety", async () => {
    vi.spyOn(authService, "getProviderCredentials").mockImplementation(async (prov) => {
      if (prov === "ollama-local") return null;
      return {
        connectionId: `conn-${prov}`,
        connectionName: `${prov}-acc`,
        apiKey: "sk-test-redacted",
        accessToken: "tok-test-redacted",
        authType: "apikey",
      };
    });

    // 1. WebFetch (combo -> leaf "firecrawl", virtual model "fetch", never leaks URL/combo)
    vi.spyOn(localDb, "getCombos").mockResolvedValueOnce([
      { id: "c-fetch", name: "my-fetch-combo", models: ["firecrawl"] },
    ]);
    const seenFetch = [];
    vi.stubGlobal("fetch", vi.fn(async () => {
      seenFetch.push(usageDb.getActiveActivities());
      return Response.json({
        success: true,
        data: { markdown: "# Doc", metadata: { title: "Doc" } },
      });
    }));
    const fetchRes = await handleFetch(
      new Request("http://localhost:20128/v1/web/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "my-fetch-combo",
          url: "https://93.184.216.34/private-path?secret=xyz",
        }),
      })
    );
    expect(fetchRes.status).toBe(200);
    expect(seenFetch).toEqual([
      [{ provider: "firecrawl", model: "fetch", serviceKind: "webFetch", count: 1 }],
    ]);
    expect(JSON.stringify(seenFetch)).not.toContain("93.184.216.34");
    expect(JSON.stringify(seenFetch)).not.toContain("my-fetch-combo");
    expect(usageDb.getActiveActivities()).toEqual([]);

    // 2. WebSearch (openai searchViaChat.defaultModel = "gpt-4o-mini", plus searxng noAuth = "search")
    const seenSearch = [];
    vi.stubGlobal("fetch", vi.fn(async () => {
      seenSearch.push(usageDb.getActiveActivities());
      return Response.json({
        results: [{ title: "Hit", url: "https://example.com", content: "ok" }],
      });
    }));
    const searxRes = await handleSearch(
      new Request("http://localhost:20128/v1/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "searxng", query: "9router topology" }),
      })
    );
    expect(searxRes.status).toBe(200);
    vi.stubGlobal("fetch", vi.fn(async () => {
      seenSearch.push(usageDb.getActiveActivities());
      return Response.json({
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: "9Router topology result",
                annotations: [{ type: "url_citation", url: "https://example.com", title: "9Router" }],
              },
            ],
          },
        ],
      });
    }));
    const oaSearchRes = await handleSearch(
      new Request("http://localhost:20128/v1/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "openai", query: "9router topology" }),
      })
    );
    expect(oaSearchRes.status).toBe(200);
    expect(seenSearch).toEqual([
      [{ provider: "searxng", model: "search", serviceKind: "webSearch", count: 1 }],
      [{ provider: "openai", model: "gpt-4o-mini", serviceKind: "webSearch", count: 1 }],
    ]);

    // 3. ImageGeneration (combo -> leaf "openai/gpt-image-1", plus abort safety via threaded signal)
    vi.spyOn(modelService, "getComboModels").mockImplementation(async (m) =>
      m === "my-image-combo" ? ["openai/gpt-image-1"] : null
    );
    vi.spyOn(modelService, "getModelInfo").mockImplementation(async (m) => {
      if (m === "openai/gpt-image-1") return { provider: "openai", model: "gpt-image-1" };
      if (m === "openai/gpt-4o-mini-tts") return { provider: "openai", model: "gpt-4o-mini-tts" };
      if (m === "edge-tts/en-US-AriaNeural") return { provider: "edge-tts", model: "en-US-AriaNeural" };
      if (m === "ollama-local/kokoro") return { provider: "ollama-local", model: "kokoro" };
      if (m === "openai/whisper-1") return { provider: "openai", model: "whisper-1" };
      if (m === "xai/grok-imagine-video") return { provider: "xai", model: "grok-imagine-video" };
      return { provider: null, model: m };
    });

    const seenImage = [];
    vi.stubGlobal("fetch", vi.fn(async () => {
      seenImage.push(usageDb.getActiveActivities());
      return Response.json({ data: [{ b64_json: "AA==" }] });
    }));
    const imgRes = await handleImageGeneration(
      new Request("http://localhost:20128/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "my-image-combo", prompt: "neon router" }),
      })
    );
    expect(imgRes.status).toBe(200);
    expect(seenImage).toEqual([
      [{ provider: "openai", model: "gpt-image-1", serviceKind: "image", count: 1 }],
    ]);

    // ImageGeneration caller abort -> errorProvider remains ""
    global._lastErrorProvider.provider = "";
    global._lastErrorProvider.ts = 0;
    const imgAbort = new AbortController();
    vi.stubGlobal("fetch", vi.fn(async () => {
      imgAbort.abort();
      return new Response("aborted", { status: 502 });
    }));
    await handleImageGeneration(
      new Request("http://localhost:20128/v1/images/generations", {
        method: "POST",
        signal: imgAbort.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai/gpt-image-1", prompt: "abort test" }),
      })
    );
    expect((await usageDb.getActiveRequests()).errorProvider).toBe("");
    expect(usageDb.getActiveActivities()).toEqual([]);

    // 4. TTS (noAuth google-tts + credentialed openai/gpt-4o-mini-tts + ollama-local fallback + abort safety via threaded signal)
    vi.spyOn(modelService, "getModelInfo").mockImplementation(async (m) => {
      if (m === "openai/gpt-image-1") return { provider: "openai", model: "gpt-image-1" };
      if (m === "openai/gpt-4o-mini-tts") return { provider: "openai", model: "gpt-4o-mini-tts" };
      if (m === "google-tts/en") return { provider: "google-tts", model: "en" };
      if (m === "ollama-local/phonon") return { provider: "ollama-local", model: "phonon" };
      if (m === "openai/whisper-1") return { provider: "openai", model: "whisper-1" };
      if (m === "xai/grok-imagine-video") return { provider: "xai", model: "grok-imagine-video" };
      return { provider: null, model: m };
    });
    const seenTts = [];
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      const u = String(url);
      if (u === "https://translate.google.com/") {
        return new Response('"FdrFJe":"1","cfb2h":"2"', { status: 200 });
      }
      seenTts.push(usageDb.getActiveActivities());
      if (u.includes("batchexecute")) {
        return new Response(JSON.stringify([["wrb.fr", "jQ1olc", JSON.stringify(["A".repeat(120)])]]), { status: 200 });
      }
      return new Response(new Uint8Array(160), { status: 200, headers: { "Content-Type": "audio/mpeg" } });
    }));
    const ttsNoAuthRes = await handleTts(
      new Request("http://localhost:20128/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "google-tts/en", input: "hello free" }),
      })
    );
    expect(ttsNoAuthRes.status).toBe(200);
    const ttsCredRes = await handleTts(
      new Request("http://localhost:20128/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai/gpt-4o-mini-tts", input: "hello" }),
      })
    );
    expect(ttsCredRes.status).toBe(200);
    const ttsLocalRes = await handleTts(
      new Request("http://localhost:20128/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "ollama-local/phonon", input: "hello local" }),
      })
    );
    expect(ttsLocalRes.status).toBe(200);
    expect(seenTts).toEqual([
      [{ provider: "google-tts", model: "en", serviceKind: "tts", count: 1 }],
      [{ provider: "openai", model: "gpt-4o-mini-tts", serviceKind: "tts", count: 1 }],
      [{ provider: "ollama-local", model: "phonon", serviceKind: "tts", count: 1 }],
    ]);

    global._lastErrorProvider.provider = "";
    global._lastErrorProvider.ts = 0;
    const ttsAbort = new AbortController();
    vi.stubGlobal("fetch", vi.fn(async () => {
      ttsAbort.abort();
      return new Response("aborted", { status: 502 });
    }));
    await handleTts(
      new Request("http://localhost:20128/v1/audio/speech", {
        method: "POST",
        signal: ttsAbort.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai/gpt-4o-mini-tts", input: "abort tts" }),
      })
    );
    expect((await usageDb.getActiveRequests()).errorProvider).toBe("");

    // 5. STT (credentialed openai/whisper-1)
    const seenStt = [];
    vi.stubGlobal("fetch", vi.fn(async () => {
      seenStt.push(usageDb.getActiveActivities());
      return Response.json({ text: "hello transcript" });
    }));
    const form = new FormData();
    form.set("model", "openai/whisper-1");
    form.set("file", new File([new Uint8Array([0, 1, 2])], "speech.wav", { type: "audio/wav" }));
    const sttRes = await handleStt(
      new Request("http://localhost:20128/v1/audio/transcriptions", {
        method: "POST",
        body: form,
      })
    );
    expect(sttRes.status).toBe(200);
    expect(seenStt).toEqual([
      [{ provider: "openai", model: "whisper-1", serviceKind: "stt", count: 1 }],
    ]);

    global._lastErrorProvider.provider = "";
    global._lastErrorProvider.ts = 0;
    const sttAbort = new AbortController();
    vi.stubGlobal("fetch", vi.fn(async () => {
      sttAbort.abort();
      return new Response("aborted", { status: 502 });
    }));
    const abortForm = new FormData();
    abortForm.set("model", "openai/whisper-1");
    abortForm.set("file", new File([new Uint8Array([0, 1, 2])], "speech.wav", { type: "audio/wav" }));
    await handleStt(
      new Request("http://localhost:20128/v1/audio/transcriptions", {
        method: "POST",
        signal: sttAbort.signal,
        body: abortForm,
      })
    );
    expect((await usageDb.getActiveRequests()).errorProvider).toBe("");
    expect(usageDb.getActiveActivities()).toEqual([]);

    // 6. VideoGeneration: handleVideoCreate tracks leaf model / action, handleVideoGet emits ZERO activity frames
    const seenVideo = [];
    const onVideoActivity = () => seenVideo.push(usageDb.getActiveActivities());
    statsEmitter.on("activity", onVideoActivity);
    try {
      vi.stubGlobal("fetch", vi.fn(async () => Response.json({ request_id: "vid-1", status: "pending" })));
      const vidCreateRes = await handleVideoCreate(
        new Request("http://localhost:20128/v1/videos/generations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: "xai/grok-imagine-video", prompt: "galaxy" }),
        }),
        "generations"
      );
      expect(vidCreateRes.status).toBe(200);
      expect(seenVideo).toEqual([
        [{ provider: "xai", model: "grok-imagine-video", serviceKind: "video", count: 1 }],
        [],
      ]);

      // Multipart body without parsed model falls back to action ("edits")
      seenVideo.length = 0;
      const boundary = "----testVideoBoundary";
      const mpRaw = `--${boundary}\r\nContent-Disposition: form-data; name="prompt"\r\n\r\nedit\r\n--${boundary}--\r\n`;
      const vidEditRes = await handleVideoCreate(
        new Request("http://localhost:20128/v1/videos/edits", {
          method: "POST",
          headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
          body: mpRaw,
        }),
        "edits"
      );
      expect(vidEditRes.status).toBe(200);
      expect(seenVideo).toEqual([
        [{ provider: "xai", model: "edits", serviceKind: "video", count: 1 }],
        [],
      ]);

      // GET /v1/videos/[id] polling MUST NOT emit activity frames
      seenVideo.length = 0;
      const vidGetRes = await handleVideoGet(
        new Request("http://localhost:20128/v1/videos/vid-1"),
        "vid-1"
      );
      expect(vidGetRes.status).toBe(200);
      expect(seenVideo).toEqual([]);
    } finally {
      statsEmitter.off("activity", onVideoActivity);
    }
  });
});

function collectVNodes(node, predicate, out = []) {
  if (!node) return out;
  if (Array.isArray(node)) {
    for (const child of node) collectVNodes(child, predicate, out);
    return out;
  }
  if (typeof node === "object") {
    if (typeof node.type === "function") {
      collectVNodes(node.type(node.props || {}), predicate, out);
      return out;
    }
    if (predicate(node)) out.push(node);
    if (node.props?.children !== undefined) {
      collectVNodes(node.props.children, predicate, out);
    }
  }
  return out;
}

describe("Task 3.2 & 3.3: Pure SVG serviceKindIcons registry, compact-badge geometry, staggering, and TopologyEdge reduced-motion fallback", () => {
  it("resolves all 11 locked 16x16 serviceKind vector icons (+ ttm -> music), tail-truncates at maxLen=27, and staggers up to 3 pills (0s, 0.5s, 1s) with +K overflow", async () => {
    const iconsMod = await import("@/app/(dashboard)/dashboard/usage/components/serviceKindIcons.js");
    expect(iconsMod.MAX_MODEL_LABEL_LEN).toBe(27);
    expect(iconsMod.PILL_SCALE).toBe(1.15);
    expect(iconsMod.TRANSIT_DUR_SEC).toBe(1.5);

    const expectedHexes = {
      llm: "#3B82F6",
      embedding: "#14B8A6",
      systemone: "#818CF8",
      webFetch: "#06B6D4",
      webSearch: "#0EA5E9",
      music: "#EC4899",
      image: "#F59E0B",
      imageToText: "#A855F7",
      tts: "#10B981",
      stt: "#F97316",
      video: "#EF4444",
    };

    const geometrySignatures = new Set();
    for (const [kind, hex] of Object.entries(expectedHexes)) {
      const meta = iconsMod.getServiceKindMeta(kind);
      expect(meta.id).toBe(kind);
      expect(meta.color).toBe(hex);
      expect(meta.viewBox).toBe("0 0 16 16");
      expect(Array.isArray(meta.elements)).toBe(true);
      expect(meta.elements.length).toBeGreaterThan(0);
      geometrySignatures.add(JSON.stringify(meta.elements));
    }
    expect(geometrySignatures.size).toBe(11);
    expect(iconsMod.normalizeServiceKind("ttm")).toBe("music");
    expect(iconsMod.getServiceKindMeta("ttm").color).toBe("#EC4899");
    expect(iconsMod.normalizeServiceKind("unknown")).toBe("llm");

    // Tail truncation at maxLen = 27
    expect(iconsMod.truncateModelLabel("anthropic/claude-sonnet-4-6")).toBe("anthropic/claude-sonnet-4-6"); // 27 chars exact!
    expect(iconsMod.truncateModelLabel("openrouter/perplexity/pplx-decider-v1.3:free")).toBe("pplx-decider-v1.3:free");
    expect(iconsMod.truncateModelLabel("vendor/extremely-long-leaf-model-identifier-v99")).toBe("extremely-long-leaf-model-…");
    expect(iconsMod.truncateModelLabel("extremely-long-unprefixed-model-identifier-v99")).toBe("extremely-long-unprefixed-…");
    expect(iconsMod.truncateModelLabel("")).toBe("");

    // Empty model renders icon-only compact badge without iconToTextGap
    const iconOnly = iconsMod.prepareEdgeFlowPills([{ provider: "ollaya", model: "", serviceKind: "llm", count: 1 }]);
    expect(iconOnly.pills).toHaveLength(1);
    expect(iconOnly.pills[0].label).toBe("");
    expect(iconOnly.pills[0].textX).toBeNull();
    expect(iconOnly.pills[0].width).toBe(25); // ceil(6.5*2 + 12) = 25
    expect(iconOnly.pills[0].height).toBe(21);
    expect(iconOnly.pills[0].rx).toBe(6);

    // 4 concurrent distinct flows -> deterministic sort, max 3 pills at 0s, 0.5s, 1s, +1 overflow on 3rd pill
    const fourFlows = [
      { provider: "openrouter", model: "x-ai/grok-3", serviceKind: "video", count: 1 },
      { provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 2 },
      { provider: "openrouter", model: "perplexity/pplx-embed-v1-0.6b", serviceKind: "embedding", count: 1 },
      { provider: "openrouter", model: "suno-v4", serviceKind: "ttm", count: 1 },
    ];
    const prepared = iconsMod.prepareEdgeFlowPills(fourFlows);
    expect(prepared.overflowCount).toBe(1);
    expect(prepared.pills).toHaveLength(3);
    expect(prepared.pills.map((p) => p.serviceKind)).toEqual(["embedding", "llm", "music"]);
    expect(prepared.pills.map((p) => p.begin)).toEqual(["0s", "0.5s", "1s"]);
    expect(prepared.pills[1].countLabel).toBe("×2");
    expect(prepared.pills[2].overflowLabel).toBe("+1");
    expect(prepared.pills[0].title).toContain("perplexity/pplx-embed-v1-0.6b");
  });

  it("renders upright theme-adaptive compact-badge SVG pills above the beam in TopologyEdge, ignores media-only nodes in activeCount, and emits zero animateMotion under reduced-motion", () => {
    const providers = [
      { provider: "openrouter", name: "OpenRouter" },
      { provider: "ollaya", name: "Ollaya Local" },
    ];
    const activeActivities = [
      { provider: "edge-tts", model: "en-US-AriaNeural", serviceKind: "tts", count: 1 },
      { provider: "searxng", model: "search", serviceKind: "webSearch", count: 1 },
      { provider: "openrouter", model: "anthropic/claude-sonnet-4-6", serviceKind: "llm", count: 2 },
      { provider: "openrouter", model: "perplexity/pplx-embed-v1-0.6b", serviceKind: "embedding", count: 1 },
      { provider: "openrouter", model: "suno-v4", serviceKind: "ttm", count: 1 },
      { provider: "openrouter", model: "grok-imagine-video", serviceKind: "video", count: 1 },
    ];

    // Static nodes unchanged & RouterNode.activeCount ignores edge-tts and searxng!
    const layout = buildLayout(providers, new Set(), new Set(), false, activeActivities);
    expect(layout.nodes.map((n) => n.id)).toEqual(["router", "provider-openrouter", "provider-ollaya"]);
    expect(layout.nodes[0].data.activeCount).toBe(1);

    const orEdge = layout.edges.find((e) => e.id === "e-provider-openrouter");
    expect(orEdge.data.active).toBe(true);
    expect(orEdge.data.activities).toHaveLength(4);

    // Invoke TopologyEdge in normal motion mode
    const tree = TopologyEdge({
      id: orEdge.id,
      sourceX: 0,
      sourceY: 0,
      targetX: 300,
      targetY: 0,
      sourcePosition: "right",
      targetPosition: "left",
      style: orEdge.style,
      data: orEdge.data,
    });

    const pillGroups = collectVNodes(tree, (n) => n.type === "g" && n.props?.className === "topology-flow-pill");
    expect(pillGroups).toHaveLength(3);

    // Verify pill groups are rendered LAST in TopologyEdge SVG paint order (after halo, plasma, core, orbs, sparks)
    const rootChildren = Array.isArray(tree.props.children) ? tree.props.children.flat().filter(Boolean) : [];
    const lastChild = rootChildren.at(-1);
    expect(collectVNodes(lastChild, (n) => n.props?.className === "topology-flow-pill").length).toBeGreaterThan(0);

    // Verify upright <animateMotion dur="1.5s" repeatCount="indefinite"> WITHOUT rotate="auto"
    const pillAnims = pillGroups.flatMap((g) => collectVNodes(g, (n) => n.type === "animateMotion"));
    expect(pillAnims).toHaveLength(3);
    expect(pillAnims.map((a) => a.props.dur)).toEqual(["1.5s", "1.5s", "1.5s"]);
    expect(pillAnims.map((a) => a.props.begin)).toEqual(["0s", "0.5s", "1s"]);
    for (const anim of pillAnims) {
      expect(anim.props.repeatCount).toBe("indefinite");
      expect(anim.props.rotate).toBeUndefined();
    }

    // Verify theme-adaptive compact-badge surface, 14% tint, rx=6, scale(1.15), ×2 and +1 badges
    const scaledBodies = collectVNodes(pillGroups, (n) => n.type === "g" && n.props?.transform === "scale(1.15)");
    expect(scaledBodies).toHaveLength(3);
    const rects = collectVNodes(pillGroups, (n) => n.type === "rect");
    expect(rects.some((r) => r.props.fill === "var(--color-surface)" && r.props.rx === 6 && r.props.strokeWidth === 1.5)).toBe(true);
    expect(rects.some((r) => r.props.fillOpacity === 0.14 && r.props.rx === 5)).toBe(true);
    const texts = collectVNodes(pillGroups, (n) => n.type === "text").map((t) => t.props.children);
    expect(texts).toContain("×2");
    expect(texts).toContain("+1");

    // Reduced-motion mode: ZERO <animateMotion> tags across entire TopologyEdge and 1 static midpoint badge at translate(0, 0) scale(1.15)
    const reducedTree = TopologyEdge({
      id: orEdge.id,
      sourceX: 0,
      sourceY: 0,
      targetX: 300,
      targetY: 0,
      sourcePosition: "right",
      targetPosition: "left",
      style: orEdge.style,
      data: { ...orEdge.data, reduceMotion: true },
    });
    expect(collectVNodes(reducedTree, (n) => n.type === "animateMotion")).toHaveLength(0);
    const reducedPills = collectVNodes(reducedTree, (n) => n.type === "g" && n.props?.className === "topology-flow-pill");
    expect(reducedPills).toHaveLength(1);
    expect(reducedPills[0].props.transform).toBe("translate(0, 0) scale(1.15)");
    const reducedTexts = collectVNodes(reducedPills, (n) => n.type === "text").map((t) => t.props.children);
    expect(reducedTexts).toContain("+3");
  });
});
