import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");

const stubUsageDbUrl =
  "data:text/javascript," +
  encodeURIComponent(`
    export const appendRequestLog = async () => {};
    export const saveRequestDetail = async () => {};
    export const saveRequestUsage = async () => {};
    export const trackPendingRequest = () => ({ touch() {}, finish() {} });
  `);

const stubUndiciUrl =
  "data:text/javascript," +
  encodeURIComponent("export class Agent { constructor() {} }");

const stubUuidUrl =
  "data:text/javascript," +
  encodeURIComponent("export const v4 = () => '00000000-0000-4000-8000-000000000000'; export const v5 = v4;");

const stubDataDirUrl =
  "data:text/javascript," +
  encodeURIComponent("export const DATA_DIR = '/tmp/9router-test-noop';");

const stubThinkingRepoUrl =
  "data:text/javascript," +
  encodeURIComponent("export const readThinking = () => null; export const writeThinking = () => {};");

const stubDbIndexUrl =
  "data:text/javascript," +
  encodeURIComponent("export const getCustomModels = () => []; export const getProviderNodes = () => [];");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/usageDb.js") return { url: stubUsageDbUrl, shortCircuit: true };
    if (specifier === "@/lib/dataDir.js") return { url: stubDataDirUrl, shortCircuit: true };
    if (specifier === "@/lib/db/index.js") return { url: stubDbIndexUrl, shortCircuit: true };
    if (specifier === "undici") return { url: stubUndiciUrl, shortCircuit: true };
    if (specifier === "uuid") return { url: stubUuidUrl, shortCircuit: true };
    if (specifier.endsWith("/src/lib/db/repos/thinkingRepo.js") || specifier.endsWith("/thinkingRepo.js")) {
      return { url: stubThinkingRepoUrl, shortCircuit: true };
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(path.join(repoRoot, "src", specifier.slice(2))).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { FORMATS } = await import("../../open-sse/translator/formats.js");
const { openaiResponsesToOpenAIResponse } = await import(
  "../../open-sse/translator/response/openai-responses.js"
);
const { handleNonStreamingResponse, translateNonStreamingResponse } = await import(
  "../../open-sse/handlers/chatCore/nonStreamingHandler.js"
);
const { canonicalizeUsage } = await import("../../open-sse/utils/usageTracking.js");
const { CodexExecutor } = await import("../../open-sse/executors/codex.js");

const makeResponsesState = (overrides = {}) => ({
  chatId: "chatcmpl-test",
  created: 1700000000,
  model: "gpt-5.6-luna",
  toolCallIndex: 0,
  respToolChatIndex: new Map(),
  finishReasonSent: false,
  ...overrides,
});

describe("openai-responses.js reasoning_tokens passthrough", () => {
  for (const eventType of ["response.completed", "response.done"]) {
    it(`maps output_tokens_details.reasoning_tokens on ${eventType} via buildUsage()`, () => {
      const state = makeResponsesState();
      const chunk = openaiResponsesToOpenAIResponse(
        {
          type: eventType,
          response: {
            usage: {
              input_tokens: 120,
              output_tokens: 80,
              input_tokens_details: { cached_tokens: 20 },
              output_tokens_details: { reasoning_tokens: 45 },
            },
          },
        },
        state
      );

      assert.equal(chunk?.usage?.prompt_tokens, 120);
      assert.equal(chunk?.usage?.completion_tokens, 80);
      assert.equal(chunk?.usage?.total_tokens, 200);
      assert.equal(chunk?.usage?.prompt_tokens_details?.cached_tokens, 20);
      assert.equal(chunk?.usage?.completion_tokens_details?.reasoning_tokens, 45);
      assert.equal(state.usage?.completion_tokens_details?.reasoning_tokens, 45);
    });
  }

  it("falls back to completion_tokens_details.reasoning_tokens and top-level reasoning_tokens", () => {
    const stateNested = makeResponsesState();
    const chunkNested = openaiResponsesToOpenAIResponse(
      {
        type: "response.completed",
        response: {
          usage: {
            input_tokens: 10,
            output_tokens: 20,
            completion_tokens_details: { reasoning_tokens: 12 },
          },
        },
      },
      stateNested
    );
    assert.equal(chunkNested?.usage?.completion_tokens_details?.reasoning_tokens, 12);

    const stateFlat = makeResponsesState();
    const chunkFlat = openaiResponsesToOpenAIResponse(
      {
        type: "response.completed",
        response: {
          usage: {
            input_tokens: 10,
            output_tokens: 20,
            reasoning_tokens: 9,
          },
        },
      },
      stateFlat
    );
    assert.equal(chunkFlat?.usage?.completion_tokens_details?.reasoning_tokens, 9);
  });

  it("omits completion_tokens_details when reasoning_tokens is 0 or absent", () => {
    const state = makeResponsesState();
    const chunk = openaiResponsesToOpenAIResponse(
      {
        type: "response.completed",
        response: {
          usage: {
            input_tokens: 10,
            output_tokens: 20,
            output_tokens_details: { reasoning_tokens: 0 },
          },
        },
      },
      state
    );
    assert.equal(chunk?.usage?.completion_tokens_details, undefined);
  });
});

describe("nonStreamingHandler.js Codex Responses reasoning_tokens parity", () => {
  const makeResponsesBody = (reasoningTokens = 33) => ({
    id: "resp_test_1",
    object: "response",
    created_at: 1700000000,
    model: "gpt-5.6-luna",
    status: "completed",
    output: [
      {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: "ok" }],
      },
    ],
    usage: {
      input_tokens: 100,
      output_tokens: 60,
      total_tokens: 160,
      output_tokens_details: { reasoning_tokens: reasoningTokens },
    },
  });

  it("translateNonStreamingResponse mirrors output_tokens_details.reasoning_tokens to completion_tokens_details", () => {
    const out = translateNonStreamingResponse(
      makeResponsesBody(33),
      FORMATS.OPENAI_RESPONSES,
      FORMATS.OPENAI
    );
    assert.equal(out.usage?.completion_tokens_details?.reasoning_tokens, 33);
  });

  it("handleNonStreamingResponse preserves completion_tokens_details.reasoning_tokens after usage filtering", async () => {
    const result = await handleNonStreamingResponse({
      providerResponse: new Response(JSON.stringify(makeResponsesBody(27)), {
        headers: { "content-type": "application/json" },
      }),
      provider: "codex",
      model: "gpt-5.6-luna",
      sourceFormat: FORMATS.OPENAI,
      targetFormat: FORMATS.OPENAI_RESPONSES,
      body: { model: "gpt-5.6-luna", stream: false, messages: [] },
      stream: false,
      requestStartTime: Date.now(),
      connectionId: "conn-test",
      clientRawRequest: { endpoint: "/v1/chat/completions" },
      trackDone() {},
      appendLog() {},
      reqLogger: { logProviderResponse() {}, logConvertedResponse() {} },
      log: { line() {} },
    });

    assert.equal(result.success, true);
    const json = await result.response.json();
    assert.equal(json.usage?.completion_tokens_details?.reasoning_tokens, 27);
  });

  it("leaves native OPENAI_RESPONSES -> OPENAI_RESPONSES responses untouched", () => {
    const raw = makeResponsesBody(19);
    const out = translateNonStreamingResponse(
      raw,
      FORMATS.OPENAI_RESPONSES,
      FORMATS.OPENAI_RESPONSES
    );
    assert.equal(out, raw);
    assert.equal(out.usage?.completion_tokens_details, undefined);
    assert.equal(out.usage?.output_tokens_details?.reasoning_tokens, 19);
  });
});

