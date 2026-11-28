// Feature: import a brand (POST /api/import { source }).
// A Figma link: read the file, save new and changed items to ClickHouse, return the brand id.
// If Figma fails, the last good read from the cache is used and the answer says "cached".
// A website link: Tavily, the HTML and CSS, and Gemini draft the brand (lib/website/read.ts).

import { readFigmaBrand, figmaKeyFromUrl, type ReadResult } from "@/lib/figma/read";
import { readWebsiteBrand } from "@/lib/website/read";
import { saveImport } from "@/lib/db/brand";
import { setCurrentBrand } from "@/lib/current-brand";
import { chInsert, chQuery, clickhouseDatabase } from "@/lib/clickhouse";
import { readEnv } from "@/lib/env";
import { messageOf } from "@/lib/http";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { source = "" } = (await req.json().catch(() => ({}))) as { source?: string };
    const isFigma = /figma\.com/.test(source) || source === "";
    if (!isFigma) {
      let url: URL;
      try {
        url = new URL(/^https?:\/\//.test(source) ? source : `https://${source}`);
      } catch {
        return json({ ok: false, error: "This is not a website link." }, 400);
      }
      const cacheKey = `web:${url.host}`;
      let result: ReadResult;
      let cached = false;
      try {
        result = await readWebsiteBrand(url.toString());
        await chInsert("cache", [{ cache_key: cacheKey, value: JSON.stringify(result) }]);
      } catch (err) {
        const rows = await chQuery<{ value: string }>(
          `SELECT value FROM ${clickhouseDatabase()}.cache WHERE cache_key = {k:String} ORDER BY created_at DESC LIMIT 1`,
          { k: cacheKey },
        );
        if (!rows[0]) throw new Error(`${messageOf(err)} (and no cached copy yet)`);
        result = JSON.parse(rows[0].value) as ReadResult;
        cached = true;
      }
      const saved = await saveImport(result, url.toString(), "website");
      await setCurrentBrand(saved.brandId);
      return json({ ok: true, cached, brandName: result.brandName, mode: "website", ...saved });
    }
    const fileKey = figmaKeyFromUrl(source) ?? readEnv("FIGMA_FILE_KEY");
    if (!fileKey) return json({ ok: false, error: "This is not a Figma file link." }, 400);

    const cacheKey = `figma:${fileKey}`;
    let result: ReadResult;
    let cached = false;
    try {
      result = await readFigmaBrand(fileKey);
      await chInsert("cache", [{ cache_key: cacheKey, value: JSON.stringify(result) }]);
    } catch (err) {
      const rows = await chQuery<{ value: string }>(
        `SELECT value FROM ${clickhouseDatabase()}.cache WHERE cache_key = {k:String} ORDER BY created_at DESC LIMIT 1`,
        { k: cacheKey },
      );
      if (!rows[0]) throw new Error(`${messageOf(err)} (and no cached copy yet)`);
      result = JSON.parse(rows[0].value) as ReadResult;
      cached = true;
    }

    const saved = await saveImport(result, source || `https://www.figma.com/design/${fileKey}`, "figma");
    await setCurrentBrand(saved.brandId);
    const counts: Record<string, number> = {};
    for (const it of result.items) counts[it.category] = (counts[it.category] ?? 0) + 1;
    return json({ ok: true, cached, brandName: result.brandName, file: result.fileName, ...saved, counts });
  } catch (err) {
    return fail(err);
  }
}
