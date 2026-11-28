// Feature: read the brand from Figma.
// Reads the whole Figma file with the REST API and turns it into brand items.
// Figma is the source of truth, so the reader only follows names:
//   - "Hub / <section>"     a section on a page. Its "What to add" text is the guidance.
//   - "Swatch / <token>"    a color. The hex comes from the swatch text or its fill.
//   - "Sample / Post/<x>"   a text style. The spec is in the label text, for example
//                           "Post/Headline L · Marcellus Regular · 88px · line 105%".
//   - "Rule / <name>"       a rule: name, rule text, reason (and exception or example).
//   - "logo / <variant>"    a logo component.
//   - "post/..." "layout/..." components on the Components page, with their limits in
//                           the description and their variants (for example Background).
//   - "Hub / 10/10: <pillar>" an approved example. It is only usable when it holds a
//                           "layout/..." instance.
// A section with no content is a gap: the person must fill it in Figma.
// Items read from Figma are "explicit". A person makes them "confirmed" in Review.

import { requireEnv } from "../env";
import { errorText, fetchWithTimeout } from "../http";

type Paint = { type: string; color?: { r: number; g: number; b: number }; visible?: boolean };
export type FigmaNode = {
  id: string;
  name: string;
  type: string;
  characters?: string;
  description?: string;
  fills?: Paint[];
  children?: FigmaNode[];
  componentPropertyDefinitions?: Record<string, { type: string; variantOptions?: string[] }>;
};
type FigmaFile = {
  name: string;
  lastModified: string;
  document: FigmaNode;
  components?: Record<string, { name: string; description?: string }>;
  componentSets?: Record<string, { name: string; description?: string }>;
};

export type Category =
  | "story"
  | "logo"
  | "colors"
  | "typography"
  | "imagery"
  | "voice"
  | "claims"
  | "components"
  | "examples";

export type ReadItem = {
  item_id: string;
  category: Category;
  name: string;
  value: string;
  rule: string;
  reason: string;
  exception: string;
  example: string;
  gap: boolean; // the section is still empty in Figma
  need: string; // a question for the person, when one is needed
  meta: Record<string, unknown>;
};

export type ReadResult = {
  brandName: string;
  fileName: string;
  fileKey: string;
  lastModified: string;
  items: ReadItem[];
};

const PAGE_CATEGORY: Record<string, Category> = {
  Story: "story",
  Logos: "logo",
  Colors: "colors",
  Typography: "typography",
  Assets: "imagery",
  Voice: "voice",
  Components: "components",
  Examples: "examples",
  "New Examples": "examples",
};

// Sections that are fine to leave empty. They never become a gap.
// Their "What to add" text is an instruction, not a decision.
const OPTIONAL = new Set([
  "Page title", "Rules", "Don'ts", "Patterns and textures", "Room photos: not allowed", "Reviewed and added",
  "Inbox: new 10/10 posts", "About this file", "Pages", "How agents use this file", "Current scope",
  "Clear space", "Minimum size", "Logo on backgrounds", "Pairings",
]);
// Gaps that block good posts. These are asked in "Needs you".
const IMPORTANT = new Set(["Positioning", "Personality", "Balance", "Do / Don't copy pairs", "Tone by pillar"]);

export function figmaKeyFromUrl(input: string): string | null {
  const m = input.match(/figma\.com\/(?:design|file)\/([0-9a-zA-Z]{10,})/);
  if (!m) return null;
  const branch = input.match(/\/branch\/([0-9a-zA-Z]{10,})/);
  return branch ? branch[1] : m[1];
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, "-")
    .replace(/^-|-$/g, "");

const texts = (n: FigmaNode): string[] => {
  const out: string[] = [];
  const walk = (x: FigmaNode) => {
    if (x.type === "TEXT" && x.characters?.trim()) out.push(x.characters.replace(/\s+/g, " ").trim());
    x.children?.forEach(walk);
  };
  walk(n);
  return out;
};

const findAll = (n: FigmaNode, pred: (x: FigmaNode) => boolean): FigmaNode[] => {
  const out: FigmaNode[] = [];
  const walk = (x: FigmaNode) => {
    if (pred(x)) out.push(x);
    x.children?.forEach(walk);
  };
  n.children?.forEach(walk);
  return out;
};

const toHex = (c: { r: number; g: number; b: number }) =>
  "#" + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("").toUpperCase();

