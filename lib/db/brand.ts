// Feature: brand store.
// Saves and reads brands and brand items in ClickHouse.
// Rule: never update a row. Every import, review action or edit adds a new row.
// "Current" always means: the latest row per id (ORDER BY changed_at DESC LIMIT 1 BY id).

import { chInsert, chQuery, clickhouseDatabase } from "../clickhouse";
import type { ReadItem, ReadResult } from "../figma/read";

export type ItemRow = {
  brand_id: string;
  item_id: string;
  category: string;
  name: string;
  value: string;
  source: "explicit" | "inferred" | "confirmed";
  origin: string;
  review_state: "open" | "confirmed" | "wrong" | "edited";
  rule: string;
  reason: string;
  exception: string;
  example: string;
  meta: string;
  changed_by: string;
  change_note: string;
  changed_at: string;
};

export type BrandRow = {
  brand_id: string;
  name: string;
  mode: string;
  source_url: string;
  status: "draft" | "approved";
  changed_by: string;
  change_note: string;
  changed_at: string;
};

export type Item = Omit<ItemRow, "meta"> & { meta: Record<string, unknown> };

const db = () => clickhouseDatabase();

export const brandIdFrom = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "brand";

export function parseItem(row: ItemRow): Item {
  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(row.meta || "{}");
  } catch {
    meta = {};
  }
  return { ...row, meta };
}

export async function latestBrand(brandId?: string): Promise<BrandRow | null> {
  const rows = brandId
    ? await chQuery<BrandRow>(
        `SELECT * FROM ${db()}.brands WHERE brand_id = {b:String} ORDER BY changed_at DESC LIMIT 1`,
        { b: brandId },
      )
    : await chQuery<BrandRow>(`SELECT * FROM ${db()}.brands ORDER BY changed_at DESC LIMIT 1`);
  return rows[0] ?? null;
}

export async function latestItems(brandId: string): Promise<Item[]> {
  const rows = await chQuery<ItemRow>(
    `SELECT * FROM ${db()}.brand_items WHERE brand_id = {b:String}
     ORDER BY changed_at DESC LIMIT 1 BY item_id`,
    { b: brandId },
  );
  return rows.map(parseItem);
}

export async function history(brandId: string, limit = 40) {
  const items = await chQuery<{ changed_at: string; changed_by: string; change_note: string; name: string }>(
    `SELECT changed_at, changed_by, change_note, name FROM ${db()}.brand_items
     WHERE brand_id = {b:String} AND change_note != '' ORDER BY changed_at DESC LIMIT {n:UInt32}`,
    { b: brandId, n: limit },
  );
  const brands = await chQuery<{ changed_at: string; changed_by: string; change_note: string }>(
    `SELECT changed_at, changed_by, change_note FROM ${db()}.brands
     WHERE brand_id = {b:String} AND change_note != '' ORDER BY changed_at DESC LIMIT 10`,
    { b: brandId },
  );
  return [...items, ...brands.map((b) => ({ ...b, name: "" }))]
    .sort((a, b) => (a.changed_at < b.changed_at ? 1 : -1))
    .slice(0, limit);
}

// Save an import. Only new items, or items whose value changed in Figma, get a new row.
// Items that did not change keep their review state.
export async function saveImport(result: ReadResult, sourceUrl: string, mode: "figma" | "website") {
  const brandId = brandIdFrom(result.brandName);
  const before = new Map((await latestItems(brandId)).map((i) => [i.item_id, i]));
  const rows: Partial<ItemRow>[] = [];
  let added = 0;
  let changed = 0;

  for (const it of result.items) {
    const prev = before.get(it.item_id);
    const isNew = !prev;
    const isChanged = prev && (prev.value !== it.value || prev.rule !== it.rule || prev.reason !== it.reason);
    if (!isNew && !isChanged) continue;
    if (isNew) added++;
    else changed++;
    rows.push(toRow(brandId, it, mode, isNew ? "Read from Figma" : `Changed in Figma (was "${prev?.value.slice(0, 60)}")`));
  }
  await chInsert("brand_items", rows);

  const prevBrand = await latestBrand(brandId);
  await chInsert("brands", [
    {
      brand_id: brandId,
      name: result.brandName,
      mode,
      source_url: sourceUrl,
      status: prevBrand?.status === "approved" && added + changed === 0 ? "approved" : "draft",
      changed_by: "Hub",
      change_note: prevBrand
        ? `Read the source again: ${added} new, ${changed} changed`
        : `Read ${result.items.length} items from ${mode === "figma" ? "Figma" : "the website"}`,
    },
  ]);
  return { brandId, added, changed, total: result.items.length };
}

