// Feature: HTTP helper.
// All partner APIs (Gemini, Tavily, Figma, ClickHouse) are called with plain fetch.
// No SDKs, so the repo has fewer packages for Aikido to scan.
// This helper adds a timeout and turns errors into short, safe messages.

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)} s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Read an error body without leaking secrets. Keeps the first 300 characters.
export async function errorText(res: Response): Promise<string> {
  let body = "";
  try {
    body = (await res.text()).replace(/\s+/g, " ").trim().slice(0, 300);
  } catch {
    body = "";
  }
  return `HTTP ${res.status}${body ? `: ${body}` : ""}`;
}

export function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
