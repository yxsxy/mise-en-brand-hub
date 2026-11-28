// Feature: shared types and labels for brand data in the browser.

export type Item = {
  brand_id: string;
  item_id: string;
  category: string;
  name: string;
  value: string;
  source: "explicit" | "inferred" | "confirmed";
  origin: string;
  review_state: "open" | "confirmed" | "wrong" | "edited";
  rule: string;
  reason: string;
  exception: string;
  example: string;
  meta: Record<string, unknown>;
  changed_by: string;
  change_note: string;
  changed_at: string;
};

export type BrandData = {
  brand: { brand_id: string; name: string; mode: string; source_url: string; status: "draft" | "approved"; changed_at: string };
  items: Item[];
  history: { changed_at: string; changed_by: string; change_note: string; name: string }[];
};

export const CATEGORY_LABEL: Record<string, string> = {
  all: "All",
  story: "Story",
  logo: "Logo",
  colors: "Colors",
  typography: "Typography",
  voice: "Voice",
  claims: "Claims",
  imagery: "Imagery",
  components: "Components",
  examples: "Examples",
};