function toRow(brandId: string, it: ReadItem, mode: string, note: string): Partial<ItemRow> {
  return {
    brand_id: brandId,
    item_id: it.item_id,
    category: it.category,
    name: it.name,
    value: it.value,
    source: mode === "figma" ? "explicit" : "inferred",
    origin: mode === "figma" ? "figma" : String(it.meta.origin ?? "tavily"),
    review_state: "open",
    rule: it.rule,
    reason: it.reason,
    exception: it.exception,
    example: it.example,
    meta: JSON.stringify({ ...it.meta, gap: it.gap, need: it.need, originalSource: mode === "figma" ? "explicit" : "inferred" }),
    changed_by: "Hub",
    change_note: note,
  };
}

export type Action = "confirm" | "wrong" | "edit" | "undo" | "upload";

// One review action = one new row.
export async function applyAction(brandId: string, itemId: string, action: Action, value?: string, by = "Yusuf") {
  const items = await latestItems(brandId);
  const it = items.find((i) => i.item_id === itemId);
  if (!it) throw new Error(`Item ${itemId} not found.`);
  const original = (it.meta.originalSource as ItemRow["source"]) ?? "explicit";
  const next: Item = { ...it };
  if (action === "confirm") {
    next.review_state = "confirmed";
    next.source = "confirmed";
    next.change_note = `${by} confirmed "${it.name}"`;
  } else if (action === "wrong") {
    next.review_state = "wrong";
    next.change_note = `${by} marked "${it.name}" as wrong`;
  } else if (action === "edit") {
    if (!value?.trim()) throw new Error("A new value is needed.");
    next.value = value.trim();
    next.review_state = "confirmed";
    next.source = "confirmed";
    next.change_note = `${by} changed "${it.name}" to "${value.trim().slice(0, 80)}"`;
  } else if (action === "upload") {
    if (!value?.startsWith("data:image/")) throw new Error("Upload an SVG or PNG file.");
    if (value.length > 3_000_000) throw new Error("The file is too big. Max about 2 MB.");
    next.meta = { ...it.meta, dataUrl: value, need: "", gap: false };
    next.value = "Uploaded logo";
    next.review_state = "confirmed";
    next.source = "confirmed";
    next.change_note = `${by} uploaded a logo file`;
  } else {
    next.review_state = "open";
    next.source = original;
    next.change_note = `${by} undid the review of "${it.name}"`;
  }
  await chInsert("brand_items", [{ ...next, meta: JSON.stringify(next.meta), changed_by: by, changed_at: undefined }]);
  return { ...next, changed_at: new Date().toISOString() };
}

// Confirm every item that came straight from Figma and does not need a decision.
export async function confirmAllExplicit(brandId: string, by = "Yusuf") {
  const items = await latestItems(brandId);
  const todo = items.filter((i) => i.review_state === "open" && i.source === "explicit" && !i.meta.gap && !i.meta.need);
  await chInsert(
    "brand_items",
    todo.map((i) => ({
      ...i,
      review_state: "confirmed",
      source: "confirmed",
      meta: JSON.stringify(i.meta),
      changed_by: by,
      change_note: "",
      changed_at: undefined,
    })),
  );
  if (todo.length) {
    await chInsert("brands", [
      { ...(await latestBrand(brandId)), changed_by: by, change_note: `${by} confirmed ${todo.length} items from Figma`, changed_at: undefined },
    ]);
  }
  return todo.length;
}

export async function approveBrand(brandId: string, by = "Yusuf") {
  const b = await latestBrand(brandId);
  if (!b) throw new Error("Brand not found.");
  await chInsert("brands", [{ ...b, status: "approved", changed_by: by, change_note: `${by} approved the brand`, changed_at: undefined }]);
}

// Every brand, with its latest row.
export async function allBrands(): Promise<BrandRow[]> {
  return chQuery<BrandRow>(`SELECT * FROM ${db()}.brands ORDER BY changed_at DESC LIMIT 1 BY brand_id`);
}
