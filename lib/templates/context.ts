// Feature: template context (server). Colors, short lines and the logo of the current
// website brand, taken from its confirmed items in ClickHouse.
import { latestItems } from "../db/brand";
import { currentBrand } from "../current-brand";
import { contrast } from "../studio/checks";
import type { TemplateContext } from "./spec";

export async function templateContext(): Promise<(TemplateContext & { mode: string }) | null> {
  const brand = await currentBrand();
  if (!brand) return null;
  const items = await latestItems(brand.brand_id);
  const colors = items.filter((i) => i.category === "colors" && typeof i.meta.hex === "string" && i.review_state !== "wrong").map((i) => ({ name: i.name, hex: String(i.meta.hex) }));
  const taglines = items
    .filter((i) => i.category === "story" && (i.meta.tagline || /tagline|short line|headline/i.test(i.name)))
    .map((i) => i.value)
    .sort((a, b) => a.length - b.length);
  const logoItem = items.find((i) => i.category === "logo");
  const logo = (logoItem?.meta.dataUrl as string) || (logoItem?.meta.url as string) || undefined;
  const ink = [...colors].sort((a, b) => contrast(b.hex, "#FFFFFF") - contrast(a.hex, "#FFFFFF"))[0]?.hex ?? "#111111";
  const byContrast = [...colors].sort((a, b) => contrast(a.hex, "#FFFFFF") - contrast(b.hex, "#FFFFFF"));
  const paper = colors.find((c) => /section|surface|subtle/i.test(c.name))?.hex ?? byContrast[0]?.hex ?? "#F6F6F4";
  // Accent: a color named "accent" first, else the most saturated color. Greys never count.
  const sat = (hex: string) => {
    const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255];
    return (Math.max(...ch) - Math.min(...ch)) / 255;
  };
  const vivid = colors.filter((c) => sat(c.hex) > 0.25);
  const accent =
    vivid.find((c) => /accent/i.test(c.name))?.hex ?? [...vivid].sort((a, b) => sat(b.hex) - sat(a.hex))[0]?.hex ?? "#0099FF";
  return { paper, accent, mode: brand.mode, brandId: brand.brand_id, brandName: brand.name, approved: brand.status === "approved", colors, taglines, logo, logoItemId: logoItem?.item_id, ink };
}
