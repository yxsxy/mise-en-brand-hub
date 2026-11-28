// Feature: Gemini client.
// Plain REST calls to the Gemini API. Rules:
//   - Only call this from a user action. Never in a loop.
//   - On 503 (or 429 / 500), retry once with the fallback model.
//   - Log every call to ClickHouse (model, prompt, settings, text output). Never image data.
// Model names and settings live in lib/config/models.ts.

import { requireEnv } from "./env";
import { errorText, fetchWithTimeout, messageOf } from "./http";
import { chInsert } from "./clickhouse";
import { GEMINI_BASE_URL, MODEL_SETTINGS, MODELS } from "./config/models";

type Part = { text?: string; inlineData?: { mimeType: string; data: string } };
type GenResponse = { candidates?: { content?: { parts?: Part[] } }[] };

const RETRY_STATUS = new Set([429, 500, 503]);

async function logCall(entry: {
  feature: string;
  model: string;
  prompt: string;
  settings: unknown;
  output: string;
  status: "ok" | "error" | "fallback";
  error?: string;
  latency_ms: number;
}) {
  try {
    await chInsert("model_calls", [
      {
        call_id: crypto.randomUUID(),
        ...entry,
        prompt: entry.prompt.slice(0, 20_000),
        settings: JSON.stringify(entry.settings),
        output: entry.output.slice(0, 20_000),
        error: entry.error ?? "",
      },
    ]);
  } catch {
    // Logging must never break the user action.
  }
}

async function callModel(model: string, body: unknown) {
  const res = await fetchWithTimeout(
    `${GEMINI_BASE_URL}/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "x-goog-api-key": requireEnv("GEMINI_API_KEY"), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    MODEL_SETTINGS.timeoutMs,
  );
  return res;
}

// Generate text. Set json: true to ask for a JSON answer.
export async function generateText(opts: {
  feature: string;
  prompt: string;
  system?: string;
  json?: boolean;
  strict?: boolean;
}): Promise<{ text: string; model: string; fallback: boolean }> {
  const settings = opts.strict ? MODEL_SETTINGS.textStrict : MODEL_SETTINGS.text;
  const body = {
    ...(opts.system ? { systemInstruction: { parts: [{ text: opts.system }] } } : {}),
    contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
    generationConfig: { ...settings, ...(opts.json ? { responseMimeType: "application/json" } : {}) },
  };
  const started = Date.now();
  const models = [MODELS.text, MODELS.textFallback];
  let lastError = "";
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      const res = await callModel(model, body);
      if (!res.ok) {
        lastError = await errorText(res);
        if (i === 0 && RETRY_STATUS.has(res.status)) continue;
        throw new Error(lastError);
      }
      const json = (await res.json()) as GenResponse;
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      await logCall({ feature: opts.feature, model, prompt: `${opts.system ?? ""}\n---\n${opts.prompt}`, settings, output: text, status: i === 0 ? "ok" : "fallback", latency_ms: Date.now() - started });
      return { text, model, fallback: i > 0 };
    } catch (err) {
      lastError = messageOf(err);
      if (i === 0 && /Timed out/.test(lastError)) continue;
      break;
    }
  }
  await logCall({ feature: opts.feature, model: models.join(" > "), prompt: opts.prompt, settings, output: "", status: "error", error: lastError, latency_ms: Date.now() - started });
  throw new Error(`Gemini: ${lastError}`);
}
