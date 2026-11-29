// Feature: write or change a post (POST /api/studio/draft).
// Body: { layout, pillar, background, brief?, current?, instruction?, requestId? }
// 1. Gemini writes every slot for the layout, inside the Figma limits, in the brand voice,
//    using the 10/10 example as the model of a good post.
// 2. The code checks run. If a check that copy can fix fails, Gemini gets the failures and
//    fixes them once. The answer says how many issues were fixed before you saw the post.
// 3. The request, the output and every check result are saved as new rows in ClickHouse.
import { chInsert } from "@/lib/clickhouse";
import { studioContext } from "@/lib/studio/context";
import { scoreOf } from "@/lib/studio/checks";
import { writePost } from "@/lib/studio/write";
import { BACKGROUNDS, type Background, type Slots, isChecklist } from "@/lib/studio/spec";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    const { slots, checks, autoFixed, why } = await writePost({ ctx, format, background, brief: body.brief, current: body.current, instruction: body.instruction });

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

    return json({ ok: true, requestId, outputId, slots, checks, score, autoFixed, why, title, background, layout: format.layout, pillar: format.pillar });
  } catch (err) {
    return fail(err);
  }
}
