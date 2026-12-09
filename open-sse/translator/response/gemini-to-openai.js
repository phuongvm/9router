import { register } from "../index.js";
import { FORMATS } from "../formats.js";
import { ROLE, OPENAI_BLOCK, OPENAI_FINISH, DEFAULT_IMAGE_MIME } from "../schema/index.js";
import { buildChunk } from "../concerns/chunk.js";
import { toOpenAIUsage } from "../concerns/usage.js";
import { reasoningDelta } from "../concerns/reasoning.js";
import { encodeDataUri } from "../concerns/image.js";
import { toOpenAIFinish } from "../concerns/finishReason.js";
import { storeGeminiThoughtSignature } from "../../services/thoughtSignatureStore.js";
import { CORRUPTED_THOUGHT_MAX_BUFFER } from "../../config/runtimeConfig.js";

// Build chunk meta for current gemini state
function chunkMeta(state) {
  return { id: `chatcmpl-${state.messageId}`, created: Math.floor(Date.now() / 1000), model: state.model };
}

// Build a tool_call chunk from a gemini functionCall part (shared by sig/non-sig branches)
function emitFunctionCall(functionCall, state, signature = null) {
  const rawName = functionCall.name;
  // Restore original tool name from mapping (AG cloaking)
  const fcName = state.toolNameMap?.get(rawName) || rawName;
  const fcArgs = functionCall.args || {};
  const toolCallIndex = state.functionIndex++;
  const callId = functionCall.id || `${fcName}-${Date.now()}-${toolCallIndex}`;
  if (signature) {
    storeGeminiThoughtSignature(callId, signature, state.sessionId, state.model);
  }
  const toolCall = {
    id: callId,
    index: toolCallIndex,
    type: OPENAI_BLOCK.FUNCTION,
    function: { name: fcName, arguments: JSON.stringify(fcArgs) },
  };
  // Keep Gemini bookkeeping separate from the shared translator state.toolCalls map.
  // The downstream OpenAI→Claude translator uses state.toolCalls for Claude block
  // metadata; pre-populating it here makes Anthropic tool deltas lose index.
  state.geminiToolCallCount = (state.geminiToolCallCount || 0) + 1;
  return buildChunk(chunkMeta(state), { tool_calls: [toolCall] }, null);
}

// Gemini occasionally leaks its internal thinking into a NON-thought text part,
// wrapped in a symmetric corrupted marker, e.g. "\uC810thinking\n<thought>\uC810<reply>".
// The marker is 1-3 non-word, non-space chars (never "<", so real <think> tags are
// left to the existing think-tag handling) repeated after the thought.
const CORRUPTED_THOUGHT_RE = /^([^\w\s<]{1,3})thinking\r?\n([\s\S]*?)\1\s*/u;
// Possible (still incomplete) start of such a block while streaming.
const CORRUPTED_THOUGHT_OPEN_RE = /^[^\w\s<]{1,3}(?:t(?:h(?:i(?:n(?:k(?:i(?:n(?:g(?:\r?\n[\s\S]*|\r)?)?)?)?)?)?)?)?)?$/u;
// Buffer cap for a suspected block: CORRUPTED_THOUGHT_MAX_BUFFER (config/runtimeConfig.js).

// Split a leading corrupted thought block off `text`.
// Returns { thought, content } when present, else null.
export function splitCorruptedThoughtBlock(text) {
  if (typeof text !== "string") return null;
  const m = text.match(CORRUPTED_THOUGHT_RE);
  if (!m) return null;
  return { thought: m[2].trim(), content: text.slice(m[0].length) };
}

// Emit visible (non-thought) text, routing a corrupted thought block that starts the
// text part to reasoning. Every non-thought text part is inspected; a suspected but
// incomplete block is buffered across parts/stream chunks until its closing marker arrives.
function emitVisibleText(text, state, results) {
  const pending = (state.corruptedThoughtBuffer || "") + text;
  state.corruptedThoughtBuffer = "";
  const split = splitCorruptedThoughtBlock(pending);
  if (split) {
    if (split.thought) results.push(buildChunk(chunkMeta(state), reasoningDelta(split.thought), null));
    if (split.content) results.push(buildChunk(chunkMeta(state), { content: split.content }, null));
    return;
  }
  if (CORRUPTED_THOUGHT_OPEN_RE.test(pending) && pending.length < CORRUPTED_THOUGHT_MAX_BUFFER) {
    state.corruptedThoughtBuffer = pending;
    return;
  }
  results.push(buildChunk(chunkMeta(state), { content: pending }, null));
}

// Release a still-buffered suspected block (no closing marker arrived before a
// non-text part or the finish) as content, keeping output order intact.
function flushCorruptedThoughtBuffer(state, results) {
  if (!state.corruptedThoughtBuffer) return;
  results.push(buildChunk(chunkMeta(state), { content: state.corruptedThoughtBuffer }, null));
  state.corruptedThoughtBuffer = "";
}

