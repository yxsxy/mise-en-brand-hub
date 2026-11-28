// Feature: mark a post as exported (POST /api/studio/export { requestId }).
// The PNG is made in the browser. This route only records the export as a new row.
import { chQuery, chInsert, clickhouseDatabase } from "@/lib/clickhouse";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { requestId } = (await req.json()) as { requestId?: string };
    if (!requestId) return json({ ok: false, error: "requestId is missing." }, 400);
    const rows = await chQuery<Record<string, unknown>>(
      `SELECT * FROM ${clickhouseDatabase()}.requests WHERE request_id = {r:String} ORDER BY changed_at DESC LIMIT 1`,
      { r: requestId },
    );
    if (!rows[0]) return json({ ok: false, error: "Request not found." }, 404);
    await chInsert("requests", [{ ...rows[0], status: "exported", changed_at: undefined }]);
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
