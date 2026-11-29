// Feature: template checks (shared by server and browser).
//   1. Text limits       every field is filled and inside its limit
//   2. Brand name        the brand name is spelled as the brand writes it
//   3. No em dashes
//   4. Logo              a confirmed or uploaded brand logo is used
//   T1 and T2 (Gemini makes the image):
//   5. No AI people      Gemini reviewed the image: no people in focus
//   6. No text in image  Gemini reviewed the image: no words or fake logos
//   T3 (speaker photos):
//   5. Real photos only  every speaker has an uploaded photo. No AI people.
//   6. Photo style       every photo is a black-and-white cut-out
//   7. Layout rule       T1 keeps the left 40% clear; T2 uses the 30% overlay for white text;
//                        T3 keeps the session title to 3 lines
import { LIMITS, type Fields, type TemplateId } from "./spec";

export type Check = { id: string; name: string; pass: boolean; detail: string };
export type ImageReview = { people: boolean; text: boolean; note: string };
export type PhotoState = { uploaded: boolean; cutout: boolean };

type Opts = { brandName: string; hasLogo: boolean; review?: ImageReview | null; photos?: PhotoState[] };

// The text fields of a template, with their limits. Used for the limit check and the counters.
export function textFields(t: TemplateId, f: Fields): { label: string; value: string; max: number }[] {
  if (t === "t1") return [{ label: "Tagline", value: f.tagline ?? "", max: LIMITS.tagline }];
  if (t === "t2") return [{ label: "Country", value: f.country ?? "", max: LIMITS.country }];
  const out = [
    { label: "Event", value: f.event ?? "", max: LIMITS.event },
    { label: "Date", value: f.date ?? "", max: LIMITS.date },
    { label: "Time", value: f.time ?? "", max: LIMITS.time },
    { label: "Venue", value: f.venue ?? "", max: LIMITS.venue },
    { label: "Session title", value: f.title ?? "", max: LIMITS.title },
  ];
  (f.speakers ?? []).forEach((s, i) => {
    out.push({ label: `Speaker ${i + 1} name`, value: s.name, max: LIMITS.name });
    out.push({ label: `Speaker ${i + 1} role`, value: s.role, max: LIMITS.role });
  });
  return out;
}

export function runTemplateChecks(t: TemplateId, f: Fields, opts: Opts): Check[] {
  const out: Check[] = [];
  const fields = textFields(t, f);
  const text = t === "t2" ? `has arrived in ${f.country ?? ""}` : fields.map((x) => x.value).join(" ");
  const empty = fields.filter((x) => !x.value.trim());
  const over = fields.filter((x) => x.value.length > x.max);
  out.push({
    id: "limits",
    name: "Text limits",
    pass: !empty.length && !over.length,
    detail: empty.length
      ? `${empty.map((x) => x.label).join(", ")}: empty.`
      : over.length
        ? over.map((x) => `${x.label} is ${x.value.length} characters. Max ${x.max}.`).join(" ")
        : "Every field is inside its limit.",
  });
  const wrongName = new RegExp(opts.brandName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const misspelled = (text.match(wrongName) ?? []).some((m) => m !== opts.brandName);
  out.push({ id: "name", name: "Brand name", pass: !misspelled, detail: misspelled ? `Write "${opts.brandName}" exactly.` : `"${opts.brandName}" is spelled right or not used.` });
  out.push({ id: "dashes", name: "No em dashes", pass: !/—/.test(text), detail: /—/.test(text) ? "Found an em dash." : "No em dashes." });
  out.push({ id: "logo", name: "Brand logo", pass: opts.hasLogo, detail: opts.hasLogo ? "The confirmed logo is used." : "No logo yet. Upload it in Review." });

  if (t === "t3") {
    const photos = opts.photos ?? [];
    const n = (f.speakers ?? []).length;
    const missing = n - photos.filter((p) => p.uploaded).length;
    out.push({
      id: "people",
      name: "Real photos only",
      pass: n > 0 && missing === 0,
      detail: n === 0 ? "Add a speaker." : missing ? `Upload a photo for ${missing === 1 ? "1 speaker" : `${missing} speakers`}. Speakers come from uploads, never AI.` : "Every speaker photo is an upload. No AI people.",
    });
    const styled = photos.filter((p) => p.uploaded && p.cutout).length;
    out.push({
      id: "photostyle",
      name: "Photo style",
      pass: n > 0 && styled === n,
      detail: styled === n && n > 0 ? "Black-and-white cut-outs, background removed." : "Each photo needs the black-and-white cut-out. Upload it again or tap Retry.",
    });
    const titleLong = (f.title ?? "").length > LIMITS.title;
    out.push({ id: "layout", name: "Layout rule", pass: !titleLong, detail: titleLong ? "The session title runs past 3 lines." : "Session title fits in 3 lines. Light background, brand gradient block." });
    return out;
  }

  if (!opts.review) {
    out.push({ id: "people", name: "No AI people", pass: false, detail: "Make the image first. Gemini then reviews it." });
    out.push({ id: "imgtext", name: "No text in the image", pass: false, detail: "Make the image first." });
  } else {
    out.push({ id: "people", name: "No AI people", pass: !opts.review.people, detail: opts.review.people ? `Gemini found people: ${opts.review.note}` : "Gemini found no people in focus." });
    out.push({ id: "imgtext", name: "No text in the image", pass: !opts.review.text, detail: opts.review.text ? `Gemini found text or a logo: ${opts.review.note}` : "No words or fake logos in the image." });
  }
  out.push({
    id: "layout",
    name: "Layout rule",
    pass: true,
    detail: t === "t1" ? "The left 40% stays clear for the profile photo." : "White logo and text sit on a 30% dark overlay.",
  });
  return out;
}

export const scoreOf = (c: Check[]) => Math.round((c.filter((x) => x.pass).length / c.length) * 100);
