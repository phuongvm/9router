import { describe, expect, it, vi } from "vitest";
import { handleComboChat, handleFusionChat } from "../../open-sse/services/combo.js";

const mockLog = {
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
};

function makeSseResponse(chunks, headers = {}) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "content-type": "text/event-stream", ...headers },
  });
}

describe("combo x-model-id response stamping", () => {
  it("stamps x-model-id with resolved provider/model on 2xx JSON combo response", async () => {
    const res = await handleComboChat({
      body: { messages: [{ role: "user", content: "hi" }] },
      models: ["cx/gpt-5.6-sol"],
      handleSingleModel: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      log: mockLog,
      comboName: "cb-agent-coder",
    });

    expect(res.ok).toBe(true);
    expect(res.headers.get("x-model-id")).toBe("cx/gpt-5.6-sol");
  });

  it("preserves nested combo resolved leaf x-model-id when outer member has no slash", async () => {
    const res = await handleComboChat({
      body: { messages: [{ role: "user", content: "hi" }] },
      models: ["cb-gpt-sol"],
      handleSingleModel: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "x-model-id": "cx/gpt-5.6-sol",
          },
        }),
      log: mockLog,
      comboName: "cb-agent-coder",
    });

    expect(res.ok).toBe(true);
    expect(res.headers.get("x-model-id")).toBe("cx/gpt-5.6-sol");
  });

  it("stamps x-model-id on 2xx SSE combo response when stream model matches", async () => {
    const res = await handleComboChat({
      body: { messages: [{ role: "user", content: "hi" }], stream: true },
      models: ["cx/gpt-5.6-sol"],
      handleSingleModel: async () =>
        makeSseResponse([
          'data: {"id":"1","model":"gpt-5.6-sol","choices":[{"delta":{"content":"hello"}}]}\n\n',
          "data: [DONE]\n\n",
        ]),
      log: mockLog,
      comboName: "cb-agent-coder",
    });

    expect(res.ok).toBe(true);
    expect(res.headers.get("x-model-id")).toBe("cx/gpt-5.6-sol");
  });

  it("drops mismatched nested x-model-id during SSE peek when stream reports another model", async () => {
    const res = await handleComboChat({
      body: { messages: [{ role: "user", content: "hi" }], stream: true },
      models: ["cb-gpt-sol"],
      handleSingleModel: async () =>
        makeSseResponse(
          [
            'data: {"id":"1","model":"nemotron-free","choices":[{"delta":{"content":"hi"}}]}\n\n',
            "data: [DONE]\n\n",
          ],
          { "x-model-id": "cx/gpt-5.6-sol" }
        ),
      log: mockLog,
      comboName: "cb-agent-coder",
    });

    expect(res.ok).toBe(true);
    expect(res.headers.get("x-model-id")).toBeNull();
  });

  it("stamps x-model-id on single-model fusion response", async () => {
    const res = await handleFusionChat({
      body: { messages: [{ role: "user", content: "hi" }] },
      models: ["ag/claude-opus-5-5"],
      handleSingleModel: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      log: mockLog,
      comboName: "cb-fusion",
    });

    expect(res.ok).toBe(true);
    expect(res.headers.get("x-model-id")).toBe("ag/claude-opus-5-5");
  });
});
