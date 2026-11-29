// Feature: "Without / With the Hub" test (POST /api/quality/compare { request }).
// One user action runs a fixed batch of 10 posts at the same time (not a loop):
//   - 5 x WITHOUT: plain Gemini, no brand context. It writes a headline, a body and a CTA.
//   - 5 x WITH: the normal Studio writing step (lib/studio/write.ts), with the brand
//     story, voice, claims, Figma limits and the 10/10 example.
// The same 9 post checks run on all 10. Every post is saved as a row in compare_runs.
// Text only: no image calls. GET returns the latest test for the current brand.
import { chExec, chInsert, chQuery, clickhouseDatabase } from "@/lib/clickhouse";
import { generateJson } from "@/lib/gemini";
import { compareRunsSql } from "@/lib/db/schema";
import { brandBrief, studioContext } from "@/lib/studio/context";
import { runChecks, scoreOf, type Check } from "@/lib/studio/checks";
import { writePost } from "@/lib/studio/write";
import type { ObjectSlots, Slots } from "@/lib/studio/spec";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RUNS = 5;
const DEFAULT_REQUEST = "Instagram post about laundry for getSoorted";

type Post = { side: "without" | "with"; idx: number; slots?: Slots; checks: Check[]; passed: number; total: number; score: number; error?: string };

// Split a plain headline into 2 lines at the word nearest the middle.
function twoLines(h: string): [string, string] {
  const w = h.trim().split(/\s+/).filter(Boolean);
  if (w.length < 2) return [h.trim(), ""];
  let best = 1;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(" ").length;
    const b = w.slice(i).join(" ").length;
    if (Math.abs(a - b) < Math.abs(w.slice(0, best).join(" ").length - w.slice(best).join(" ").length)) best = i;
  }
  return [w.slice(0, best).join(" "), w.slice(best).join(" ")];
}

async function without(request: string): Promise<Slots> {
  const o = await generateJson<{ headline?: string; body?: string; cta?: string }>({
    feature: "compare_without",
    system: "You write social media posts.",
    prompt: `${request}\n\nAnswer with JSON only: {"headline": "...", "body": "...", "cta": "..."}`,
    json: true,
  });
  // A plain post has no highlight slot, so the highlight stays empty.
  const slots: ObjectSlots = { headline: twoLines(String(o.headline ?? "")), highlight: "", rest: String(o.body ?? "").trim(), cta: String(o.cta ?? "").trim() };
  return slots;
}

async function ensureTable() {
  await chExec(compareRunsSql(clickhouseDatabase()));
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { request?: string };
    const request = (body.request ?? "").trim().slice(0, 200) || DEFAULT_REQUEST;
    const ctx = await studioContext();
    if (!ctx) return json({ ok: false, error: "No brand yet. Connect a source first." }, 400);
    const format = ctx.formats.find((f) => f.available && f.layout === "layout/object") ?? ctx.formats.find((f) => f.available);
    if (!format) return json({ ok: false, error: "The test needs a format with a 10/10 example in Figma." }, 400);
    const background = "Base" as const;
    // Read the brand rules once for all 5 Hub posts, and make sure the table exists before
    // any Gemini call, so a waking database fails fast and costs no model calls.
    const [knowledge] = await Promise.all([brandBrief(ctx.brandId, format.layout), ensureTable()]);

    const toPost = (side: Post["side"], idx: number, r: PromiseSettledResult<Slots>): Post => {
      if (r.status === "rejected") return { side, idx, checks: [], passed: 0, total: 9, score: 0, error: r.reason instanceof Error ? r.reason.message : String(r.reason) };
      const checks = runChecks(r.value, background, ctx.limits);
      return { side, idx, slots: r.value, checks, passed: checks.filter((c) => c.pass).length, total: checks.length, score: scoreOf(checks) };
    };

    const [a, b] = await Promise.all([
      Promise.allSettled(Array.from({ length: RUNS }, () => without(request))),
      Promise.allSettled(Array.from({ length: RUNS }, () => writePost({ ctx, format, background, brief: request, feature: "compare_with", knowledge }).then((x) => x.slots))),
    ]);
    const posts = [...a.map((r, i) => toPost("without", i, r)), ...b.map((r, i) => toPost("with", i, r))];

    const compareId = crypto.randomUUID();
    await chInsert(
      "compare_runs",
      posts.map((p) => ({
        compare_id: compareId,
        brand_id: ctx.brandId,
        request,
        side: p.side,
        idx: p.idx,
        slots: JSON.stringify(p.slots ?? {}),
        checks: JSON.stringify(p.checks),
        passed: p.passed,
        total: p.total,
        score: p.score,
        error: p.error ?? "",
      })),
    );
    return json({ ok: true, compareId, request, layout: format.layout, posts });
  } catch (err) {
    return fail(err);
  }
}

export async function GET() {
  try {
    const ctx = await studioContext();
    if (!ctx) return json({ ok: true, posts: [] });
    await ensureTable();
    const db = clickhouseDatabase();
    const rows = await chQuery<{ compare_id: string; request: string; side: Post["side"]; idx: number; slots: string; checks: string; passed: number; total: number; score: number; error: string }>(
      `SELECT compare_id, request, side, idx, slots, checks, passed, total, score, error FROM ${db}.compare_runs
       WHERE brand_id = {b:String} AND compare_id = (
         SELECT compare_id FROM ${db}.compare_runs WHERE brand_id = {b:String} ORDER BY created_at DESC LIMIT 1)
       ORDER BY side DESC, idx`,
      { b: ctx.brandId },
    );
    if (!rows.length) return json({ ok: true, posts: [] });
    const posts: Post[] = rows.map((r) => ({
      side: r.side,
      idx: Number(r.idx),
      slots: r.error ? undefined : (JSON.parse(r.slots) as Slots),
      checks: JSON.parse(r.checks) as Check[],
      passed: Number(r.passed),
      total: Number(r.total),
      score: Number(r.score),
      error: r.error || undefined,
    }));
    return json({ ok: true, compareId: rows[0].compare_id, request: rows[0].request, posts });
  } catch (err) {
    return fail(err);
  }
}
