// Feature: Gap inbox (GET /api/gaps, POST /api/gaps).
// GET: the gaps of the current brand, newest first.
// POST { request }: a format with no template. Gemini writes a text draft in the brand
//   voice, and the request goes into the inbox. Called from the Studio.
// POST { gapId, status }: a designer marks a gap done (or open again).
import { currentBrand } from "@/lib/current-brand";
import { listGaps, setGapStatus } from "@/lib/db/gaps";
import { draftGap, loadPack } from "@/lib/doors/pack";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const brand = await currentBrand();
    if (!brand) return json({ ok: true, gaps: [] });
    return json({ ok: true, brand: brand.name, gaps: await listGaps(brand.brand_id) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { request?: string; gapId?: string; status?: "open" | "done" };
    const brand = await currentBrand();
    if (!brand) return json({ ok: false, error: "No brand yet." }, 400);
    if (body.gapId) {
      await setGapStatus(brand.brand_id, body.gapId, body.status === "open" ? "open" : "done");
      return json({ ok: true });
    }
    const request = (body.request ?? "").trim();
    if (!request) return json({ ok: false, error: "Say what you want to make." }, 400);
    const pack = await loadPack(brand.brand_id);
    if (!pack) return json({ ok: false, error: "Brand not found." }, 404);
    const gap = await draftGap(pack, request, "studio");
    return json({ ok: true, gap });
  } catch (err) {
    return fail(err);
  }
}
