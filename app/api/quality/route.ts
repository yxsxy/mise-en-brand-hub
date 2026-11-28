// Feature: quality data (GET /api/quality). Every check run, the average score, and the
// post titles. All of it comes from ClickHouse.
import { currentBrand } from "@/lib/current-brand";
import { checkRuns, recentPosts } from "@/lib/db/posts";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const brand = await currentBrand();
    if (!brand) return json({ ok: true, runs: [], posts: [] });
    const [runs, posts] = await Promise.all([checkRuns(brand.brand_id), recentPosts(brand.brand_id, 50)]);
    return json({ ok: true, brand: brand.name, runs, posts });
  } catch (err) {
    return fail(err);
  }
}
