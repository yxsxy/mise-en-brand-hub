// Feature: review actions (POST /api/items).
// Body: { brandId, itemId, action: "confirm" | "wrong" | "edit" | "undo", value? }
//   or: { brandId, action: "confirm_all_explicit" }
// Every action is saved as a new row. Nothing is overwritten.
import { applyAction, confirmAllExplicit, type Action } from "@/lib/db/brand";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ACTIONS = new Set(["confirm", "wrong", "edit", "undo", "upload"]);

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { brandId?: string; itemId?: string; action?: string; value?: string };
    if (!body.brandId) return json({ ok: false, error: "brandId is missing." }, 400);
    if (body.action === "confirm_all_explicit") {
      return json({ ok: true, confirmed: await confirmAllExplicit(body.brandId) });
    }
    if (!body.itemId || !body.action || !ACTIONS.has(body.action)) {
      return json({ ok: false, error: "itemId and a valid action are needed." }, 400);
    }
    const item = await applyAction(body.brandId, body.itemId, body.action as Action, body.value);
    return json({ ok: true, item });
  } catch (err) {
    return fail(err);
  }
}
