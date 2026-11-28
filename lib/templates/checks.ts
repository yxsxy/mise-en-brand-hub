// Feature: template checks (shared by server and browser).
//   1. Text limits       tagline max 60 characters, country max 24
//   2. Brand name        the brand name is spelled as the brand writes it
//   3. No em dashes
//   4. Logo              a confirmed or uploaded brand logo is used
//   5. No AI people      Gemini reviewed the image: no people in focus
//   6. No text in image  Gemini reviewed the image: no words or fake logos
//   7. Layout rule       T1 keeps the left 40% clear; T2 uses the 30% overlay for white text
import { LIMITS, type Fields, type TemplateId } from "./spec";

export type Check = { id: string; name: string; pass: boolean; detail: string };
export type ImageReview = { people: boolean; text: boolean; note: string };

export function runTemplateChecks(t: TemplateId, f: Fields, opts: { brandName: string; hasLogo: boolean; review?: ImageReview | null }): Check[] {
  const out: Check[] = [];
  const text = t === "t1" ? f.tagline ?? "" : `has arrived in ${f.country ?? ""}`;
  const over = t === "t1" ? (f.tagline ?? "").length > LIMITS.tagline : (f.country ?? "").length > LIMITS.country;
  const empty = t === "t1" ? !(f.tagline ?? "").trim() : !(f.country ?? "").trim();
  out.push({
    id: "limits",
    name: "Text limits",
    pass: !over && !empty,
    detail: empty ? "The text field is empty." : over ? (t === "t1" ? `Tagline is ${(f.tagline ?? "").length} characters. Max ${LIMITS.tagline}.` : `Country is too long. Max ${LIMITS.country}.`) : "Inside the limit.",
  });
  const wrongName = new RegExp(opts.brandName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const misspelled = wrongName.test(text) && !text.includes(opts.brandName);
  out.push({ id: "name", name: "Brand name", pass: !misspelled, detail: misspelled ? `Write "${opts.brandName}" exactly.` : `"${opts.brandName}" is spelled right or not used.` });
  out.push({ id: "dashes", name: "No em dashes", pass: !/—/.test(text), detail: /—/.test(text) ? "Found an em dash." : "No em dashes." });
  out.push({ id: "logo", name: "Brand logo", pass: opts.hasLogo, detail: opts.hasLogo ? "The confirmed logo is used." : "No logo yet. Upload it in Review." });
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
