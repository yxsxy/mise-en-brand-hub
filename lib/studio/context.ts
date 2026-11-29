// Feature: Studio context (server).
// Builds what the Studio may offer from the brand items in ClickHouse:
//   - formats: only pillars with a 10/10 example are available. Others are greyed out.
//   - backgrounds: the variants of post/frame in Figma.
//   - limits: numbers from the component descriptions.
//   - assets: Figma node ids of the logo and the object, served by /api/figma/image.

import { latestBrand, latestItems, type Item } from "../db/brand";
import { currentBrand } from "../current-brand";
import { DEFAULT_LIMITS, type Background, type Format, type Limits, type StudioContext } from "./spec";

function limitsFrom(items: Item[]): Limits {
  const lim = (name: string) => (items.find((i) => i.name === name)?.meta.limits ?? {}) as Record<string, number>;
  const check = lim("post/check-item");
  const sticker = lim("post/sticker");
  const body = lim("post/body");
  return {
    ...DEFAULT_LIMITS,
    checkItemChars: check.maxChars ?? DEFAULT_LIMITS.checkItemChars,
    checkRowsMin: check.minRows ?? DEFAULT_LIMITS.checkRowsMin,
    checkRowsMax: check.maxRows ?? DEFAULT_LIMITS.checkRowsMax,
    stickerWords: sticker.maxWords ?? DEFAULT_LIMITS.stickerWords,
    bodyChars: body.maxChars ?? DEFAULT_LIMITS.bodyChars,
  };
}

// brandId: read that brand (agents, MCP). Without it: the current brand of this browser.
export async function studioContext(brandId?: string): Promise<StudioContext | null> {
  const brand = brandId ? await latestBrand(brandId) : await currentBrand();
  if (!brand) return null;
  const items = await latestItems(brand.brand_id);

  const formats: Format[] = [];
  for (const ex of items.filter((i) => i.category === "examples" && String(i.name).startsWith("10/10"))) {
    const pillar = String(ex.meta.pillar ?? ex.name.replace(/^10\/10:\s*/, ""));
    const layout = String(ex.meta.layout ?? "");
    const supported = layout === "layout/checklist" || layout === "layout/object";
    formats.push({
      pillar,
      layout,
      available: Boolean(ex.meta.approved) && supported,
      reason: ex.meta.approved ? (supported ? "" : "This layout is not in the Studio yet.") : "No 10/10 example yet. Add one in Figma.",
      example: ex.example,
    });
  }
  const usedLayouts = new Set(formats.map((f) => f.layout));
  for (const c of items.filter((i) => i.category === "components" && i.meta.layout && !usedLayouts.has(i.name))) {
    formats.push({ pillar: c.name.replace("layout/", "").replace(/^\w/, (m) => m.toUpperCase()), layout: c.name, available: false, reason: "Component exists, but no 10/10 example yet.", example: "" });
  }
  formats.sort((a, b) => Number(b.available) - Number(a.available));

  const frame = items.find((i) => i.name === "post/frame");
  const variants = (frame?.meta.variants ?? {}) as Record<string, string[]>;
  const backgrounds = ((variants.Background ?? ["Base", "Raised", "Ink"]).filter((b) => ["Base", "Raised", "Ink"].includes(b)) as Background[]) || ["Base"];

  const node = (name: string) => items.find((i) => i.name === name)?.meta.nodeId as string | undefined;
  return {
    mode: brand.mode,
    brandId: brand.brand_id,
    brandName: brand.name,
    approved: brand.status === "approved",
    formats,
    backgrounds: backgrounds.length ? backgrounds : ["Base", "Raised", "Ink"],
    limits: limitsFrom(items),
    assets: {
      logo: node("logo / full-color"),
      logoReversed: node("logo / full-reversed-white"),
      object: node("post/object"),
    },
  };
}

// Voice, claims and examples, written out for the model prompt.
export async function brandBrief(brandId: string, layout: string) {
  const items = await latestItems(brandId);
  const line = (i: Item) => `- ${i.name}: ${i.value}${i.reason ? ` (why: ${i.reason})` : ""}`;
  const voice = items.filter((i) => i.category === "voice" && i.review_state === "confirmed").map(line).join("\n");
  const claims = items.filter((i) => i.category === "claims").map((i) => `${i.meta.kind === "not_allowed" ? "NOT ALLOWED" : "ALLOWED"} ${line(i)}`).join("\n");
  const example = items.find((i) => i.category === "examples" && i.meta.layout === layout)?.example ?? "";
  const story = items.filter((i) => i.category === "story").map(line).join("\n");
  const component = items.find((i) => i.name === layout)?.value ?? "";
  return { voice, claims, example, story, component };
}
