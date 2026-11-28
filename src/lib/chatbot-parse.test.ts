import { describe, expect, it } from "bun:test";
import { parseCompletionText } from "./chatbot-provider.server";

describe("parseCompletionText", () => {
  it("reads JSON followed by a stray stream end marker", () => {
    const r = parseCompletionText('{"choices":[{"message":{"content":"Hi"}}]}data: [DONE]');
    expect(r?.choices?.[0]?.message?.content).toBe("Hi");
  });
  it("merges streamed chunks including tool calls", () => {
    const raw = [
      'data: {"choices":[{"delta":{"content":"He"}}]}',
      'data: {"choices":[{"delta":{"content":"llo","tool_calls":[{"index":0,"id":"t1","function":{"name":"count_rows","arguments":"{\\"t"}}]}}]}',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\":1}"}}]}}]}',
      "data: [DONE]",
    ].join("\n");
    const m = parseCompletionText(raw)?.choices?.[0]?.message;
    expect(m?.content).toBe("Hello");
    expect(m?.tool_calls?.[0]?.function.arguments).toBe('{"t":1}');
  });
  it("returns null for non-JSON text", () => {
    expect(parseCompletionText("<html>bad gateway</html>")).toBeNull();
  });
});