function swatchHex(sw: FigmaNode): string {
  const fromText = texts(sw).find((t) => /^#[0-9a-f]{6}$/i.test(t));
  if (fromText) return fromText.toUpperCase();
  const filled = [sw, ...findAll(sw, () => true)].find((x) => x.fills?.some((f) => f.type === "SOLID" && f.color && f.visible !== false));
  const paint = filled?.fills?.find((f) => f.type === "SOLID" && f.color);
  return paint?.color ? toHex(paint.color) : "";
}

// "Post/Headline L · Marcellus Regular · 88px · line 104.99999523162842%" -> clean spec.
function cleanSpec(spec: string): string {
  return spec
    .split("·")
    .slice(1)
    .map((p) => p.trim().replace(/line ([\d.]+)%?/, (_, n) => `line ${Math.round(Number(n))}%`))
    .join(" · ");
}

// Split "Rule: ... Reason: ..." or "Exception: ... Example: ..." into parts.
function labelled(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /(Rule|Reason|Exception|Example):\s*/g;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    out[m[1].toLowerCase()] = text.slice(start, end).trim();
  });
  return out;
}

function limitsFrom(description: string): Record<string, number> {
  const limits: Record<string, number> = {};
  const chars = description.match(/max(?:imum)?\s+(\d+)\s+characters/i);
  const words = description.match(/max(?:imum)?\s+(\d+)\s+words/i);
  const lines = description.match(/max(?:imum)?\s+(\d+)\s+lines?/i);
  const rows = description.match(/use\s+(\d+)\s+to\s+(\d+)\s+rows/i);
  if (chars) limits.maxChars = Number(chars[1]);
  if (words) limits.maxWords = Number(words[1]);
  if (lines) limits.maxLines = Number(lines[1]);
  if (rows) {
    limits.minRows = Number(rows[1]);
    limits.maxRows = Number(rows[2]);
  }
  return limits;
}

function readSection(page: string, cat: Category, hub: FigmaNode): ReadItem[] {
  const section = hub.name.replace(/^Hub \/\s*/, "");
  const guidance = (hub.children ?? []).find((c) => c.type === "TEXT")?.characters?.trim() ?? "";
  const base = (name: string, value: string, extra: Partial<ReadItem> = {}): ReadItem => ({
    item_id: slug(`${page}/${section}/${name}`),
    category: cat,
    name,
    value,
    rule: "",
    reason: "",
    exception: "",
    example: "",
    gap: false,
    need: "",
    meta: { page, section, nodeId: hub.id },
    ...extra,
  });
  const items: ReadItem[] = [];

  for (const sw of findAll(hub, (x) => x.name.startsWith("Swatch / "))) {
    const token = sw.name.replace("Swatch / ", "");
    items.push(base(token, swatchHex(sw), { meta: { page, section, nodeId: sw.id, hex: swatchHex(sw) } }));
  }

  for (const s of findAll(hub, (x) => x.name.startsWith("Sample / "))) {
    const [spec = "", sample = ""] = texts(s);
    items.push(base(s.name.replace("Sample / ", ""), cleanSpec(spec), { example: sample, meta: { page, section, nodeId: s.id } }));
  }

  for (const r of findAll(hub, (x) => x.name.startsWith("Rule / "))) {
    const [name = r.name.replace("Rule / ", ""), ...rest] = texts(r);
    const joined = rest.join(" ");
    const parts = labelled(joined);
    const kind = section === "Claims not allowed" ? "not_allowed" : section === "Approved claims" ? "approved" : "rule";
    items.push(
      base(name, parts.rule ?? rest[0] ?? "", {
        category: section.includes("laims") ? "claims" : cat,
        rule: parts.rule ?? rest[0] ?? "",
        reason: parts.reason ?? (parts.rule ? "" : rest[1] ?? ""),
        exception: parts.exception ?? "",
        example: parts.example ?? "",
        meta: { page, section, nodeId: r.id, kind },
      }),
    );
  }

  for (const pair of findAll(hub, (x) => x.name.startsWith("Pair / "))) {
    const t = texts(pair);
    const label = t.find((x) => / on /.test(x)) ?? pair.name.replace("Pair / ", "");
    const ratio = t.find((x) => /:1/.test(x))?.replace(/\s+/g, " ") ?? "";
    items.push(base(`Contrast: ${label}`, ratio, { meta: { page, section, nodeId: pair.id, pass: !/fail/i.test(ratio) } }));
  }

  for (const logo of findAll(hub, (x) => x.type === "COMPONENT" && x.name.startsWith("logo / "))) {
    items.push(base(logo.name, logo.name.replace("logo / ", "").replace(/-/g, " "), { meta: { page, section, nodeId: logo.id } }));
  }

  const imageFrame = (hub.children ?? []).find((c) => c.name === "Images");
  for (const img of imageFrame?.children ?? []) {
    items.push(base(img.name, section, { meta: { page, section, nodeId: img.id, aiPeople: img.name.startsWith("ai people") } }));
  }

  if (cat === "examples" && section.startsWith("10/10")) {
    const layout = findAll(hub, (x) => x.type === "INSTANCE" && x.name.startsWith("layout/"))[0];
    const pillar = section.replace(/^10\/10:\s*/, "");
    if (layout) {
      items.push(
        base(section, `${pillar} uses ${layout.name}`, {
          example: texts(layout).join(" · "),
          meta: { page, section, nodeId: layout.id, pillar, layout: layout.name, approved: true },
        }),
      );
    } else {
      items.push(
        base(section, "No example yet", {
          gap: true,
          need: `"${pillar}" has no 10/10 example. Add one in Figma to unlock it in the Studio.`,
          meta: { page, section, nodeId: hub.id, pillar, approved: false },
        }),
      );
    }
    return items;
  }

  if (items.length === 0 && !OPTIONAL.has(section) && cat !== "components") {
    // No structured content. The decision, if any, is written in the "What to add" text.
    const important = IMPORTANT.has(section);
    items.push(
      base(section, guidance || "Not filled in yet", {
        gap: important || !guidance,
        need: important ? `${section} still shows the guidance text from the template. Is this your real rule?` : "",
        meta: { page, section, nodeId: hub.id, important, fromGuidance: true },
      }),
    );
  }
  return items;
}

