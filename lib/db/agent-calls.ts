// Feature: agent log (data). Every MCP tool call from an outside agent: which tool, a short
// input, the result. The Agents page shows it live, so you can see an agent use the brand.
import { chExec, chInsert, chQuery, clickhouseDatabase } from "../clickhouse";

export type AgentCall = { call_id: string; brand_id: string; tool: string; input: string; result: string; passed: number; created_at: string };

const db = () => clickhouseDatabase();

export function agentCallsSql(d: string) {
  return `CREATE TABLE IF NOT EXISTS ${d}.agent_calls (
  call_id     String,
  brand_id    String,
  tool        LowCardinality(String),
  input       String,
  result      String,
  passed      UInt8,
  created_at  DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, created_at)`;
}

let ready = false;
async function ensure() {
  if (ready) return;
  await chExec(agentCallsSql(db()), 10_000);
  ready = true;
}

// Logging must never break the agent's call: short wait, errors are ignored.
export async function logAgentCall(c: Omit<AgentCall, "call_id" | "created_at">) {
  try {
    await ensure();
    await chInsert("agent_calls", [{ ...c, call_id: crypto.randomUUID(), input: c.input.slice(0, 300), result: c.result.slice(0, 300) }], 5_000);
  } catch {
    /* ignore */
  }
}

export async function recentAgentCalls(brandId: string, limit = 20): Promise<AgentCall[]> {
  await ensure();
  return chQuery<AgentCall>(`SELECT * FROM ${db()}.agent_calls WHERE brand_id = {b:String} ORDER BY created_at DESC LIMIT ${Math.min(50, limit)}`, { b: brandId });
}
