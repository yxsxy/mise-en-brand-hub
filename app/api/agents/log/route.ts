// Feature: agent log (GET /api/agents/log?brand=<id>). The latest MCP tool calls for a brand.
import { recentAgentCalls } from "@/lib/db/agent-calls";
import { currentBrand } from "@/lib/current-brand";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const brandId = new URL(req.url).searchParams.get("brand") ?? (await currentBrand())?.brand_id;
    if (!brandId) return json({ ok: true, calls: [] });
    return json({ ok: true, calls: await recentAgentCalls(brandId) });
  } catch (err) {
    return fail(err);
  }
}