describe("usageTracking.js canonicalizeUsage reasoning_tokens", () => {
  it("extracts reasoning_tokens from top-level, completion_tokens_details, and output_tokens_details", () => {
    assert.equal(
      canonicalizeUsage({ prompt_tokens: 10, completion_tokens: 20, reasoning_tokens: 7 })
        ?.reasoning_tokens,
      7
    );
    assert.equal(
      canonicalizeUsage({
        prompt_tokens: 10,
        completion_tokens: 20,
        completion_tokens_details: { reasoning_tokens: 15 },
      })?.reasoning_tokens,
      15
    );
    assert.equal(
      canonicalizeUsage({
        input_tokens: 10,
        output_tokens: 20,
        output_tokens_details: { reasoning_tokens: 23 },
      })?.reasoning_tokens,
      23
    );
  });

  it("follows precedence reasoning_tokens ?? completion_tokens_details ?? output_tokens_details", () => {
    assert.equal(
      canonicalizeUsage({
        prompt_tokens: 10,
        completion_tokens: 20,
        reasoning_tokens: 5,
        completion_tokens_details: { reasoning_tokens: 15 },
        output_tokens_details: { reasoning_tokens: 25 },
      })?.reasoning_tokens,
      5
    );
    assert.equal(
      canonicalizeUsage({
        prompt_tokens: 10,
        completion_tokens: 20,
        completion_tokens_details: { reasoning_tokens: 15 },
        output_tokens_details: { reasoning_tokens: 25 },
      })?.reasoning_tokens,
      15
    );
  });

  it("omits reasoning_tokens when zero or absent", () => {
    const out = canonicalizeUsage({
      prompt_tokens: 10,
      completion_tokens: 20,
      completion_tokens_details: { reasoning_tokens: 0 },
    });
    assert.equal("reasoning_tokens" in out, false);
  });
});

describe("executors/codex.js gpt-5.6-luna reasoning regression", () => {
  const executor = new CodexExecutor();

  for (const effort of ["low", "medium", "high", "xhigh"]) {
    it(`preserves explicit reasoning_effort='${effort}' with summary:'auto' and ENCRYPTED_REASONING`, () => {
      const transformed = executor.transformRequest(
        "gpt-5.6-luna",
        {
          model: "gpt-5.6-luna",
          input: "hello",
          reasoning_effort: effort,
        },
        true,
        {}
      );

      assert.deepEqual(transformed.reasoning, { effort, summary: "auto" });
      assert.equal("reasoning_effort" in transformed, false);
      assert.ok(Array.isArray(transformed.include));
      assert.ok(transformed.include.includes("reasoning.encrypted_content"));
    });
  }

  it("preserves explicit reasoning object, attaches summary:'auto', and keeps existing include items", () => {
    const transformed = executor.transformRequest(
      "gpt-5.6-luna",
      {
        model: "gpt-5.6-luna",
        input: "hello",
        reasoning: { effort: "high" },
        include: ["message.output_text.logprobs"],
      },
      true,
      {}
    );

    assert.deepEqual(transformed.reasoning, { effort: "high", summary: "auto" });
    assert.deepEqual(transformed.include, [
      "message.output_text.logprobs",
      "reasoning.encrypted_content",
    ]);
  });
});
