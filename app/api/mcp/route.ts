// Feature: MCP server (POST /api/mcp?brand=<id>). Lets any MCP client (Claude, Cursor, an
// agent) use the approved brand. Streamable HTTP, stateless, JSON responses, no SDK.
// Tools:
//   get_brand_context(task)  only the parts of the brand that the task needs
//   check_output(post)       the same code checks the Studio runs before export
//   report_gap(request)      a format with no template: files it in the Gap inbox
// It never changes the brand rules. report_gap only adds a request for a designer. Default brand: getsoorted.
import { checkOutput, draftGap, getBrandContext, loadPack } from "@/lib/doors/pack";
import { logAgentCall } from "@/lib/db/agent-calls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
};

const TOOLS = [
  {
    name: "get_brand_context",
    title: "Get brand context",
    description:
      "Call this before you write or design anything for the brand. Describe the task (for example 'Instagram post about laundry'). Returns only the brand rules that the task needs: voice, claims, word rules, post limits, formats with a 10/10 example, colors and type.",
    inputSchema: { type: "object", properties: { task: { type: "string", description: "What you are about to make." } }, required: ["task"] },
    annotations: { readOnlyHint: true },
  },
  {
    name: "check_output",
    title: "Check a post",
    description:
      "Run the brand checks on a post before you show or publish it: word rules, no em dashes, allowed claims only, Figma length limits, the CTA rule and the highlight rule. Fix every failed check, then check again.",
    inputSchema: {
      type: "object",
      properties: {
        headline: { type: "string", description: "The question or headline." },
        highlight: { type: "string", description: "The highlighted part of the answer (max 1)." },
        answer: { type: "string", description: "The rest of the answer, after the highlight." },
        cta: { type: "string", description: "The call to action." },
      },
      required: ["headline", "cta"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "report_gap",
    title: "Report a missing template",
    description:
      "Call this when you are asked for a format the brand has no template for (for example a LinkedIn carousel). It files the request in the Hub's Gap inbox for a designer. Send your text draft too, if you made one.",
    inputSchema: {
      type: "object",
      properties: {
        request: { type: "string", description: "What was asked for." },
        format: { type: "string", description: "The missing format, in 2 to 4 words." },
        draft: { type: "string", description: "Your text draft, if any." },
      },
      required: ["request"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
];

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS } });
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const err = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(msg: Rpc, brand: string | undefined) {
  switch (msg.method) {
    case "initialize":
      return ok(msg.id, {
        protocolVersion: (msg.params?.protocolVersion as string) ?? "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "mise-en-brand-hub", title: "Mise en Brand Hub", version: "1.0.0" },
        instructions: "Before you write or design for the brand, call get_brand_context. Before you show a post, call check_output and fix every failed check.",
      });
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: TOOLS });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const args = (msg.params?.arguments ?? {}) as Record<string, string>;
      const pack = await loadPack(brand);
      if (!pack) return ok(msg.id, { content: [{ type: "text", text: "Brand not found." }], isError: true });
      const log = (result: string, passed: boolean) => logAgentCall({ brand_id: pack.brandId, tool: name, input: JSON.stringify(args), result, passed: passed ? 1 : 0 });
      if (name === "get_brand_context") {
        const data = getBrandContext(pack, String(args.task ?? ""));
        await log(`Sent ${Object.keys(data).filter((k) => k !== "task").join(", ")}`, true);
        return ok(msg.id, { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data });
      }
      if (name === "check_output") {
        const data = checkOutput(pack, args);
        const summary = data.pass ? "All checks pass." : `Failed: ${data.checks.filter((c) => !c.pass).map((c) => `${c.name} (${c.detail})`).join("; ")}`;
        await log(data.pass ? `All ${data.checks.length} checks pass` : `Failed: ${data.checks.filter((c) => !c.pass).map((c) => c.name).join(", ")}`, data.pass);
        return ok(msg.id, { content: [{ type: "text", text: `${summary}\n\n${JSON.stringify(data, null, 2)}` }], structuredContent: data });
      }
      if (name === "report_gap") {
        const gap = await draftGap(pack, String(args.request ?? "").trim() || "Unknown request", "agent", args.draft, args.format);
        await log(`Filed "${gap.format}" in the Gap inbox`, true);
        return ok(msg.id, { content: [{ type: "text", text: `Filed in the Gap inbox of ${pack.name} as "${gap.format}". A designer will add the template.` }] });
      }
      return err(msg.id, -32602, `Unknown tool: ${name}`);
    }
    default:
      return err(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

export async function POST(req: Request) {
  const brand = new URL(req.url).searchParams.get("brand") ?? undefined;
  let body: Rpc | Rpc[];
  try {
    body = await req.json();
  } catch {
    return reply(err(null, -32700, "Parse error"), 400);
  }
  const list = Array.isArray(body) ? body : [body];
  const out = [];
  for (const m of list) {
    if (m.id === undefined || m.id === null) continue; // a notification needs no answer
    try {
      out.push(await handle(m, brand));
    } catch (e) {
      out.push(err(m.id, -32603, e instanceof Error ? e.message : String(e)));
    }
  }
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return reply(Array.isArray(body) ? out : out[0]);
}

export async function GET() {
  return new Response(JSON.stringify({ error: "Use POST with JSON-RPC. This server does not stream." }), { status: 405, headers: { Allow: "POST, OPTIONS", "Content-Type": "application/json", ...CORS } });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
