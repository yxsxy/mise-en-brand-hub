// Feature: suggest a fix (POST /api/suggest { brandId, itemId }).
// Runs when a person marks an item as wrong, or opens a gap. Gemini writes one short
// suggestion that follows the brand's confirmed word rules. The person can edit it.
import { latestItems } from "@/lib/db/brand";
import { generateText } from "@/lib/gemini";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { brandId, itemId } = (await req.json()) as { brandId?: string; itemId?: string };
    if (!brandId || !itemId) return json({ ok: false, error: "brandId and itemId are needed." }, 400);
    const items = await latestItems(brandId);
    const item = items.find((i) => i.item_id === itemId);
    if (!item) return json({ ok: false, error: "Item not found." }, 404);
    const rules = items
      .filter((i) => i.category === "voice" || i.category === "claims")
      .map((i) => `- ${i.name}: ${i.value}${i.reason ? ` (reason: ${i.reason})` : ""}`)
      .join("\n");
    const { text, fallback } = await generateText({
      feature: "suggest_fix",
      strict: true,
      system:
        "You help a brand team fix one item in their brand system. Write in plain, simple English. Short sentences. No em dashes. No buzzwords. Follow the brand rules exactly. Answer with the suggested value only, no explanation, max 240 characters.",
      prompt: `Brand: ${brandId}\nCategory: ${item.category}\nItem: ${item.name}\nCurrent value: ${item.value}\nGuidance from the brand file: ${String(item.meta.need || item.example || "")}\n\nBrand rules:\n${rules}\n\nSuggest a better value for this item.`,
    });
    return json({ ok: true, suggestion: text.trim().replace(/^"|"$/g, ""), fallback });
  } catch (err) {
    return fail(err);
  }
}
