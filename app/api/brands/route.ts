// Feature: brands (GET /api/brands lists every brand; POST /api/brands { brandId } makes
// it the current brand).
import { allBrands, latestBrand } from "@/lib/db/brand";
import { currentBrand, setCurrentBrand } from "@/lib/current-brand";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [brands, current] = await Promise.all([allBrands(), currentBrand()]);
    return json({ ok: true, current: current?.brand_id ?? null, brands: brands.map((b) => ({ id: b.brand_id, name: b.name, mode: b.mode, status: b.status })) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const { brandId } = (await req.json()) as { brandId?: string };
    if (!brandId || !(await latestBrand(brandId))) return json({ ok: false, error: "Brand not found." }, 404);
    await setCurrentBrand(brandId);
    return json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
