import { describe, it, expect, vi } from "vitest";

// Vitest twin of gemini-corrupted-thought-block.test.mjs (node --test) so the regression also
// runs in the standard `vitest run` suite. Keep the signature store in RAM only.
vi.mock("@/lib/db/helpers/kvStore.js", () => ({
  makeKv: () => ({
    get: async () => null,
    set: async () => {},
    remove: async () => {},
    getAll: async () => ({}),
  }),
}));

const { geminiToOpenAIResponse } = await import("../../open-sse/translator/response/gemini-to-openai.js");
const { CORRUPTED_THOUGHT_MAX_BUFFER } = await import("../../open-sse/config/runtimeConfig.js");

// Real leaked payload (lambert state.db rows 63736 / 63785).
const THOUGHT = "Let's give a concise acknowledgment in Vietnamese.";
const REPLY = "Rõ, Commander. Hệ thống trên `asus-vb` đã sẵn sàng cho nhiệm vụ tiếp theo.";
const LEAKED = `점thinking\n${THOUGHT}점${REPLY}`;

const chunk = (parts, finishReason) => ({
  responseId: "r1",
  modelVersion: "gemini-3-pro",
  candidates: [{ content: { role: "model", parts }, ...(finishReason ? { finishReason } : {}) }],
});

function run(chunks) {
  const state = {};
  const deltas = chunks.flatMap((c) => geminiToOpenAIResponse(c, state) || []).map((r) => r.choices[0].delta);
  return {
    content: deltas.map((d) => d.content || "").join(""),
    reasoning: deltas.map((d) => d.reasoning_content || "").join(""),
  };
}

describe("gemini-to-openai corrupted thought block", () => {
  it("routes a leading block to reasoning_content and keeps only the reply as content", () => {
    expect(run([chunk([{ text: LEAKED }], "STOP")])).toEqual({ content: REPLY, reasoning: THOUGHT });
  });

  it("reassembles a block split across stream chunks", () => {
    const pieces = ["점", "think", `ing\n${THOUGHT}`, `점${REPLY}`];
    const r = run(pieces.map((t, i) => chunk([{ text: t }], i === pieces.length - 1 ? "STOP" : undefined)));
    expect(r).toEqual({ content: REPLY, reasoning: THOUGHT });
  });

  it("routes a block that starts a later non-thought text part", () => {
    expect(run([chunk([{ text: "Intro. " }, { text: "점thinking\nx점tail" }], "STOP")]))
      .toEqual({ content: "Intro. tail", reasoning: "x" });
    expect(run([chunk([{ text: "Intro. " }]), chunk([{ text: LEAKED }], "STOP")]))
      .toEqual({ content: `Intro. ${REPLY}`, reasoning: THOUGHT });
  });

  it("leaves genuine thought parts, plain replies and unclosed blocks as they were", () => {
    expect(run([chunk([{ text: "plan", thought: true }, { text: "**Bold** answer" }], "STOP")]))
      .toEqual({ content: "**Bold** answer", reasoning: "plan" });
    expect(run([chunk([{ text: "점thinking\nno closing marker" }]), chunk([], "STOP")]))
      .toEqual({ content: "점thinking\nno closing marker", reasoning: "" });
  });

  it("releases a suspected block as content once it reaches the config buffer cap", () => {
    const head = "점thinking\n";
    const below = head + "a".repeat(CORRUPTED_THOUGHT_MAX_BUFFER - head.length - 1);
    // Below the cap the suspect is held back (nothing emitted yet).
    expect(run([chunk([{ text: below }])])).toEqual({ content: "", reasoning: "" });
    // At the cap it is emitted as content right away, without waiting for finish.
    const atCap = head + "a".repeat(CORRUPTED_THOUGHT_MAX_BUFFER - head.length);
    expect(run([chunk([{ text: atCap }])])).toEqual({ content: atCap, reasoning: "" });
  });
});
