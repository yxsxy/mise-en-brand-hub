// Feature: Figma image proxy (GET /api/figma/image?id=<node id>&format=svg|png).
// Exports one node from the brand's Figma file and serves it from our own domain, so the
// browser can put it into the PNG export (no cross-origin problem). Vercel caches it for a day.
import { requireEnv } from "@/lib/env";
import { errorText, fetchWithTimeout } from "@/lib/http";
import { fail } from "@/lib/api/respond";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id") ?? "";
    const format = url.searchParams.get("format") === "svg" ? "svg" : "png";
    if (!/^[0-9]+:[0-9]+$/.test(id)) return new Response("Bad node id", { status: 400 });
    const key = requireEnv("FIGMA_FILE_KEY");
    const res = await fetchWithTimeout(
      `https://api.figma.com/v1/images/${encodeURIComponent(key)}?ids=${encodeURIComponent(id)}&format=${format}&scale=${format === "png" ? 2 : 1}`,
      { headers: { "X-Figma-Token": requireEnv("FIGMA_TOKEN") } },
      45_000,
    );
    if (!res.ok) throw new Error(`Figma: ${await errorText(res)}`);
    const { images } = (await res.json()) as { images: Record<string, string | null> };
    const src = images[id];
    if (!src) throw new Error("Figma returned no image for this node.");
    const file = await fetchWithTimeout(src, {}, 45_000);
    if (!file.ok) throw new Error(`Image download: HTTP ${file.status}`);
    return new Response(await file.arrayBuffer(), {
      headers: {
        "Content-Type": format === "svg" ? "image/svg+xml" : "image/png",
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    return fail(err);
  }
}
