// Feature: read a brand (GET /api/brand?id=). Returns the latest brand row, the latest
// row of every item, and the history. Without an id, it returns the latest brand.
import { history, latestBrand, latestItems } from "@/lib/db/brand";
import { currentBrand } from "@/lib/current-brand";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id") ?? undefined;
    const brand = id ? await latestBrand(id) : await currentBrand();
    if (!brand) return json({ ok: true, brand: null, items: [], history: [] });
    const [items, hist] = await Promise.all([latestItems(brand.brand_id), history(brand.brand_id)]);
    return json({ ok: true, brand, items, history: hist });
  } catch (err) {
    return fail(err);
  }
}
