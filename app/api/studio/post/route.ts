// Feature: open a past post (GET /api/studio/post?id=<request id>). The latest request row
// and the checks of its latest output.
import { chQuery, clickhouseDatabase } from "@/lib/clickhouse";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const db = clickhouseDatabase();
    const [reqRow] = await chQuery<Record<string, string>>(
      `SELECT * FROM ${db}.requests WHERE request_id = {r:String} ORDER BY changed_at DESC LIMIT 1`,
      { r: id },
    );
    if (!reqRow) return json({ ok: false, error: "Post not found." }, 404);
    const checks = await chQuery<{ check_name: string; passed: number; detail: string; score: number }>(
      `SELECT check_name, passed, detail, score FROM ${db}.check_runs
       WHERE output_id = (SELECT argMax(output_id, created_at) FROM ${db}.check_runs WHERE request_id = {r:String})`,
      { r: id },
    );
    return json({
      ok: true,
      post: {
        requestId: reqRow.request_id,
        title: reqRow.title,
        layout: reqRow.layout,
        pillar: reqRow.pillar,
        status: reqRow.status,
        slots: JSON.parse(reqRow.slots || "{}"),
        background: JSON.parse(reqRow.variant || "{}").background ?? "Base",
      },
      checks: checks.map((c) => ({ id: c.check_name, name: c.check_name, pass: Number(c.passed) === 1, detail: c.detail })),
    });
  } catch (err) {
    return fail(err);
  }
}
