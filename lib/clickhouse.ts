// Feature: ClickHouse client.
// Talks to ClickHouse Cloud over its HTTPS interface with plain fetch.
// The service idles after 15 minutes, so the first call can take 10 to 30 seconds
// while it wakes up. That is why the default timeout is 30 seconds. A slow first
// call is not an error.
//
// Data rule: ClickHouse is built for adding rows, not for editing them. Every
// change is saved as a new row with a timestamp, and the app reads the latest row
// per id (see lib/db/schema.ts).

import { requireEnv, readEnv } from "./env";
import { errorText, fetchWithTimeout, HttpError } from "./http";

export const CLICKHOUSE_TIMEOUT_MS = 30_000;

export function clickhouseDatabase(): string {
  return readEnv("CLICKHOUSE_DATABASE") ?? "mise";
}

function authHeader(): string {
  const user = readEnv("CLICKHOUSE_USER") ?? "default";
  const password = requireEnv("CLICKHOUSE_PASSWORD");
  return "Basic " + Buffer.from(`${user}:${password}`).toString("base64");
}

function baseUrl(): string {
  return requireEnv("CLICKHOUSE_URL").replace(/\/+$/, "");
}

// Run one statement that returns no rows (CREATE, INSERT, ...).
export async function chExec(sql: string, timeoutMs = CLICKHOUSE_TIMEOUT_MS): Promise<void> {
  const res = await fetchWithTimeout(
    `${baseUrl()}/`,
    {
      method: "POST",
      headers: { Authorization: authHeader(), "Content-Type": "text/plain; charset=utf-8" },
      body: sql,
    },
    timeoutMs,
  );
  if (!res.ok) throw new HttpError(res.status, await errorText(res));
  await res.text();
}

// Run one SELECT and return the rows as objects.
// Use {name:Type} placeholders in the SQL and pass the values in params. ClickHouse
// fills them in on the server, so values are never joined into the SQL text.
export async function chQuery<T = Record<string, unknown>>(
  sql: string,
  params: Record<string, string | number> = {},
  timeoutMs = CLICKHOUSE_TIMEOUT_MS,
): Promise<T[]> {
  const qs = new URLSearchParams({ default_format: "JSON" });
  for (const [k, v] of Object.entries(params)) qs.set(`param_${k}`, String(v));
  const res = await fetchWithTimeout(
    `${baseUrl()}/?${qs.toString()}`,
    {
      method: "POST",
      headers: { Authorization: authHeader(), "Content-Type": "text/plain; charset=utf-8" },
      body: sql,
    },
    timeoutMs,
  );
  if (!res.ok) throw new HttpError(res.status, await errorText(res));
  const json = (await res.json()) as { data: T[] };
  return json.data;
}

// Insert rows as JSONEachRow. Values are sent as data, never joined into SQL.
export async function chInsert(
  table: string,
  rows: Record<string, unknown>[],
  timeoutMs = CLICKHOUSE_TIMEOUT_MS,
): Promise<void> {
  if (rows.length === 0) return;
  const query = encodeURIComponent(`INSERT INTO ${clickhouseDatabase()}.${table} FORMAT JSONEachRow`);
  const res = await fetchWithTimeout(
    `${baseUrl()}/?query=${query}`,
    {
      method: "POST",
      headers: { Authorization: authHeader(), "Content-Type": "application/x-ndjson" },
      body: rows.map((r) => JSON.stringify(r)).join("\n"),
    },
    timeoutMs,
  );
  if (!res.ok) throw new HttpError(res.status, await errorText(res));
  await res.text();
}
