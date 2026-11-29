// Feature: Brand doors (shared). Turns the approved brand into things any agent can use:
//   - rules.json: colors, type, voice, claims, word rules, post limits, formats, examples
//   - agents.md:  plain instructions for coding and writing agents
//   - llms.txt:   a short index that points agents to the files and the MCP server
//   - getBrandContext(task): only the parts of the brand that a task needs
//   - checkOutput(post): the same code checks the Studio runs before export
// Everything is read live from ClickHouse, so a change in Review or Figma shows up at once.
import { latestBrand, latestItems, type Item } from "../db/brand";
import { studioContext } from "../studio/context";
import { BANNED, NOT_ALLOWED, runChecks, scoreOf } from "../studio/checks";
import type { ObjectSlots, StudioContext } from "../studio/spec";
import { generateJson } from "../gemini";
import { addGap, type Gap } from "../db/gaps";

export const DEFAULT_BRAND = "getsoorted";

export type Pack = {
  brandId: string;
  name: string;
  mode: string;
  status: string;
  source: string;
  updatedAt: string;
  items: Item[];
  ctx: StudioContext | null;
};

export async function loadPack(brandId?: string): Promise<Pack | null> {
  const brand = (await latestBrand(brandId || DEFAULT_BRAND)) ?? (brandId ? null : await latestBrand());
  if (!brand) return null;
  const [items, ctx] = await Promise.all([latestItems(brand.brand_id), studioContext(brand.brand_id)]);
  const live = items.filter((i) => i.review_state !== "wrong");
  return { brandId: brand.brand_id, name: brand.name, mode: brand.mode, status: brand.status, source: brand.source_url, updatedAt: brand.changed_at, items: live, ctx };
}

const by = (p: Pack, cat: string) => p.items.filter((i) => i.category === cat && i.value && i.value !== "Not found");
const line = (i: Item) => `${i.name}: ${i.value}${i.reason ? ` (why: ${i.reason})` : ""}`;

export function rulesJson(p: Pack) {
  const claims = by(p, "claims");
  const figma = p.mode === "figma" && p.ctx;
  return {
    brand: { id: p.brandId, name: p.name, status: p.status, source: p.source, updated_at: p.updatedAt },
    story: by(p, "story").map((i) => ({ name: i.name, value: i.value })),
    colors: by(p, "colors").map((i) => ({ name: i.name, value: i.value })),
    typography: by(p, "typography").map((i) => ({ name: i.name, value: i.value })),
    voice: by(p, "voice").map((i) => ({ name: i.name, value: i.value, why: i.reason || undefined })),
    claims: {
      allowed: claims.filter((i) => i.meta.kind !== "not_allowed").map((i) => i.value),
      not_allowed: claims.filter((i) => i.meta.kind === "not_allowed").map((i) => i.value),
    },
    ...(figma
      ? {
          words: BANNED.map((b) => ({ never: b.word, instead: b.rule })),
          never_claim: NOT_ALLOWED.map((n) => n.label),
          post: {
            size: "1080x1350",
            cta: p.ctx!.limits.cta,
            cta_rule: "The CTA is the domain only, with no verb.",
            highlight_rule: "Max 1 highlight per post, on the answer, never on the question.",
            limits: p.ctx!.limits,
            backgrounds: p.ctx!.backgrounds,
            no_em_dashes: true,
          },
          formats: p.ctx!.formats.map((f) => ({ pillar: f.pillar, layout: f.layout, available: f.available, why_not: f.reason || undefined })),
          examples: by(p, "examples").map((i) => ({ name: i.name, layout: i.meta.layout, text: i.example || i.value })),
        }
      : {}),
    guardrails: [
      "Use only allowed claims.",
      "No em dashes.",
      "Never generate a real, named person with AI. Real people come from uploaded photos only.",
      ...(figma ? ["Only make formats marked available: they have a 10/10 example in Figma."] : []),
    ],
  };
}

export function agentsMd(p: Pack, base: string) {
  const r = rulesJson(p);
  const out: string[] = [
    `# ${p.name}: brand rules for agents`,
    "",
    `Read this before you write or design anything for ${p.name}. The source of truth is the Mise en Brand Hub. Updated ${p.updatedAt} UTC.`,
    "",
    `- Full rules as JSON: ${base}/api/doors/rules.json?brand=${p.brandId}`,
    `- MCP server: ${base}/api/mcp?brand=${p.brandId} (tools: get_brand_context, check_output)`,
    "",
  ];
  if (r.story.length) out.push("## Story", ...r.story.map((s) => `- ${s.name}: ${s.value}`), "");
  if (r.voice.length) out.push("## Voice", ...r.voice.map((v) => `- ${v.name}: ${v.value}${v.why ? ` (why: ${v.why})` : ""}`), "");
  if (r.claims.allowed.length || r.claims.not_allowed.length)
    out.push("## Claims", ...r.claims.allowed.map((c) => `- Allowed: ${c}`), ...r.claims.not_allowed.map((c) => `- Not allowed: ${c}`), "");
  if ("words" in r && r.words) out.push("## Words", ...r.words.map((w) => `- Never "${w.never}". ${w.instead}`), ...(r.never_claim ?? []).map((n) => `- Never claim ${n}.`), "");
  if ("post" in r && r.post)
    out.push(
      "## Instagram posts",
      `- Size ${r.post.size}. Backgrounds: ${r.post.backgrounds.join(", ")}.`,
      `- CTA: "${r.post.cta}". ${r.post.cta_rule}`,
      `- ${r.post.highlight_rule}`,
      `- Headline lines max ${r.post.limits.headlineLineChars} characters. Answer max ${r.post.limits.answerChars}. Body max ${r.post.limits.bodyChars}.`,
      `- Formats you may make: ${r.formats!.filter((f) => f.available).map((f) => `${f.pillar} (${f.layout})`).join(", ") || "none yet"}.`,
      "",
    );
  if (r.colors.length) out.push("## Colors", ...r.colors.map((c) => `- ${c.name}: ${c.value}`), "");
  if (r.typography.length) out.push("## Type", ...r.typography.map((t) => `- ${t.name}: ${t.value}`), "");
  out.push("## Guardrails", ...r.guardrails.map((g) => `- ${g}`), "", "Before you publish, run `check_output` on the MCP server. Publish only when every check passes.", "");
  return out.join("\n");
}

