// Feature: write a post (shared). Used by the Studio draft route and by the
// "Without / With" test on the Quality page, so both run exactly the same steps:
// 1. Gemini writes every slot for the layout, inside the Figma limits, in the brand voice,
//    using the 10/10 example as the model of a good post.
// 2. The code checks run. If a check that copy can fix fails, Gemini gets the failures and
//    fixes them once.
// Nothing is saved here. The caller saves the result.
import { generateText, parseJson } from "@/lib/gemini";
import { brandBrief } from "./context";
import { runChecks, scoreOf, type Check } from "./checks";
import type { Background, Format, Limits, Slots, StudioContext } from "./spec";

const FIXABLE = new Set(["words", "dashes", "claims", "limits", "cta", "highlight"]);

function schemaFor(layout: string, l: Limits) {
  return layout === "layout/checklist"
    ? `{"items": [${l.checkRowsMin} to ${l.checkRowsMax} strings, each max ${l.checkItemChars} characters, short task names], "sticker": "the payoff, max ${l.stickerWords} words", "body": "one support line, max ${l.bodyChars} characters", "why": "one short sentence: why this fits the brand"}`
    : `{"headline": ["line 1", "line 2"] (a question, each line max ${l.headlineLineChars} characters, break at a meaning point), "highlight": "the answer, max ${l.highlightWords} words", "rest": "plain follow-up so highlight + rest is max ${l.answerChars} characters", "why": "one short sentence: why this fits the brand"}`;
}

function clean(raw: string): Record<string, unknown> {
  return parseJson<Record<string, unknown>>(raw);
}

export function toSlots(layout: string, o: Record<string, unknown>, cta: string): Slots {
  if (layout === "layout/checklist") {
    return {
      items: (Array.isArray(o.items) ? o.items : []).map((x) => String(x).trim()).filter(Boolean),
      sticker: String(o.sticker ?? "").trim(),
      body: String(o.body ?? "").trim(),
      cta,
    };
  }
  const h = Array.isArray(o.headline) ? o.headline.map(String) : String(o.headline ?? "").split(/\n|\s\/\s/);
  return { headline: [h[0]?.trim() ?? "", h.slice(1).join(" ").trim()], highlight: String(o.highlight ?? "").trim(), rest: String(o.rest ?? "").trim(), cta };
}

export async function writePost(opts: {
  ctx: StudioContext;
  format: Format;
  background: Background;
  brief?: string;
  current?: Slots;
  instruction?: string;
  feature?: string;
  knowledge?: Awaited<ReturnType<typeof brandBrief>>; // pass it in to skip the database read
}): Promise<{ slots: Slots; checks: Check[]; autoFixed: number; why: string }> {
  const { ctx, format, background } = opts;
  const brief = opts.knowledge ?? (await brandBrief(ctx.brandId, format.layout));
  const cta = ctx.limits.cta;
  const system = [
    `You write Instagram feed posts (1080x1350) for the brand ${ctx.brandName}.`,
    "Follow the brand rules exactly. Plain, warm, simple English. Short. No em dashes. No hashtags. No emojis.",
    "Use only ALLOWED claims. Never use anything marked NOT ALLOWED.",
    `Layout: ${format.layout}. ${brief.component}`,
    `Pillar: ${format.pillar}.`,
    "Answer with JSON only.",
  ].join("\n");
  const base = [
    `Brand story:\n${brief.story}`,
    `Voice rules:\n${brief.voice}`,
    `Claims:\n${brief.claims}`,
    `A 10/10 example of this layout (text only): ${brief.example}`,
    `JSON shape: ${schemaFor(format.layout, ctx.limits)}`,
  ].join("\n\n");
  const task =
    opts.current && opts.instruction
      ? `Here is the current post as JSON: ${JSON.stringify(opts.current)}\nChange it like this: "${opts.instruction}". Keep everything else. Stay inside every limit.`
      : `Write a new ${format.pillar} post${opts.brief ? ` about: ${opts.brief}` : ""}. Make it different from the example.`;

  let raw = await generateText({ feature: opts.feature ?? (opts.instruction ? "studio_edit" : "studio_draft"), system, prompt: `${base}\n\n${task}`, json: true });
  let parsed = clean(raw.text);
  let slots = toSlots(format.layout, parsed, cta);
  let checks: Check[] = runChecks(slots, background, ctx.limits);
  let autoFixed = 0;

  const fixable = checks.filter((c) => !c.pass && FIXABLE.has(c.id));
  if (fixable.length) {
    raw = await generateText({
      feature: "studio_autofix",
      system,
      strict: true,
      prompt: `${base}\n\nThis post failed brand checks:\n${fixable.map((c) => `- ${c.name}: ${c.detail}`).join("\n")}\n\nPost: ${JSON.stringify(slots)}\n\nFix only what failed. Answer with the full JSON.`,
      json: true,
    });
    parsed = clean(raw.text);
    const fixed = toSlots(format.layout, parsed, cta);
    const fixedChecks = runChecks(fixed, background, ctx.limits);
    if (scoreOf(fixedChecks) >= scoreOf(checks)) {
      autoFixed = fixable.length - fixedChecks.filter((c) => !c.pass && FIXABLE.has(c.id)).length;
      slots = fixed;
      checks = fixedChecks;
    }
  }
  return { slots, checks, autoFixed, why: String(parsed.why ?? "") };
}
