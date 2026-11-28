// Feature: make a template image (POST /api/templates/image { template, fields }).
// 1. Gemini makes the image with the prompt from the template spec and the brand colors.
// 2. Gemini reviews the image: people in focus? text or logos? (no AI people rule)
// The image goes back to the browser only. The log keeps the prompt, never the image.
import { generateImage, reviewImage } from "@/lib/gemini";
import { templateContext } from "@/lib/templates/context";
import { imagePrompt, TEMPLATES, type Fields, type TemplateId } from "@/lib/templates/spec";
import type { ImageReview } from "@/lib/templates/checks";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { template, fields } = (await req.json()) as { template?: TemplateId; fields?: Fields };
    const spec = TEMPLATES.find((t) => t.id === template && t.available);
    if (!spec) return json({ ok: false, error: "This template is not available." }, 400);
    const ctx = await templateContext();
    if (!ctx) return json({ ok: false, error: "No brand yet." }, 400);
    const prompt = imagePrompt(spec.id, ctx, fields ?? {});
    const image = await generateImage({ feature: `template_${spec.id}`, prompt, aspectRatio: spec.ratio });
    let review: ImageReview;
    try {
      review = await reviewImage<ImageReview>({
        feature: `template_${spec.id}_review`,
        dataUrl: image.dataUrl,
        question:
          'Review this image for a brand template. Answer JSON only: {"people": true if any person or face is in focus, "text": true if the image contains words, letters or a logo, "note": "one short sentence"}',
      });
    } catch (e) {
      review = { people: false, text: false, note: `Review failed: ${e instanceof Error ? e.message : String(e)}` };
    }
    return json({ ok: true, image: image.dataUrl, model: image.model, prompt, review });
  } catch (err) {
    return fail(err);
  }
}
