// Feature: model config.
// Every Gemini model name and setting lives here, and nowhere else.
// To use your own key or other models, change only this file and GEMINI_API_KEY.
// Rules: call Gemini only on a user action (no loops), retry once with the
// fallback model on a 503, and log every call (see the model_calls table).
//
// /api/health lists the models your key can use. These names were checked there on
// 28 Nov 2026. Preview models can return 503 more often, so each role has a stable fallback.

export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export const MODELS = {
  // Text: extraction, copy, review against the 10/10 examples.
  text: "gemini-3-flash-preview",
  textFallback: "gemini-2.5-flash",
  // Images: generation and editing (background removal for speaker photos).
  image: "gemini-3.1-flash-image",
  imageFallback: "gemini-2.5-flash-image",
} as const;

export const MODEL_SETTINGS = {
  // Gemini 3 models think before they answer, and thinking uses output tokens, so the
  // limit is high. A low limit cuts the JSON answer in the middle.
  text: { temperature: 0.4, maxOutputTokens: 8192 },
  textStrict: { temperature: 0.1, maxOutputTokens: 8192 },
  timeoutMs: 45_000,
} as const;
