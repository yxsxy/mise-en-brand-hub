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
    ], 8_000); // Short wait: a sleeping database must not hold up the user action.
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
  schema?: unknown; // a JSON schema: Gemini can then only answer in this shape
}): Promise<{ text: string; model: string; fallback: boolean }> {
  const settings = opts.strict ? MODEL_SETTINGS.textStrict : MODEL_SETTINGS.text;
  const body = {
    ...(opts.system ? { systemInstruction: { parts: [{ text: opts.system }] } } : {}),
    contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
    generationConfig: {
      ...settings,
      ...(opts.json || opts.schema ? { responseMimeType: "application/json" } : {}),
      ...(opts.schema ? { responseSchema: opts.schema } : {}),
    },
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

// Generate one image. Returns a data URL. The log keeps the prompt, never the image.
// With opts.image (a data URL), Gemini edits that image instead (speaker photos).
export async function generateImage(opts: { feature: string; prompt: string; aspectRatio?: string; image?: string }): Promise<{ dataUrl: string; model: string }> {
  const input = opts.image?.match(/^data:([^;]+);base64,(.+)$/);
  if (opts.image && !input) throw new Error("Not an image.");
  const parts: Part[] = input ? [{ inlineData: { mimeType: input[1], data: input[2] } }, { text: opts.prompt }] : [{ text: opts.prompt }];
  const started = Date.now();
  const models = [MODELS.image, MODELS.imageFallback];
  let lastError = "";
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    for (const withRatio of opts.aspectRatio ? [true, false] : [false]) {
      const body = {
        contents: [{ role: "user", parts }],
        generationConfig: { responseModalities: ["IMAGE"], ...(withRatio ? { imageConfig: { aspectRatio: opts.aspectRatio } } : {}) },
      };
      try {
        const res = await callModel(model, body);
        if (!res.ok) {
          lastError = await errorText(res);
          if (res.status === 400 && withRatio) continue; // Older models do not know imageConfig.
          break;
        }
        const json = (await res.json()) as GenResponse;
        const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (!part?.inlineData) {
          lastError = "The model returned no image.";
          break;
        }
        await logCall({ feature: opts.feature, model, prompt: opts.prompt, settings: { aspectRatio: withRatio ? opts.aspectRatio : "default", edit: Boolean(input) }, output: "[image]", status: i === 0 ? "ok" : "fallback", latency_ms: Date.now() - started });
        return { dataUrl: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`, model };
      } catch (err) {
        lastError = messageOf(err);
        break;
      }
    }
  }
  await logCall({ feature: opts.feature, model: models.join(" > "), prompt: opts.prompt, settings: { aspectRatio: opts.aspectRatio ?? "default", edit: Boolean(input) }, output: "", status: "error", error: lastError, latency_ms: Date.now() - started });
  throw new Error(`Gemini image: ${lastError}`);
}

// Ask Gemini a question about an image. Returns parsed JSON.
export async function reviewImage<T>(opts: { feature: string; dataUrl: string; question: string }): Promise<T> {
  const m = opts.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) throw new Error("Not an image.");
  const started = Date.now();
  const body = {
    contents: [{ role: "user", parts: [{ inlineData: { mimeType: m[1], data: m[2] } }, { text: opts.question }] }],
    generationConfig: { ...MODEL_SETTINGS.textStrict, responseMimeType: "application/json" },
  };
  const models = [MODELS.text, MODELS.textFallback];
  let lastError = "";
  for (let i = 0; i < models.length; i++) {
    const res = await callModel(models[i], body);
    if (!res.ok) {
      lastError = await errorText(res);
      if (i === 0 && RETRY_STATUS.has(res.status)) continue;
      break;
    }
    const json = (await res.json()) as GenResponse;
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "{}";
    await logCall({ feature: opts.feature, model: models[i], prompt: opts.question, settings: MODEL_SETTINGS.textStrict, output: text, status: i === 0 ? "ok" : "fallback", latency_ms: Date.now() - started });
    return JSON.parse(text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim()) as T;
  }
  await logCall({ feature: opts.feature, model: models.join(" > "), prompt: opts.question, settings: {}, output: "", status: "error", error: lastError, latency_ms: Date.now() - started });
  throw new Error(`Gemini review: ${lastError}`);
}

// Parse a JSON answer. Removes code fences and trailing commas first.
export function parseJson<T>(raw: string): T {
  const text = raw.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  try {
    return JSON.parse(text) as T;
  } catch {
    const start = text.search(/[[{]/);
    const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    const cut = start >= 0 && end > start ? text.slice(start, end + 1) : text;
    return JSON.parse(cut.replace(/,\s*([}\]])/g, "$1")) as T;
  }
}

// Ask for JSON and parse it. If the answer does not parse, ask once more.
export async function generateJson<T>(opts: Parameters<typeof generateText>[0]): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const { text } = await generateText({ ...opts, json: true, feature: attempt ? `${opts.feature}_retry` : opts.feature });
    try {
      return parseJson<T>(text);
    } catch (err) {
      lastError = messageOf(err);
    }
  }
  throw new Error(`Gemini returned JSON that could not be read twice: ${lastError}`);
}
