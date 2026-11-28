// Feature: Studio spec (shared by server and browser).
// The layouts, slots, limits and backgrounds the Studio can use. Limits come from the
// Figma component descriptions (read in Review). The defaults below are the values in
// the getSoorted file on 28 Nov 2026, used only if a description has no number.

export type LayoutId = "layout/checklist" | "layout/object";
export type Background = "Base" | "Raised" | "Ink";

export type ChecklistSlots = { items: string[]; sticker: string; body: string; cta: string };
export type ObjectSlots = { headline: [string, string]; highlight: string; rest: string; cta: string };
export type Slots = ChecklistSlots | ObjectSlots;

export type Limits = {
  checkItemChars: number;
  checkRowsMin: number;
  checkRowsMax: number;
  stickerWords: number;
  bodyChars: number;
  headlineLineChars: number;
  answerChars: number;
  highlightWords: number;
  cta: string;
};

export const DEFAULT_LIMITS: Limits = {
  checkItemChars: 14,
  checkRowsMin: 2,
  checkRowsMax: 4,
  stickerWords: 4,
  bodyChars: 90,
  headlineLineChars: 20,
  answerChars: 44,
  highlightWords: 4,
  cta: "getsoorted.com",
};

export const BACKGROUNDS: Record<Background, { bg: string; text: string; hint: string }> = {
  Base: { bg: "#FBFAF9", text: "#092F2F", hint: "Most posts" },
  Raised: { bg: "#F6F5EF", text: "#092F2F", hint: "Calm variety" },
  Ink: { bg: "#092F2F", text: "#FBFAF9", hint: "Strong statements" },
};

export const LAYOUT_LABEL: Record<string, string> = {
  "layout/checklist": "C · Checklist",
  "layout/object": "A · Object",
  "layout/type": "D · Type poster",
};

export type Format = {
  pillar: string;
  layout: string;
  available: boolean;
  reason: string;
  example: string;
};

export type StudioContext = {
  mode: string;
  brandId: string;
  brandName: string;
  approved: boolean;
  formats: Format[];
  backgrounds: Background[];
  limits: Limits;
  assets: { logo?: string; logoReversed?: string; object?: string };
};

export function isChecklist(s: Slots): s is ChecklistSlots {
  return Array.isArray((s as ChecklistSlots).items);
}
