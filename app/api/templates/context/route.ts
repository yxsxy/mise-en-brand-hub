// Feature: template context (GET /api/templates/context).
import { templateContext } from "@/lib/templates/context";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return json({ ok: true, context: await templateContext() });
  } catch (err) {
    return fail(err);
  }
}
