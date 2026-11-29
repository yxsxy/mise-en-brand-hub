// Feature: read a brand from a website (website mode).
// For a company with no brand system yet:
//   1. Tavily extracts the page text (and image links).
//   2. The server reads the HTML and up to 4 CSS files. It counts hex colors and font
//      families, and finds logo candidates. A color used often is probably a decision;
//      a color used once is probably a one-time choice, so it gets a question.
//   3. Gemini drafts the brand items from the text, colors and fonts: headline, short
//      lines, facts, voice rules and color roles.
// Every item is "inferred". A person confirms it in Review.

import { requireEnv } from "../env";
import { errorText, fetchWithTimeout } from "../http";
import { generateJson } from "../gemini";
import type { ReadItem, ReadResult } from "../figma/read";

type Css = { colors: { hex: string; count: number }[]; fonts: { family: string; count: number }[] };

const UA = "Mozilla/5.0 (compatible; MiseEnBrandHub/1.0; +https://github.com/yxsxy/mise-en-brand-hub)";

async function tavilyExtract(url: string) {
  const res = await fetchWithTimeout(
    "https://api.tavily.com/extract",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${requireEnv("TAVILY_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ urls: [url], extract_depth: "basic", include_images: true, format: "markdown" }),
    },
    40_000,
  );
  if (!res.ok) throw new Error(`Tavily: ${await errorText(res)}`);
  const json = (await res.json()) as { results?: { raw_content?: string; images?: string[] }[] };
  const r = json.results?.[0];
  return { text: (r?.raw_content ?? "").slice(0, 12_000), images: r?.images ?? [] };
}

const abs = (href: string, base: string) => {
  try {
    return new URL(href, base).toString();
  } catch {
    return "";
  }
};

function normHex(h: string) {
  let x = h.toLowerCase().replace("#", "");
  if (x.length === 3) x = x.split("").map((c) => c + c).join("");
  return x.length === 6 ? `#${x.toUpperCase()}` : "";
}

function scanCss(css: string, into: Css) {
  const colors = new Map(into.colors.map((c) => [c.hex, c.count]));
  for (const m of css.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    const hex = normHex(m[0]);
    if (hex) colors.set(hex, (colors.get(hex) ?? 0) + 1);
  }
  for (const m of css.matchAll(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/gi)) {
    const hex = "#" + [m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, "0")).join("").toUpperCase();
    colors.set(hex, (colors.get(hex) ?? 0) + 1);
  }
  const fonts = new Map(into.fonts.map((f) => [f.family, f.count]));
  for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    const fam = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (fam && !/^var\(|inherit|initial|system-ui|sans-serif|serif|monospace/i.test(fam)) fonts.set(fam, (fonts.get(fam) ?? 0) + 1);
  }
  into.colors = [...colors].map(([hex, count]) => ({ hex, count }));
  into.fonts = [...fonts].map(([family, count]) => ({ family, count }));
}

async function readHtml(url: string) {
  const res = await fetchWithTimeout(url, { headers: { "User-Agent": UA, Accept: "text/html" } }, 20_000);
  if (!res.ok) throw new Error(`Website: HTTP ${res.status}`);
  const html = (await res.text()).slice(0, 2_000_000);
  const css: Css = { colors: [], fonts: [] };
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) scanCss(m[1], css);
  for (const m of html.matchAll(/style="([^"]*)"/gi)) scanCss(m[1], css);
  const sheets = [...html.matchAll(/<link[^>]+rel=["']?stylesheet["']?[^>]*>/gi)]
    .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1] ?? "")
    .filter(Boolean)
    .slice(0, 4)
    .map((h) => abs(h, url));
  await Promise.all(
    sheets.map(async (s) => {
      try {
        const r = await fetchWithTimeout(s, { headers: { "User-Agent": UA } }, 15_000);
        if (r.ok) scanCss((await r.text()).slice(0, 3_000_000), css);
      } catch {
        // One missing stylesheet is fine.
      }
    }),
  );
  const meta = (name: string) =>
    html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']+)["']`, "i"))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${name}["']`, "i"))?.[1] ??
    "";
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? "";
  const logos = [...html.matchAll(/<img[^>]+>/gi)]
    .map((m) => m[0])
    .filter((t) => /logo/i.test(t))
    .map((t) => abs(t.match(/src=["']([^"']+)["']/i)?.[1] ?? "", url))
    .filter(Boolean)
    .slice(0, 3);
  const icon = abs(html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i)?.[1] ?? "", url);
  css.colors.sort((a, b) => b.count - a.count);
  css.fonts.sort((a, b) => b.count - a.count);
  return { title, description: meta("description") || meta("og:description"), siteName: meta("og:site_name"), themeColor: meta("theme-color"), ogImage: abs(meta("og:image"), url), logos, icon, css };
}

type Draft = {
  brandName: string;
  headline: string;
  shortLines: string[];
  facts: string[];
  voice: { name: string; rule: string; reason: string; example: string }[];
  colors: { hex: string; name: string; role: string; decision: boolean }[];
  fonts: { family: string; role: string }[];
};

