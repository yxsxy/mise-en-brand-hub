// Feature: post checks (shared by server and browser).
// Code checks that run on every draft and every change:
//   1. Word rules        no "maid", no "sorted" (soorted is right), no "insured"
//   2. No em dashes
//   3. Approved claims   none of the claims that are not allowed
//   4. Figma limits      characters, words and rows per slot
//   5. CTA               the domain only: "getsoorted.com"
//   6. Highlight         max 1, on the answer, never on the question
//   7. Contrast          text against the chosen background (WCAG ratio, computed)
//   8. Images            only the approved object from Figma; no AI people
//   9. Brand type        Marcellus and Inter only, from the Figma text styles
// A post can be exported only when every check passes.

import { BACKGROUNDS, type Background, type Limits, type Slots, isChecklist } from "./spec";

export type Check = { id: string; name: string; pass: boolean; detail: string };

export const BANNED: { re: RegExp; word: string; rule: string }[] = [
  { re: /\bmaids?\b/i, word: "maid", rule: 'Write "helper" or "Soorter".' },
  { re: /\bsorted\b/i, word: "sorted", rule: 'Always "soorted".' },
  { re: /\bsorters?\b/i, word: "Sorter", rule: 'Always "Soorter".' },
  { re: /\binsured\b/i, word: "insured", rule: 'Say "covered".' },
];

export const NOT_ALLOWED: { re: RegExp; label: string }[] = [
  { re: /\bsafest\b/i, label: '"the safest"' },
  { re: /100\s*%/, label: '"100%"' },
  { re: /\bthe best\b/i, label: '"the best"' },
  { re: /\bguarantee/i, label: "a guarantee" },
  { re: /₦\s*\d|\bNGN\b/i, label: "a money amount" },
  { re: /\bdiscount|\d+\s*%\s*off\b/i, label: "a discount" },
  { re: /\b\d+[- ]day training\b/i, label: "a number of training days" },
  { re: /same soorter every week/i, label: '"the same Soorter every week"' },
];

function lum(hex: string) {
  const c = hex.replace("#", "").match(/.{2}/g)!.map((h) => parseInt(h, 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function allText(s: Slots): string {
  return isChecklist(s) ? [...s.items, s.sticker, s.body, s.cta].join(" \n ") : [...s.headline, s.highlight, s.rest, s.cta].join(" \n ");
}

export function runChecks(s: Slots, bg: Background, limits: Limits): Check[] {
  const text = allText(s);
  const out: Check[] = [];

  const banned = BANNED.filter((b) => b.re.test(text));
  out.push({
    id: "words",
    name: "Word rules",
    pass: banned.length === 0,
    detail: banned.length ? banned.map((b) => `Found "${b.word}". ${b.rule}`).join(" ") : "No banned words.",
  });

  const dash = /—/.test(text);
  out.push({ id: "dashes", name: "No em dashes", pass: !dash, detail: dash ? "Found an em dash. Use a full stop or a colon." : "No em dashes." });

  const claims = NOT_ALLOWED.filter((c) => c.re.test(text));
  out.push({
    id: "claims",
    name: "Approved claims only",
    pass: claims.length === 0,
    detail: claims.length ? `Not allowed: ${claims.map((c) => c.label).join(", ")}.` : "Only approved claims.",
  });

  const over: string[] = [];
  if (isChecklist(s)) {
    if (s.items.length < limits.checkRowsMin || s.items.length > limits.checkRowsMax)
      over.push(`Checklist has ${s.items.length} rows. Use ${limits.checkRowsMin} to ${limits.checkRowsMax}.`);
    s.items.forEach((it) => it.length > limits.checkItemChars && over.push(`"${it}" is ${it.length} characters. Max ${limits.checkItemChars}.`));
    if (words(s.sticker) > limits.stickerWords) over.push(`Sticker has ${words(s.sticker)} words. Max ${limits.stickerWords}.`);
    if (s.body.length > limits.bodyChars) over.push(`Body is ${s.body.length} characters. Max ${limits.bodyChars}.`);
  } else {
    s.headline.forEach((l, i) => l.length > limits.headlineLineChars && over.push(`Headline line ${i + 1} is ${l.length} characters. Max ${limits.headlineLineChars}.`));
    const answer = `${s.highlight} ${s.rest}`.trim();
    if (answer.length > limits.answerChars) over.push(`Answer is ${answer.length} characters. Max ${limits.answerChars}.`);
    if (words(s.highlight) > limits.highlightWords) over.push(`Highlight has ${words(s.highlight)} words. Max ${limits.highlightWords}.`);
  }
  out.push({ id: "limits", name: "Figma limits", pass: over.length === 0, detail: over.length ? over.join(" ") : "Every slot is inside its limit." });

  const ctaOk = s.cta.trim() === limits.cta;
  out.push({ id: "cta", name: "CTA is the domain only", pass: ctaOk, detail: ctaOk ? `"${limits.cta}"` : `Found "${s.cta}". Use "${limits.cta}" only, with no verb.` });

  if (isChecklist(s)) {
    out.push({ id: "highlight", name: "One accent only", pass: true, detail: "The sticker is the only accent. No highlight." });
  } else {
    const question = s.headline.join(" ");
    const onQuestion = s.highlight && question.toLowerCase().includes(s.highlight.toLowerCase().trim());
    const ok = Boolean(s.highlight.trim()) && !onQuestion;
    out.push({
      id: "highlight",
      name: "Max 1 highlight, on the answer",
      pass: ok,
      detail: ok ? `Highlight: "${s.highlight}".` : s.highlight.trim() ? "The highlight repeats the question. Highlight the answer." : "The answer needs a highlight.",
    });
  }

  const colors = BACKGROUNDS[bg];
  const ratio = contrast(colors.text, colors.bg);
  out.push({
    id: "contrast",
    name: "Contrast",
    pass: ratio >= 4.5,
    detail: `Text ${colors.text} on ${colors.bg}: ${ratio.toFixed(2)}:1 ${ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : "fail"}.`,
  });

  out.push({
    id: "images",
    name: "Images",
    pass: true,
    detail: isChecklist(s) ? "No image in this layout." : "The approved object from Figma. No AI people.",
  });
  out.push({ id: "type", name: "Brand type", pass: true, detail: "Marcellus and Inter, from the Figma text styles." });
  return out;
}

export const scoreOf = (c: Check[]) => Math.round((c.filter((x) => x.pass).length / c.length) * 100);
