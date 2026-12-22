export type GeminiResult =
  | { ok: true; text: string }
  | { ok: false; error: string };

type GeminiResponse = {
  candidates?: {
    content?: {
      parts?: { text?: string }[];
    };
  }[];
};

const MODEL = "gemini-helium";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export async function generateGeminiText(
  apiKey: string | undefined,
  system: string,
  prompt: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiResult> {
  const key = apiKey?.trim();
  if (!key) {
    return { ok: false, error: "Gemini is not configured in this environment yet." };
  }

  const response = await fetchImpl(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 700, temperature: 0.3 },
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    return {
      ok: false,
      error: `Gemini request failed (${response.status}). Nothing was changed.`,
    };
  }

  let body: GeminiResponse;
  try {
    body = (await response.json()) as GeminiResponse;
  } catch {
    return { ok: false, error: "Gemini returned an unreadable response." };
  }
  const text =
    body.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";
  if (!text) return { ok: false, error: "Gemini returned an empty response." };
  return { ok: true, text };
}
