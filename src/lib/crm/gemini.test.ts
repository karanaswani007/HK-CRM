import assert from "node:assert/strict";
import { test } from "node:test";
import { generateGeminiText } from "./gemini.ts";

test("sends a server-side Gemini request and joins response text parts", async () => {
  let requestUrl = "";
  let requestHeaders: Headers | undefined;
  let requestBody: Record<string, unknown> | undefined;
  const result = await generateGeminiText(
    "test-api-key",
    "Follow the system instruction.",
    "Answer this question.",
    async (input, init) => {
      requestUrl = String(input);
      requestHeaders = new Headers(init?.headers);
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({
        candidates: [{ content: { parts: [{ text: "A grounded " }, { text: "answer." }] } }],
      });
    },
  );

  assert.equal(
    requestUrl,
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent",
  );
  assert.equal(requestHeaders?.get("x-goog-api-key"), "test-api-key");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.text, "A grounded answer.");
  assert.deepEqual(requestBody?.systemInstruction, {
    parts: [{ text: "Follow the system instruction." }],
  });
});

test("does not call Gemini without a configured key", async () => {
  let called = false;
  const result = await generateGeminiText("", "system", "prompt", async () => {
    called = true;
    return Response.json({});
  });

  assert.equal(called, false);
  assert.deepEqual(result, {
    ok: false,
    error: "Gemini is not configured in this environment yet.",
  });
});

test("reports provider and empty-response errors without exposing credentials", async () => {
  const rejected = await generateGeminiText("test-api-key", "system", "prompt", async () =>
    new Response("", { status: 429 }),
  );
  assert.deepEqual(rejected, {
    ok: false,
    error: "Gemini request failed (429). Nothing was changed.",
  });

  const empty = await generateGeminiText("test-api-key", "system", "prompt", async () =>
    Response.json({ candidates: [] }),
  );
  assert.deepEqual(empty, { ok: false, error: "Gemini returned an empty response." });
  assert.equal(JSON.stringify([rejected, empty]).includes("test-api-key"), false);
});