export function llmsTxt(p: Pack, base: string) {
  const q = `?brand=${p.brandId}`;
  return [
    `# ${p.name}`,
    "",
    `> The approved brand of ${p.name}, served by the Mise en Brand Hub. Use these files before you write or design for ${p.name}.`,
    "",
    "## Brand files",
    `- [agents.md](${base}/api/doors/agents.md${q}): plain instructions for agents`,
    `- [rules.json](${base}/api/doors/rules.json${q}): every rule as JSON`,
    "",
    "## MCP",
    `- [MCP server](${base}/api/mcp${q}): get_brand_context(task), check_output(post)`,
    "",
  ].join("\n");
}

// Only the parts of the brand that the task needs.
export function getBrandContext(p: Pack, task: string) {
  const t = task.toLowerCase();
  const r = rulesJson(p);
  const wantsVisual = /image|design|color|colour|banner|logo|visual|font|type|slide|deck|flyer|poster/.test(t);
  const wantsPost = /post|instagram|social|caption|headline|carousel|linkedin|ad\b|copy/.test(t);
  const parts: Record<string, unknown> = { brand: r.brand, voice: r.voice, claims: r.claims, guardrails: r.guardrails };
  if ("words" in r) Object.assign(parts, { words: r.words, never_claim: r.never_claim });
  if (wantsPost && "post" in r) {
    const available = (r.formats ?? []).filter((f) => f.available);
    const asked = (r.formats ?? []).find((f) => t.includes(f.pillar.toLowerCase()));
    Object.assign(parts, {
      post: r.post,
      formats: available,
      examples: (r.examples ?? []).slice(0, 2),
      ...(asked && !asked.available ? { warning: `${asked.pillar} has no 10/10 example yet. Do not make it.` } : {}),
      ...(/carousel|reel|story|video|linkedin|banner|flyer|deck|slide/.test(t)
        ? { gap: "This format may have no template in the brand yet. Make a text draft, mark it 'no template', and call report_gap so a designer adds the template." }
        : {}),
    });
  }
  if (wantsVisual || !wantsPost) Object.assign(parts, { colors: r.colors, typography: r.typography });
  if (!wantsPost) Object.assign(parts, { story: r.story });
  return { task, ...parts };
}

// The Studio checks for a post written by any agent.
export function checkOutput(p: Pack, post: { headline?: string; highlight?: string; answer?: string; body?: string; cta?: string }) {
  if (!p.ctx || p.mode !== "figma") {
    const text = Object.values(post).join(" ");
    const dash = /—/.test(text);
    return { brand: p.name, pass: !dash, checks: [{ id: "dashes", name: "No em dashes", pass: !dash, detail: dash ? "Found an em dash." : "No em dashes." }], note: "Full post checks need a Figma brand with post components." };
  }
  const head = (post.headline ?? "").trim();
  const words = head.split(/\s+/).filter(Boolean);
  const mid = Math.max(1, Math.ceil(words.length / 2));
  const slots: ObjectSlots = {
    headline: [words.slice(0, mid).join(" "), words.slice(mid).join(" ")],
    highlight: (post.highlight ?? "").trim(),
    rest: (post.answer ?? post.body ?? "").trim(),
    cta: (post.cta ?? "").trim(),
  };
  const checks = runChecks(slots, "Base", p.ctx.limits);
  return { brand: p.name, pass: checks.every((c) => c.pass), score: scoreOf(checks), checks };
}

// Gap loop: a request for a format with no template. The Hub writes a text draft in the
// brand voice, marks it "no template", and files the request in the Gap inbox.
export async function draftGap(p: Pack, request: string, source: "studio" | "agent", draft?: string, format?: string): Promise<Gap> {
  let d = (draft ?? "").trim();
  let f = (format ?? "").trim();
  if (!d) {
    const ctx = getBrandContext(p, request);
    const out = await generateJson<{ format?: string; draft?: string }>({
      feature: "gap_draft",
      system: `You write for the brand ${p.name}. Follow the brand rules exactly. Plain, warm, simple English. No em dashes. No hashtags. No emojis. Answer with JSON only.`,
      prompt: `Brand rules:\n${JSON.stringify(ctx)}\n\nRequest: ${request}\n\nThe brand has no template for this format yet. Write a short text draft only (no design). JSON: {"format": "the format asked for, in 2 to 4 words", "draft": "the text draft"}`,
      json: true,
    });
    d = String(out.draft ?? "").trim();
    f = f || String(out.format ?? "").trim();
  }
  return addGap({ brand_id: p.brandId, request: request.slice(0, 300), format: (f || "Unknown format").slice(0, 60), source, draft: d.slice(0, 2000) });
}
