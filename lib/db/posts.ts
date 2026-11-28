// Feature: post store (read side). Recent requests and check runs from ClickHouse.
// Same rule as everywhere: the latest row per request wins.
import { chQuery, clickhouseDatabase } from "../clickhouse";

const db = () => clickhouseDatabase();

export type RecentPost = { request_id: string; title: string; status: string; layout: string; pillar: string; score: number; changed_at: string; slots: string; variant: string };

export async function recentPosts(brandId: string, limit = 12): Promise<RecentPost[]> {
  return chQuery<RecentPost>(
    `SELECT r.request_id AS request_id, r.title AS title, r.status AS status, r.layout AS layout, r.pillar AS pillar,
            r.slots AS slots, r.variant AS variant, r.changed_at AS changed_at, ifNull(c.score, 0) AS score
     FROM (SELECT * FROM ${db()}.requests WHERE brand_id = {b:String} ORDER BY changed_at DESC LIMIT 1 BY request_id) AS r
     LEFT JOIN (SELECT request_id, argMax(score, created_at) AS score FROM ${db()}.check_runs WHERE brand_id = {b:String} GROUP BY request_id) AS c
     ON r.request_id = c.request_id
     ORDER BY r.changed_at DESC LIMIT {n:UInt32}`,
    { b: brandId, n: limit },
  );
}

export type Run = { output_id: string; request_id: string; created_at: string; score: number; failed: string[]; total: number };

export async function checkRuns(brandId: string, limit = 50): Promise<Run[]> {
  return chQuery<Run>(
    `SELECT output_id, any(request_id) AS request_id, min(created_at) AS created_at, any(score) AS score,
            groupArrayIf(check_name, passed = 0) AS failed, count() AS total
     FROM ${db()}.check_runs WHERE brand_id = {b:String}
     GROUP BY output_id ORDER BY created_at DESC LIMIT {n:UInt32}`,
    { b: brandId, n: limit },
  );
}
