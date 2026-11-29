// Feature: sidebar data (GET /api/sidebar). The next setup step, the open decisions,
// and the recent posts (posts come in step 3).
import { latestItems } from "@/lib/db/brand";
import { currentBrand } from "@/lib/current-brand";
import { recentPosts } from "@/lib/db/posts";
import { listGaps } from "@/lib/db/gaps";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const brand = await currentBrand();
    if (!brand) {
      return json({ ok: true, needs: [{ title: "Connect a source", sub: "Setup 0 of 5", href: "/", kind: "next" }], recents: [], openCount: 0 });
    }
    const [items, posts, gaps] = await Promise.all([latestItems(brand.brand_id), recentPosts(brand.brand_id, 8), listGaps(brand.brand_id).catch(() => [])]);
    const open = items.filter((i) => i.review_state !== "confirmed");
    const steps = [true, open.length === 0, brand.status === "approved", posts.length > 0, posts.some((p) => p.status === "exported")];
    const labels = ["Connect a source", "Review items", "Approve brand", "Make a first post", "Export the post"];
    const hrefs = ["/", "/review", "/review", "/studio", "/studio"];
    const k = steps.indexOf(false);
    const needs = [] as { title: string; sub: string; href: string; kind: "next" | "warn" }[];
    if (k >= 0) needs.push({ title: labels[k], sub: `Setup ${steps.filter(Boolean).length} of 5`, href: hrefs[k], kind: "next" });
    for (const i of items.filter((x) => x.meta.need && x.review_state !== "confirmed").slice(0, 4)) {
      needs.push({ title: String(i.meta.need), sub: `${i.category} · ${i.name}`, href: `/review?item=${encodeURIComponent(i.item_id)}`, kind: "warn" });
    }
    for (const p of posts.filter((x) => x.score < 100).slice(0, 2)) {
      needs.push({ title: `Fix "${p.title}"`, sub: `${p.score} · checks failed`, href: `/studio?post=${p.request_id}`, kind: "warn" });
    }
    const openGaps = gaps.filter((g) => g.status === "open");
    if (openGaps.length) needs.push({ title: `${openGaps.length} format${openGaps.length > 1 ? "s" : ""} with no template`, sub: `Gap inbox · ${openGaps[0].format}`, href: "/quality?tab=gaps", kind: "warn" });
    const recents = posts.map((p) => ({ title: p.title, href: `/studio?post=${p.request_id}`, score: p.score }));
    return json({ ok: true, needs, recents, openCount: open.length, brand: { id: brand.brand_id, name: brand.name, status: brand.status } });
  } catch (err) {
    return fail(err);
  }
}