export async function readWebsiteBrand(url: string): Promise<ReadResult> {
  const [tav, site] = await Promise.all([
    tavilyExtract(url).catch((e: Error) => ({ text: "", images: [] as string[], error: e.message })),
    readHtml(url).catch(() => null),
  ]);
  if (!tav.text && !site) throw new Error("Could not read the website with Tavily or directly.");

  const colorList = (site?.css.colors ?? []).slice(0, 14).map((c) => `${c.hex} (${c.count}x)`).join(", ");
  const fontList = (site?.css.fonts ?? []).slice(0, 6).map((f) => `${f.family} (${f.count}x)`).join(", ");
  const S = { type: "STRING" };
  const schema = {
    type: "OBJECT",
    properties: {
      brandName: S,
      headline: S,
      shortLines: { type: "ARRAY", items: S },
      facts: { type: "ARRAY", items: S },
      voice: { type: "ARRAY", items: { type: "OBJECT", properties: { name: S, rule: S, reason: S, example: S }, required: ["name", "rule", "reason", "example"] } },
      colors: { type: "ARRAY", items: { type: "OBJECT", properties: { hex: S, name: S, role: S, decision: { type: "BOOLEAN" } }, required: ["hex", "name", "role", "decision"] } },
      fonts: { type: "ARRAY", items: { type: "OBJECT", properties: { family: S, role: S }, required: ["family", "role"] } },
    },
    required: ["brandName", "headline", "shortLines", "facts", "voice", "colors", "fonts"],
  };
  const d = await generateJson<Draft>({
    feature: "website_extract",
    strict: true,
    schema,
    system:
      "You read a company website and draft its brand system. Use only what the page shows. Never invent facts. Plain, simple English. No em dashes. Answer with JSON only.",
    prompt: `Website: ${url}
Title: ${site?.title ?? ""}
Description: ${site?.description ?? ""}
Theme color: ${site?.themeColor ?? ""}
Colors in the CSS with how often they are used: ${colorList || "unknown"}
Fonts in the CSS with how often they are used: ${fontList || "unknown"}

Page text:
${tav.text.slice(0, 10_000)}

Fill the JSON fields like this:
- brandName: the company name as the page writes it.
- headline: the main headline, word for word.
- shortLines: up to 4 short taglines from the page, word for word, shortest first.
- facts: up to 5 plain facts the company states about itself, for example where it is based or hosted.
- voice: 3 or 4 rules. name = short rule name, rule = how they write, reason = why you think so from the page, example = a phrase from the page.
- colors: up to 6, hex only from the CSS list. name = Primary, Accent, Text or Background. role = where it is used. decision = true if used often, false if used once or twice.
- fonts: family only from the CSS list. role = headings or body.`,
  });
  const brandName = (d.brandName || site?.siteName || new URL(url).hostname.replace(/^www\./, "").split(".")[0]).trim();

  const items: ReadItem[] = [];
  const add = (cat: ReadItem["category"], name: string, value: string, extra: Partial<ReadItem> & { origin: string; meta?: Record<string, unknown> }) =>
    items.push({
      item_id: `${cat}/${name}`.toLowerCase().replace(/[^a-z0-9/]+/g, "-").replace(/-$/, ""),
      category: cat,
      name,
      value,
      rule: extra.rule ?? "",
      reason: extra.reason ?? "",
      exception: "",
      example: extra.example ?? "",
      gap: extra.gap ?? false,
      need: extra.need ?? "",
      meta: { origin: extra.origin, page: "Website", section: url, ...(extra.meta ?? {}) },
    });

  if (d.headline) add("story", "Headline", d.headline, { origin: "tavily", reason: "The main headline on the home page." });
  (d.shortLines ?? []).slice(0, 4).forEach((l, i) => add("story", i === 0 ? "Tagline" : `Short line ${i + 1}`, l, { origin: "tavily", meta: { tagline: true } }));
  (d.facts ?? []).slice(0, 5).forEach((f, i) => add("story", `Fact ${i + 1}`, f, { origin: "tavily" }));
  (d.voice ?? []).slice(0, 4).forEach((v) => add("voice", v.name, v.rule, { origin: "gemini", rule: v.rule, reason: v.reason, example: v.example }));
  (d.colors ?? []).slice(0, 6).forEach((c) => {
    const hex = normHex(c.hex);
    if (!hex) return;
    const used = site?.css.colors.find((x) => x.hex === hex)?.count ?? 0;
    add("colors", c.name || hex, hex, {
      origin: "css",
      reason: `${c.role}. Used ${used} times in the CSS.`,
      need: c.decision ? "" : `${hex} is used only ${used} time${used === 1 ? "" : "s"}. Is it your ${c.name.toLowerCase()} color, or a one-time choice?`,
      meta: { hex, used },
    });
  });
  (d.fonts ?? []).slice(0, 3).forEach((f) => add("typography", f.role ? `${f.role[0].toUpperCase()}${f.role.slice(1)}` : f.family, f.family, { origin: "css" }));
  const fonts = new Set((d.fonts ?? []).map((f) => f.family));
  // Fonts in the CSS that the draft did not pick: ask on the Headings row, not the last row.
  const extra = (site?.css.fonts ?? []).slice(0, 3).map((f) => f.family).filter((f) => !fonts.has(f));
  if (extra.length) {
    const typo = items.filter((i) => i.category === "typography");
    const heading = typo.find((i) => /head/i.test(i.name)) ?? typo[0];
    if (heading) heading.need = `The site also uses ${extra.join(" and ")}. Is ${heading.value} the heading font?`;
  }
  const logoUrl = site?.logos[0] ?? "";
  add("logo", "Logo", logoUrl ? "Found in the page header" : "Not found", {
    origin: "html",
    gap: !logoUrl,
    need: logoUrl ? "Is this your main logo? You can also upload a clean SVG." : "No logo found. Upload your logo file here.",
    meta: { url: logoUrl, icon: site?.icon ?? "", upload: true },
  });

  return { brandName, fileName: url, fileKey: url, lastModified: new Date().toISOString(), items };
}
