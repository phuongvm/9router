// node --test --experimental-test-module-mocks tests/unit/gemini-corrupted-thought-block.test.mjs
// Gemini sometimes leaks its thinking into a NON-thought text part wrapped in a symmetric
// corrupted marker ("점thinking\n...점reply"). The translator must route the inner thought to
// reasoning_content and surface only the reply as content.
import assert from "node:assert/strict";
import { mock, describe, it, before } from "node:test";

const here = (rel) => new URL(rel, import.meta.url).href;
// Side-effect dependencies irrelevant to text routing (registry, DB-backed signature
// store, undici-backed image fetcher) are stubbed so the translator loads standalone.
mock.module(here("../../open-sse/translator/index.js"), { namedExports: { register() {} } });
mock.module(here("../../open-sse/services/thoughtSignatureStore.js"), {
  namedExports: { storeGeminiThoughtSignature() {} },
});
mock.module(here("../../open-sse/translator/concerns/image.js"), {
  namedExports: { encodeDataUri: (m, d) => `data:${m};base64,${d}` },
});

let geminiToOpenAIResponse;
let splitCorruptedThoughtBlock;
before(async () => {
  ({ geminiToOpenAIResponse, splitCorruptedThoughtBlock } = await import(
    "../../open-sse/translator/response/gemini-to-openai.js"
  ));
});

// Real leaked payload (lambert state.db rows 63736 / 63785).
const LEAKED =
  "\uC810thinking\nLet's give a concise acknowledgment in Vietnamese.\uC810R\u00F5, Commander. " +
  "H\u1EC7 th\u1ED1ng tr\u00EAn `asus-vb` \u0111\u00E3 s\u1EB5n s\u00E0ng cho nhi\u1EC7m v\u1EE5 ti\u1EBFp theo.";
const REPLY =
  "R\u00F5, Commander. H\u1EC7 th\u1ED1ng tr\u00EAn `asus-vb` \u0111\u00E3 s\u1EB5n s\u00E0ng cho nhi\u1EC7m v\u1EE5 ti\u1EBFp theo.";
const THOUGHT = "Let's give a concise acknowledgment in Vietnamese.";

const chunk = (parts, finishReason) => ({
  responseId: "r1",
  modelVersion: "gemini-3-pro",
  candidates: [{ content: { role: "model", parts }, ...(finishReason ? { finishReason } : {}) }],
});

function run(chunks) {
  const state = {};
  const out = [];
  for (const c of chunks) out.push(...(geminiToOpenAIResponse(c, state) || []));
  const deltas = out.map((r) => r.choices[0].delta);
  return {
    content: deltas.map((d) => d.content || "").join(""),
    reasoning: deltas.map((d) => d.reasoning_content || "").join(""),
    finish: out.at(-1).choices[0].finish_reason,
  };
}

describe("splitCorruptedThoughtBlock", () => {
  it("splits the real leaked payload", () => {
    assert.deepEqual(splitCorruptedThoughtBlock(LEAKED), { thought: THOUGHT, content: REPLY });
  });

  it("accepts CRLF and multi-char markers", () => {
    assert.deepEqual(splitCorruptedThoughtBlock("##thinking\r\nplan\nmore##  Answer"), {
      thought: "plan\nmore",
      content: "Answer",
    });
  });

  it("ignores normal text, real <think> tags, asymmetric markers and mid-text blocks", () => {
    for (const text of [
      "Hello world",
      "<think>\nx\n</think>reply",
      "\uC810thinking\nnever closed",
      "\uC810thinking\nwrong close#reply",
      "reply first \uC810thinking\nx\uC810tail",
      "**thinking** about it",
      "thinking\nx",
    ]) {
      assert.equal(splitCorruptedThoughtBlock(text), null, text);
    }
  });
});

describe("geminiToOpenAIResponse corrupted thought block", () => {
  it("routes the block in a single non-thought part to reasoning_content", () => {
    const r = run([chunk([{ text: LEAKED }], "STOP")]);
    assert.equal(r.content, REPLY);
    assert.equal(r.reasoning, THOUGHT);
    assert.equal(r.finish, "stop");
  });

  it("routes the block when it arrives on a thoughtSignature text part", () => {
    const r = run([chunk([{ text: LEAKED, thoughtSignature: "sig" }], "STOP")]);
    assert.equal(r.content, REPLY);
    assert.equal(r.reasoning, THOUGHT);
  });

  it("reassembles a block split across stream chunks", () => {
    const pieces = ["\uC810", "think", "ing\nLet's give a concise ", "acknowledgment in Vietnamese.", "\uC810R\u00F5, Commander. ", REPLY.slice("R\u00F5, Commander. ".length)];
    const r = run(pieces.map((t, i) => chunk([{ text: t }], i === pieces.length - 1 ? "STOP" : undefined)));
    assert.equal(r.content, REPLY);
    assert.equal(r.reasoning, THOUGHT);
  });

  it("leaves genuine thought parts and plain replies untouched", () => {
    const r = run([chunk([{ text: "plan", thought: true }, { text: "Hello" }, { text: " world" }], "STOP")]);
    assert.equal(r.reasoning, "plan");
    assert.equal(r.content, "Hello world");
  });

  it("routes a block that starts a later non-thought text part, keeping order with tool calls", () => {
    // Later qualifying part in the same chunk.
    let r = run([chunk([{ text: "Intro. " }, { text: "\uC810thinking\nx\uC810tail" }], "STOP")]);
    assert.equal(r.content, "Intro. tail");
    assert.equal(r.reasoning, "x");

    // Later qualifying part arriving in a later stream chunk, after prior visible content.
    r = run([chunk([{ text: "Intro. " }]), chunk([{ text: LEAKED }], "STOP")]);
    assert.equal(r.content, "Intro. " + REPLY);
    assert.equal(r.reasoning, THOUGHT);

    // A suspected (unclosed) block buffered before a functionCall is released as content
    // ahead of the tool call, so delta order is preserved.
    const state = {};
    const out = geminiToOpenAIResponse(
      chunk([{ text: "\uC810thin" }, { functionCall: { name: "ls", args: {} } }], "STOP"),
      state,
    );
    const kinds = out.map((o) => o.choices[0].delta).filter((d) => d.content || d.tool_calls)
      .map((d) => (d.content ? `c:${d.content}` : `t:${d.tool_calls[0].function.name}`));
    assert.deepEqual(kinds, ["c:\uC810thin", "t:ls"]);
    assert.equal(out.at(-1).choices[0].finish_reason, "tool_calls");
  });

  it("flushes an unclosed suspected block as content at finish", () => {
    const r = run([chunk([{ text: "\uC810thinking\nno closing marker" }]), chunk([], "STOP")]);
    assert.equal(r.content, "\uC810thinking\nno closing marker");
    assert.equal(r.reasoning, "");
    assert.equal(r.finish, "stop");
  });

  it("does not delay markdown-leading replies", () => {
    const state = {};
    const out = geminiToOpenAIResponse(chunk([{ text: "**Bold** answer" }]), state);
    assert.equal(out.map((r) => r.choices[0].delta.content || "").join(""), "**Bold** answer");
  });
});
