// Feature: model config.
// Every Gemini model name and setting lives here, and nowhere else.
// To use your own key or other models, change only this file and GEMINI_API_KEY.
// Rules: call Gemini only on a user action (no loops), retry once with the
// fallback model on a 503, and log every call (see the model_calls table).
//
// The names below are a first guess. /api/health lists the models your key can use,
// so check them there and update this file if a name is missing.

export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export const MODELS = {
  // Text: extraction, copy, review against the 10/10 examples.
  text: "gemini-2.5-flash",
  textFallback: "gemini-2.5-flash-lite",
  // Images: generation and editing (background removal for speaker photos).
  image: "gemini-2.5-flash-image",
  imageFallback: "gemini-2.5-flash-image",
} as const;

export const MODEL_SETTINGS = {
  text: { temperature: 0.4, maxOutputTokens: 2048 },
  textStrict: { temperature: 0.1, maxOutputTokens: 2048 },
  timeoutMs: 45_000,
} as const;
