// Feature: health check (GET /api/health).
// Checks the 4 connections the Hub needs and shows OK or the error for each:
//   1. Gemini key   - lists the models the key can use (free, no generation).
//   2. Tavily key   - reads the usage endpoint; if that is not available, runs one
//                     small search (costs 1 credit).
//   3. ClickHouse   - SELECT 1. The first call can take 10 to 30 s while the service
//                     wakes up. That is normal and is shown as a note, not an error.
//   4. Figma file   - reads the file name and page names (depth 1).
// Secrets are never part of the response.

import { NextResponse } from "next/server";
import { readEnv } from "@/lib/env";
import { errorText, fetchWithTimeout, messageOf } from "@/lib/http";
import { chQuery, CLICKHOUSE_TIMEOUT_MS } from "@/lib/clickhouse";
import { GEMINI_BASE_URL, MODELS } from "@/lib/config/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Check = { name: string; ok: boolean; ms: number; detail?: unknown; error?: string };

async function timed(name: string, fn: () => Promise<unknown>): Promise<Check> {
  const start = Date.now();
  try {
    const detail = await fn();
    return { name, ok: true, ms: Date.now() - start, detail };
  } catch (err) {
    return { name, ok: false, ms: Date.now() - start, error: messageOf(err) };
  }
}

function need(name: Parameters<typeof readEnv>[0]): string {
  const v = readEnv(name);
  if (!v) throw new Error(`${name} is not set in this environment.`);
  return v;
}

async function checkGemini() {
  const key = need("GEMINI_API_KEY");
  const res = await fetchWithTimeout(`${GEMINI_BASE_URL}/models?pageSize=200`, {
    headers: { "x-goog-api-key": key },
  });
  if (!res.ok) throw new Error(await errorText(res));
  const json = (await res.json()) as { models?: { name: string }[] };
  const names = (json.models ?? []).map((m) => m.name.replace(/^models\//, ""));
  const configured = Object.fromEntries(
    Object.entries(MODELS).map(([role, model]) => [role, { model, available: names.includes(model) }]),
  );
  return {
    configured,
    available: names.filter((n) => n.startsWith("gemini") || n.includes("image") || n.startsWith("veo")),
  };
}

async function checkTavily() {
  const key = need("TAVILY_API_KEY");
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const usage = await fetchWithTimeout("https://api.tavily.com/usage", { headers });
  if (usage.ok) return { method: "usage", usage: await usage.json() };
  if (usage.status === 401 || usage.status === 403) throw new Error(await errorText(usage));
  // Usage endpoint not available: run the smallest possible search (1 credit).
  const res = await fetchWithTimeout("https://api.tavily.com/search", {
    method: "POST",
    headers,
    body: JSON.stringify({ query: "qontext.ai", max_results: 1, search_depth: "basic" }),
  });
  if (!res.ok) throw new Error(await errorText(res));
  const json = (await res.json()) as { results?: unknown[] };
  return { method: "search (1 credit)", results: json.results?.length ?? 0 };
}

async function checkClickHouse() {
  need("CLICKHOUSE_URL");
  need("CLICKHOUSE_PASSWORD");
  const start = Date.now();
  const rows = await chQuery<{ ok: number; version: string }>(
    "SELECT 1 AS ok, version() AS version",
    {},
    CLICKHOUSE_TIMEOUT_MS,
  );
  const ms = Date.now() - start;
  return {
    result: rows[0]?.ok,
    version: rows[0]?.version,
    note: ms > 5000 ? "Slow first call: the service was waking up. This is normal." : undefined,
  };
}

async function checkFigma() {
  const token = need("FIGMA_TOKEN");
  const fileKey = need("FIGMA_FILE_KEY");
  const res = await fetchWithTimeout(`https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}?depth=1`, {
    headers: { "X-Figma-Token": token },
  });
  if (!res.ok) throw new Error(await errorText(res));
  const json = (await res.json()) as {
    name: string;
    lastModified: string;
    document?: { children?: { name: string }[] };
  };
  return {
    file: json.name,
    lastModified: json.lastModified,
    pages: (json.document?.children ?? []).map((p) => p.name),
  };
}

export async function GET() {
  const checks = await Promise.all([
    timed("gemini", checkGemini),
    timed("tavily", checkTavily),
    timed("clickhouse", checkClickHouse),
    timed("figma", checkFigma),
  ]);
  const body = {
    ok: checks.every((c) => c.ok),
    region: process.env.VERCEL_REGION ?? "local",
    checkedAt: new Date().toISOString(),
    checks: Object.fromEntries(checks.map(({ name, ...rest }) => [name, rest])),
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    status: body.ok ? 200 : 503,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
