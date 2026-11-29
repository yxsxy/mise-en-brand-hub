// Feature: wake the database (POST /api/wake). ClickHouse Cloud sleeps after 15 minutes and
// needs 10 to 30 s to wake. One tap before a demo, so nothing waits on camera.
import { chQuery } from "@/lib/clickhouse";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  const t0 = Date.now();
  try {
    await chQuery("SELECT 1");
    return json({ ok: true, ms: Date.now() - t0 });
  } catch (err) {
    return fail(err);
  }
}
