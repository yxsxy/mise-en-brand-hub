// Feature: speaker photo edit (POST /api/templates/photo { dataUrl }).
// Gemini edits an uploaded photo: the background becomes plain white and the person black
// and white. Gemini never makes a person; it only edits the upload. The browser then turns
// the white background transparent. The photo is not stored anywhere, and the log keeps
// only the prompt.
import { generateImage } from "@/lib/gemini";
import { PHOTO_EDIT_PROMPT } from "@/lib/templates/spec";
import { fail, json } from "@/lib/api/respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_DATA_URL = 3_000_000; // about 2.2 MB of image. The browser shrinks photos first.

export async function POST(req: Request) {
  try {
    const { dataUrl } = (await req.json()) as { dataUrl?: string };
    if (!dataUrl || !/^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)) return json({ ok: false, error: "Upload a PNG, JPG or WebP photo." }, 400);
    if (dataUrl.length > MAX_DATA_URL) return json({ ok: false, error: "The photo is too large." }, 413);
    const out = await generateImage({ feature: "template_t3_photo", prompt: PHOTO_EDIT_PROMPT, image: dataUrl, aspectRatio: "4:5" });
    return json({ ok: true, image: out.dataUrl, model: out.model });
  } catch (err) {
    return fail(err);
  }
}
