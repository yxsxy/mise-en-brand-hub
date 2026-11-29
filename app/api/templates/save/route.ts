// Feature: save a template run (POST /api/templates/save). Saves the request, the output and
// the check results as new rows in ClickHouse. The image itself stays in the browser.
import { chInsert } from "@/lib/clickhouse";
import { currentBrand } from "@/lib/current-brand";
import { TEMPLATES, type Fields, type TemplateId } from "@/lib/templates/spec";
import { scoreOf, type Check } from "@/lib/templates/checks";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { requestId?: string; template?: TemplateId; fields?: Fields; checks?: Check[]; exported?: boolean };
    const spec = TEMPLATES.find((t) => t.id === body.template);
    const brand = await currentBrand();
    if (!spec || !brand) return json({ ok: false, error: "Template or brand not found." }, 400);
    const requestId = body.requestId ?? crypto.randomUUID();
    const outputId = crypto.randomUUID();
    const checks = body.checks ?? [];
    const score = checks.length ? scoreOf(checks) : 0;
    const f = body.fields ?? {};
    // Speaker photos never reach this route: Fields holds text only.
    const title = spec.id === "t1" ? `Banner: ${f.tagline ?? ""}` : spec.id === "t2" ? `Launch: ${f.country ?? ""}` : `Speaker: ${f.title ?? ""}`;
    const format = spec.id === "t1" ? "linkedin_banner" : spec.id === "t2" ? "country_launch" : "event_speaker";
    await chInsert("requests", [
      { request_id: requestId, brand_id: brand.brand_id, format, layout: spec.id, variant: "{}", pillar: spec.name, title, slots: JSON.stringify(body.fields ?? {}), status: body.exported ? "exported" : score === 100 ? "ready" : "draft", changed_by: "Yusuf" },
    ]);
    await chInsert("outputs", [{ output_id: outputId, request_id: requestId, brand_id: brand.brand_id, format: spec.id, width: spec.size[0], height: spec.size[1], slots: JSON.stringify(body.fields ?? {}), image_ref: "browser" }]);
    if (checks.length)
      await chInsert("check_runs", checks.map((c) => ({ run_id: outputId, output_id: outputId, request_id: requestId, brand_id: brand.brand_id, check_name: c.name, passed: c.pass ? 1 : 0, detail: c.detail, score })));
    return json({ ok: true, requestId, score });
  } catch (err) {
    return fail(err);
  }
}
