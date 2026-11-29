// Feature: Gap inbox (data). A request for a format with no template still gets a draft,
// and the request goes into this inbox for a designer (like the Ramp gap database).
// Append-only like every table: a status change is a new row; the latest row per gap wins.
import { chExec, chInsert, chQuery, clickhouseDatabase } from "../clickhouse";

export type Gap = {
  gap_id: string;
  brand_id: string;
  request: string;
  format: string;
  source: string; // studio | agent
  draft: string;
  status: string; // open | done
  changed_at: string;
};

const db = () => clickhouseDatabase();

export function gapsSql(d: string) {
  return `CREATE TABLE IF NOT EXISTS ${d}.gaps (
  gap_id      String,
  brand_id    String,
  request     String,
  format      String,
  source      LowCardinality(String),
  draft       String,
  status      LowCardinality(String),
  changed_at  DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, changed_at)`;
}

let ready = false;
async function ensure() {
  if (ready) return;
  await chExec(gapsSql(db()));
  ready = true;
}

export async function addGap(g: Omit<Gap, "gap_id" | "status" | "changed_at">): Promise<Gap> {
  await ensure();
  const row = { ...g, gap_id: crypto.randomUUID(), status: "open" };
  await chInsert("gaps", [row]);
  return { ...row, changed_at: new Date().toISOString() };
}

export async function listGaps(brandId: string): Promise<Gap[]> {
  await ensure();
  return chQuery<Gap>(
    `SELECT * FROM (SELECT * FROM ${db()}.gaps WHERE brand_id = {b:String} ORDER BY changed_at DESC LIMIT 1 BY gap_id) ORDER BY changed_at DESC LIMIT 50`,
    { b: brandId },
  );
}

export async function setGapStatus(brandId: string, gapId: string, status: "open" | "done") {
  const g = (await listGaps(brandId)).find((x) => x.gap_id === gapId);
  if (!g) throw new Error("Gap not found.");
  await chInsert("gaps", [{ gap_id: g.gap_id, brand_id: g.brand_id, request: g.request, format: g.format, source: g.source, draft: g.draft, status }]);
}
