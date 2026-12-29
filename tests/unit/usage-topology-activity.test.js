import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transformWithOxc } from "vite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as localDb from "@/lib/localDb";
import * as usageDb from "@/lib/usageDb.js";
import * as authService from "@/sse/services/auth.js";
import * as modelService from "@/sse/services/model.js";
import * as keyAccessService from "@/sse/services/keyAccess.js";
import * as tokenRefreshService from "@/sse/services/tokenRefresh.js";
import { getActiveProviders, statsEmitter } from "@/lib/db/repos/usageRepo.js";
import { handleSystemone } from "@/sse/handlers/systemone.js";
import { resolveSmartChoice } from "@/sse/services/systemoneRouter.js";
import { handleEmbeddings } from "@/sse/handlers/embeddings.js";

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

const JSX_STUB_SPECIFIERS = new Map([
  ["react/jsx-runtime", "export const jsx = () => null; export const jsxs = () => null; export const Fragment = Symbol('Fragment');"],
  ["react", "export const memo = (x) => x; export const useState = (v) => [v, () => {}]; export const useEffect = () => {}; export const useMemo = (fn) => fn(); export const useCallback = (fn) => fn; export const useRef = (v) => ({ current: v }); export default {};"],
  ["prop-types", "const chain = new Proxy(() => null, { get: () => chain }); export default chain;"],
  ["next/navigation", "export const useSearchParams = () => new URLSearchParams(); export const useRouter = () => ({ replace: () => {} });"],
  ["next/dynamic", "export default () => () => null;"],
  ["@xyflow/react", "export const ReactFlow = () => null; export const Handle = () => null; export const Position = { Top: 'top', Bottom: 'bottom', Left: 'left', Right: 'right' }; export const Controls = () => null; export const BaseEdge = () => null; export const getBezierPath = () => ['']; export const useStore = () => ''; export const useUpdateNodeInternals = () => () => {};"],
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
} = UsageStatsMod;
const { buildLayout, countVisibleActiveProviders } = ProviderTopologyMod;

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

describe("500ms activity flash hold and rapid-burst deadline extension", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds sub-40ms local Ollaya activity visibly for 500ms", () => {
    expect(MIN_ACTIVITY_FLASH_MS).toBe(500);
    let now = 1000;
    const snapshots = [];
    const controller = createActivityFlashController({
      flashMs: MIN_ACTIVITY_FLASH_MS,
      nowFn: () => now,
      onChange: (list) => snapshots.push({ t: now, list }),
    });

    controller.showActivity(new Set(["ollaya"]));
    expect(snapshots.at(-1)).toEqual({ t: 1000, list: ["ollaya"] });

    // Request finishes 30ms later
    now = 1030;
    controller.showActivity(new Set());
    expect(snapshots.at(-1)).toEqual({ t: 1030, list: ["ollaya"] });

    // Still visible at t = 1499ms (499ms after start)
    now = 1499;
    vi.advanceTimersByTime(469);
    expect(snapshots.at(-1).list).toEqual(["ollaya"]);

    // Extinguishes at t = 1500ms (500ms after start)
    now = 1500;
    vi.advanceTimersByTime(1);
    expect(snapshots.at(-1)).toEqual({ t: 1500, list: [] });
  });

  it("extends visibleUntil on rapid back-to-back bursts instead of truncating on first deadline", () => {
    let now = 2000;
    let currentActive = [];
    const controller = createActivityFlashController({
      flashMs: MIN_ACTIVITY_FLASH_MS,
      nowFn: () => now,
      onChange: (list) => {
        currentActive = list;
      },
    });

    // Request 1 starts at t=2000, ends at t=2030 (initial deadline = 2500)
    controller.showActivity(new Set(["ollaya"]));
    now = 2030;
    controller.showActivity(new Set());
    expect(currentActive).toEqual(["ollaya"]);

    // Request 2 arrives at t=2400 (within initial 500ms window!) and finishes at t=2430
    now = 2400;
    vi.advanceTimersByTime(370);
    controller.showActivity(new Set(["ollaya"]));
    now = 2430;
    vi.advanceTimersByTime(30);
    controller.showActivity(new Set());

    // At t=2550 (past Request 1's 2500 deadline, before Request 2's 2900 deadline), MUST still be visible!
    now = 2550;
    vi.advanceTimersByTime(120);
    expect(currentActive).toEqual(["ollaya"]);

    // Expires cleanly at t=2900 (2400 + 500ms)
    now = 2900;
    vi.advanceTimersByTime(350);
    expect(currentActive).toEqual([]);
  });
});

describe("ProviderTopology static nodes & visible activeCount consistency", () => {
  it("computes RouterNode activeCount strictly from rendered providers without mounting transient failover nodes", () => {
    const providers = [
      { provider: "ollaya", name: "Ollaya System One (Local GPU)" },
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
    const onActivity = () => {
      observedFrames.push(getActiveProviders());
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

      observedFrames.length = 0;
      const choice = await resolveSmartChoice({
        body: { messages: [{ role: "user", content: "live Smart Router SSE activity" }] },
        models: ["cx/gpt-5-mini", "ds/deepseek-v4"],
        routerModel: "ollaya/pplx-decider:flash-fp16",
        log: { debug: vi.fn(), warn: vi.fn(), info: vi.fn() },
      });
      expect(choice?.choice).toBe("ds/deepseek-v4");
      expect(observedFrames).toEqual([["ollaya"], [], ["openrouter"], []]);
    } finally {
      statsEmitter.off("activity", onActivity);
    }
  });

  it("emits live statsEmitter 'activity' frames on POST /v1/embeddings while keeping embeddingsCore.js free of src/ imports", async () => {
    const observedFrames = [];
    const onActivity = () => {
      observedFrames.push(getActiveProviders());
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

      // Verify 9ROUTER-INV-8 & zero src/ imports in open-sse/handlers/embeddingsCore.js
      const coreSrc = fs.readFileSync(
        new URL("../../open-sse/handlers/embeddingsCore.js", import.meta.url),
        "utf8"
      );
      expect(coreSrc).not.toMatch(/from\s+["'](?:\.\.\/)+src\//);
      expect(coreSrc).not.toMatch(/from\s+["']@\//);
      expect(coreSrc).toContain("buildEmbeddingProxyOptions");
      expect(coreSrc).toContain("shouldUseProxyFetch");
    } finally {
      statsEmitter.off("activity", onActivity);
    }
  });
});
