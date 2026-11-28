// Feature: write or change a post (POST /api/studio/draft).
// Body: { layout, pillar, background, brief?, current?, instruction?, requestId? }
// 1. Gemini writes every slot for the layout, inside the Figma limits, in the brand voice,
//    using the 10/10 example as the model of a good post.
// 2. The code checks run. If a check that copy can fix fails, Gemini gets the failures and
//    fixes them once. The answer says how many issues were fixed before you saw the post.
// 3. The request, the output and every check result are saved as new rows in ClickHouse.
import { generateText } from "@/lib/gemini";
import { chInsert } from "@/lib/clickhouse";
import { brandBrief, studioContext } from "@/lib/studio/context";
import { runChecks, scoreOf, type Check } from "@/lib/studio/checks";
import { BACKGROUNDS, type Background, type Limits, type Slots, isChecklist } from "@/lib/studio/spec";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FIXABLE = new Set(["words", "dashes", "claims", "limits", "cta", "highlight"]);

function schemaFor(layout: string, l: Limits) {
  return layout === "layout/checklist"
    ? `{"items": [${l.checkRowsMin} to ${l.checkRowsMax} strings, each max ${l.checkItemChars} characters, short task names], "sticker": "the payoff, max ${l.stickerWords} words", "body": "one support line, max ${l.bodyChars} characters", "why": "one short sentence: why this fits the brand"}`
    : `{"headline": ["line 1", "line 2"] (a question, each line max ${l.headlineLineChars} characters, break at a meaning point), "highlight": "the answer, max ${l.highlightWords} words", "rest": "plain follow-up so highlight + rest is max ${l.answerChars} characters", "why": "one short sentence: why this fits the brand"}`;
}

function clean(raw: string): Record<string, unknown> {
  const text = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(text);
}

function toSlots(layout: string, o: Record<string, unknown>, cta: string): Slots {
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

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      layout?: string;
      pillar?: string;
      background?: Background;
      brief?: string;
      current?: Slots;
      instruction?: string;
      requestId?: string;
    };
    const ctx = await studioContext();
    if (!ctx) return json({ ok: false, error: "No brand yet. Connect a source first." }, 400);
    const format = ctx.formats.find((f) => f.layout === body.layout && f.available);
    if (!format) return json({ ok: false, error: "This format has no 10/10 example in Figma, so the Studio cannot make it." }, 400);
    const background: Background = body.background && BACKGROUNDS[body.background] ? body.background : "Base";
    const brief = await brandBrief(ctx.brandId, format.layout);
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
    const task = body.current && body.instruction
      ? `Here is the current post as JSON: ${JSON.stringify(body.current)}\nChange it like this: "${body.instruction}". Keep everything else. Stay inside every limit.`
      : `Write a new ${format.pillar} post${body.brief ? ` about: ${body.brief}` : ""}. Make it different from the example.`;

    let raw = await generateText({ feature: body.instruction ? "studio_edit" : "studio_draft", system, prompt: `${base}\n\n${task}`, json: true });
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

    const score = scoreOf(checks);
    const requestId = body.requestId ?? crypto.randomUUID();
    const outputId = crypto.randomUUID();
    const title = isChecklist(slots) ? `${format.pillar}: ${slots.sticker}` : slots.headline.join(" ");
    await chInsert("requests", [
      {
        request_id: requestId,
        brand_id: ctx.brandId,
        format: "instagram_post",
        layout: format.layout,
        variant: JSON.stringify({ background }),
        pillar: format.pillar,
        title,
        slots: JSON.stringify(slots),
        status: score === 100 ? "ready" : "draft",
        changed_by: "Yusuf",
      },
    ]);
    await chInsert("outputs", [{ output_id: outputId, request_id: requestId, brand_id: ctx.brandId, format: "instagram_post", width: 1080, height: 1350, slots: JSON.stringify(slots), image_ref: "" }]);
    await chInsert(
      "check_runs",
      checks.map((c) => ({ run_id: outputId, output_id: outputId, request_id: requestId, brand_id: ctx.brandId, check_name: c.name, passed: c.pass ? 1 : 0, detail: c.detail, score })),
    );

    return json({ ok: true, requestId, outputId, slots, checks, score, autoFixed, why: String(parsed.why ?? ""), title, background, layout: format.layout, pillar: format.pillar });
  } catch (err) {
    return fail(err);
  }
}
