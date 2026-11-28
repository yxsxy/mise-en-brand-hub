// Feature: sidebar data (GET /api/sidebar). The next setup step, the open decisions,
// and the recent posts (posts come in step 3).
import { latestBrand, latestItems } from "@/lib/db/brand";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const brand = await latestBrand();
    if (!brand) {
      return json({ ok: true, needs: [{ title: "Connect a source", sub: "Setup 0 of 5", href: "/", kind: "next" }], recents: [], openCount: 0 });
    }
    const items = await latestItems(brand.brand_id);
    const open = items.filter((i) => i.review_state !== "confirmed");
    const steps = [true, open.length === 0, brand.status === "approved", false, false];
    const labels = ["Connect a source", "Review items", "Approve brand", "Make a first post", "Export the post"];
    const hrefs = ["/", "/review", "/review", "/studio", "/studio"];
    const k = steps.indexOf(false);
    const needs = [] as { title: string; sub: string; href: string; kind: "next" | "warn" }[];
    if (k >= 0) needs.push({ title: labels[k], sub: `Setup ${steps.filter(Boolean).length} of 5`, href: hrefs[k], kind: "next" });
    for (const i of items.filter((x) => x.meta.need && x.review_state !== "confirmed").slice(0, 4)) {
      needs.push({ title: String(i.meta.need), sub: `${i.category} · ${i.name}`, href: `/review?item=${encodeURIComponent(i.item_id)}`, kind: "warn" });
    }
    return json({ ok: true, needs, recents: [], openCount: open.length, brand: { id: brand.brand_id, name: brand.name, status: brand.status } });
  } catch (err) {
    return fail(err);
  }
}
