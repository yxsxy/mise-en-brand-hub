// Feature: brand files for agents (GET /api/doors/rules.json | agents.md | llms.txt ?brand=<id>).
// Made live from the approved brand in ClickHouse. Public and read only, so any agent,
// repo or tool can fetch them. Default brand: getsoorted.
import { agentsMd, llmsTxt, loadPack, rulesJson } from "@/lib/doors/pack";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TYPES: Record<string, string> = {
  "rules.json": "application/json; charset=utf-8",
  "agents.md": "text/markdown; charset=utf-8",
  "llms.txt": "text/plain; charset=utf-8",
};

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  try {
    const { file } = await params;
    if (!TYPES[file]) return json({ ok: false, error: "Use rules.json, agents.md or llms.txt." }, 404);
    const url = new URL(req.url);
    const pack = await loadPack(url.searchParams.get("brand") ?? undefined);
    if (!pack) return json({ ok: false, error: "Brand not found." }, 404);
    const body = file === "rules.json" ? JSON.stringify(rulesJson(pack), null, 2) : file === "agents.md" ? agentsMd(pack, url.origin) : llmsTxt(pack, url.origin);
    return new Response(body, { headers: { "Content-Type": TYPES[file], "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
  } catch (err) {
    return fail(err);
  }
}
