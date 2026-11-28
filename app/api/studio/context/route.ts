// Feature: Studio context (GET /api/studio/context). What the Studio may offer for the
// current brand: formats with 10/10 examples, backgrounds, limits and asset node ids.
import { studioContext } from "@/lib/studio/context";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return json({ ok: true, context: await studioContext() });
  } catch (err) {
    return fail(err);
  }
}
