// Feature: database setup (GET or POST /api/setup).
// Creates the ClickHouse database and tables if they do not exist yet.
// Safe to run more than once: every statement uses IF NOT EXISTS and nothing is
// dropped or changed. See lib/db/schema.ts for the tables and the
// "new row per change, read the latest row" rule.

import { NextResponse } from "next/server";
import { chExec, clickhouseDatabase } from "@/lib/clickhouse";
import { messageOf } from "@/lib/http";
import { schemaStatements } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run() {
  const db = clickhouseDatabase();
  const results: { name: string; ok: boolean; error?: string }[] = [];
  for (const stmt of schemaStatements(db)) {
    try {
      await chExec(stmt.sql);
      results.push({ name: stmt.name, ok: true });
    } catch (err) {
      results.push({ name: stmt.name, ok: false, error: messageOf(err) });
      break; // Later tables depend on the database, so stop at the first error.
    }
  }
  const ok = results.length === schemaStatements(db).length && results.every((r) => r.ok);
  return new NextResponse(JSON.stringify({ ok, database: db, results }, null, 2), {
    status: ok ? 200 : 500,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export const GET = run;
export const POST = run;