// The REST API keeps component descriptions in file.components and file.componentSets,
// keyed by node id, not on the layer itself.
type Descriptions = Record<string, { name: string; description?: string }>;

function readComponents(page: FigmaNode, descriptions: Descriptions): ReadItem[] {
  const items: ReadItem[] = [];
  for (const c of findAll(page, (x) => (x.type === "COMPONENT" || x.type === "COMPONENT_SET") && /^(post|layout)\//.test(x.name))) {
    const variants = Object.fromEntries(
      Object.entries(c.componentPropertyDefinitions ?? {})
        .filter(([, v]) => v.type === "VARIANT")
        .map(([k, v]) => [k, v.variantOptions ?? []]),
    );
    const description = (c.description || descriptions[c.id]?.description || "").replace(/\s+/g, " ").trim();
    items.push({
      item_id: slug(`Components/${c.name}`),
      category: "components",
      name: c.name,
      value: description || "No description",
      rule: description,
      reason: "",
      exception: "",
      example: "",
      gap: !description,
      need: "",
      meta: { page: "Components", nodeId: c.id, variants, limits: limitsFrom(description), layout: c.name.startsWith("layout/") },
    });
  }
  return items;
}

export async function readFigmaBrand(fileKey: string): Promise<ReadResult> {
  const token = requireEnv("FIGMA_TOKEN");
  const res = await fetchWithTimeout(
    `https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}`,
    { headers: { "X-Figma-Token": token } },
    45_000,
  );
  if (!res.ok) throw new Error(`Figma: ${await errorText(res)}`);
  const file = (await res.json()) as FigmaFile;

  const items: ReadItem[] = [];
  for (const page of file.document.children ?? []) {
    const cat = PAGE_CATEGORY[page.name];
    if (!cat) continue;
    if (cat === "components") {
      items.push(...readComponents(page, { ...(file.components ?? {}), ...(file.componentSets ?? {}) }));
      continue;
    }
    for (const hub of (page.children ?? []).filter((n) => n.name.startsWith("Hub / "))) {
      items.push(...readSection(page.name, cat, hub));
    }
  }

  // Keep ids unique, in case two layers share a name.
  const seen = new Map<string, number>();
  for (const it of items) {
    const n = seen.get(it.item_id) ?? 0;
    seen.set(it.item_id, n + 1);
    if (n > 0) it.item_id = `${it.item_id}-${n + 1}`;
  }

  const brandName = file.name.replace(/\s*Brand\s*Hub\s*$/i, "").trim() || file.name;
  return { brandName, fileName: file.name, fileKey, lastModified: file.lastModified, items };
}