// Convert Gemini response chunk to OpenAI format
export function geminiToOpenAIResponse(chunk, state) {
  if (!chunk) return null;
  
  // Handle Antigravity wrapper
  const response = chunk.response || chunk;
  if (!response || !response.candidates?.[0]) return null;

  const results = [];
  const candidate = response.candidates[0];
  const content = candidate.content;

  // Initialize state
  if (!state.messageId) {
    state.messageId = response.responseId || `msg_${Date.now()}`;
    state.model = response.modelVersion || state.model || "gemini";
    state.functionIndex = 0;
    state.geminiToolCallCount = 0;
    results.push(buildChunk(chunkMeta(state), { role: ROLE.ASSISTANT }, null));
  }

  // Process parts
  if (content?.parts) {
    for (const part of content.parts) {
      const hasThoughtSig = part.thoughtSignature || part.thought_signature;
      if (hasThoughtSig && typeof hasThoughtSig === "string") {
        state.pendingThoughtSignature = hasThoughtSig;
      }
      const isThought = part.thought === true;

      // Handle thought signature (thinking mode)
      if (hasThoughtSig) {
        const hasTextContent = part.text !== undefined && part.text !== "";
        const hasFunctionCall = !!part.functionCall;

        // Standalone thoughtSignature part (no text, no functionCall): keep pending for next functionCall
        if (!hasTextContent && !hasFunctionCall) {
          continue;
        }

        if (hasTextContent) {
          if (isThought) results.push(buildChunk(chunkMeta(state), reasoningDelta(part.text), null));
          else emitVisibleText(part.text, state, results);
        }

        if (hasFunctionCall) {
          flushCorruptedThoughtBuffer(state, results);
          results.push(emitFunctionCall(part.functionCall, state, hasThoughtSig));
          state.pendingThoughtSignature = null;
        }
        continue;
      }

      // Text content. Gemini marks model-internal thinking with `thought: true`.
      // Some responses include a thoughtSignature, but Google AI Studio/Gemini API
      // can also stream thought parts without a signature; those must not be
      // surfaced as normal assistant content in OpenAI-compatible clients.
      if (part.text !== undefined && part.text !== "") {
        if (isThought) results.push(buildChunk(chunkMeta(state), reasoningDelta(part.text), null));
        else emitVisibleText(part.text, state, results);
      }

      // Function call
      if (part.functionCall) {
        flushCorruptedThoughtBuffer(state, results);
        const sig = state.pendingThoughtSignature || null;
        results.push(emitFunctionCall(part.functionCall, state, sig));
        state.pendingThoughtSignature = null;
      }

      // Inline data (images)
      const inlineData = part.inlineData || part.inline_data;
      if (inlineData?.data) {
        flushCorruptedThoughtBuffer(state, results);
        const mimeType = inlineData.mimeType || inlineData.mime_type || DEFAULT_IMAGE_MIME;
        results.push(buildChunk(
          chunkMeta(state),
          {
            images: [{
              type: OPENAI_BLOCK.IMAGE_URL,
              image_url: { url: encodeDataUri(mimeType, inlineData.data) }
            }]
          },
          null
        ));
      }
    }
  }

  // Usage metadata - extract before finish reason so we can include it
  const usageMeta = response.usageMetadata || chunk.usageMetadata;
  const geminiUsage = toOpenAIUsage(usageMeta, "gemini");
  if (geminiUsage) state.usage = geminiUsage;

  // Finish reason - include usage in final chunk
  if (candidate.finishReason) {
    flushCorruptedThoughtBuffer(state, results);
    let finishReason = toOpenAIFinish(candidate.finishReason, "gemini");
    if (finishReason === OPENAI_FINISH.STOP && state.geminiToolCallCount > 0) {
      finishReason = OPENAI_FINISH.TOOL_CALLS;
    }
    
    const finalChunk = buildChunk(chunkMeta(state), {}, finishReason);
    
    // Include usage in final chunk for downstream translators
    if (state.usage) {
      finalChunk.usage = state.usage;
    }
    
    results.push(finalChunk);
    state.finishReason = finishReason;
  }

  return results.length > 0 ? results : null;
}

// Register
register(FORMATS.GEMINI, FORMATS.OPENAI, null, geminiToOpenAIResponse);
register(FORMATS.GEMINI_CLI, FORMATS.OPENAI, null, geminiToOpenAIResponse);
register(FORMATS.ANTIGRAVITY, FORMATS.OPENAI, null, geminiToOpenAIResponse);
register(FORMATS.VERTEX, FORMATS.OPENAI, null, geminiToOpenAIResponse);

