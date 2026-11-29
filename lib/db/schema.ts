// Feature: ClickHouse tables.
import { gapsSql } from "./gaps";
import { agentCallsSql } from "./agent-calls";
// The data model fits a 2-person startup and a large company: one brand has many
// items, and every item keeps its full history.
//
// Rule: never UPDATE. Every change (a review action, an edit, a new check run) is a
// new row with changed_at. To read the current state, take the latest row per id:
//
//   SELECT * FROM mise.brand_items
//   WHERE brand_id = 'getsoorted'
//   ORDER BY changed_at DESC
//   LIMIT 1 BY item_id
//
// The old rows are the history that the Brand page shows ("who changed what, and why").

export function schemaStatements(db: string): { name: string; sql: string }[] {
  return [
    { name: "database", sql: `CREATE DATABASE IF NOT EXISTS ${db}` },
    {
      name: "brands",
      sql: `CREATE TABLE IF NOT EXISTS ${db}.brands (
  brand_id     String,
  name         String,
  mode         LowCardinality(String),   -- figma | website
  source_url   String,
  status       LowCardinality(String),   -- draft | approved
  changed_by   String,
  change_note  String,
  changed_at   DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, changed_at)`,
    },
    {
      name: "brand_items",
      sql: `CREATE TABLE IF NOT EXISTS ${db}.brand_items (
  brand_id      String,
  item_id       String,
  category      LowCardinality(String),  -- logo | colors | typography | voice | claims | components | examples | imagery
  name          String,
  value         String,
  source        LowCardinality(String),  -- explicit | inferred | confirmed
  origin        LowCardinality(String),  -- figma | tavily | css | gemini | upload | person
  review_state  LowCardinality(String),  -- open | confirmed | wrong | edited
  rule          String,
  reason        String,
  exception     String,
  example       String,
  meta          String,                  -- JSON: hex, limits, node id, variants, ...
  changed_by    String,
  change_note   String,
  changed_at    DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, item_id, changed_at)`,
    },
    {
      name: "requests",
      sql: `CREATE TABLE IF NOT EXISTS ${db}.requests (
  request_id   String,
  brand_id     String,
  format       LowCardinality(String),   -- instagram_post | linkedin_banner | country_launch | event_speaker
  layout       LowCardinality(String),   -- layout/checklist | layout/object | layout/type | t1 | t2 | t3
  variant      String,                   -- JSON: background, headline size, ...
  pillar       String,
  title        String,
  slots        String,                   -- JSON: the text and image slots
  status       LowCardinality(String),   -- draft | ready | exported
  changed_by   String,
  changed_at   DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, request_id, changed_at)`,
    },
    {
      name: "outputs",
      sql: `CREATE TABLE IF NOT EXISTS ${db}.outputs (
  output_id    String,
  request_id   String,
  brand_id     String,
  format       LowCardinality(String),
  width        UInt16,
  height       UInt16,
  slots        String,
  image_ref    String,
  created_at   DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, request_id, created_at)`,
    },
    {
      name: "check_runs",
      sql: `CREATE TABLE IF NOT EXISTS ${db}.check_runs (
  run_id       String,
  output_id    String,
  request_id   String,
  brand_id     String,
  check_name   LowCardinality(String),
  passed       UInt8,
  detail       String,
  score        UInt8,
  created_at   DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, request_id, created_at)`,
    },
    {
      name: "model_calls",
      sql: `CREATE TABLE IF NOT EXISTS ${db}.model_calls (
  call_id      String,
  feature      LowCardinality(String),
  model        LowCardinality(String),
  prompt       String,
  settings     String,
  output       String,                   -- text only, never image data
  status       LowCardinality(String),   -- ok | error | fallback
  error        String,
  latency_ms   UInt32,
  created_at   DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (feature, created_at)`,
    },
    {
      name: "compare_runs",
      sql: compareRunsSql(db),
    },
    {
      name: "gaps",
      sql: gapsSql(db),
    },
    {
      name: "agent_calls",
      sql: agentCallsSql(db),
    },
    {
      name: "cache",
      sql: `CREATE TABLE IF NOT EXISTS ${db}.cache (
  cache_key    String,                   -- for example "figma:<file_key>" or "tavily:<url>"
  value        String,                   -- JSON of the last good result
  created_at   DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (cache_key, created_at)`,
    },
  ];
}

// "Without / With" test on the Quality page: one row per post. side = without | with.
// Kept apart from check_runs, so the test does not change the normal quality numbers.
export function compareRunsSql(db: string) {
  return `CREATE TABLE IF NOT EXISTS ${db}.compare_runs (
  compare_id   String,
  brand_id     String,
  request      String,
  side         LowCardinality(String),
  idx          UInt8,
  slots        String,
  checks       String,
  passed       UInt8,
  total        UInt8,
  score        UInt8,
  error        String,
  created_at   DateTime64(3, 'UTC') DEFAULT now64(3)
) ENGINE = MergeTree ORDER BY (brand_id, created_at)`;
}
