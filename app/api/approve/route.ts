// Feature: approve a brand (POST /api/approve { brandId }). Adds a brand row with status "approved".
import { approveBrand } from "@/lib/db/brand";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { brandId } = (await req.json()) as { brandId?: string };
    if (!brandId) return json({ ok: false, error: "brandId is missing." }, 400);
    await approveBrand(brandId);
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
