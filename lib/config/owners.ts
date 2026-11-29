// Feature: governance (who owns what). Every brand area has an owner and a place where the
// owner is pinged. Today the Hub shows the Slack message as a preview. Next: send it with
// the Slack API, and write every rule change to a Notion brand changelog.
export type Area = "formats" | "rules" | "claims" | "visual";

export const OWNERS: { area: Area; label: string; owner: string; slack: string; covers: string }[] = [
  { area: "formats", label: "Formats and templates", owner: "Product designer", slack: "#design-requests", covers: "Missing templates, 10/10 examples, layouts" },
  { area: "rules", label: "Voice and word rules", owner: "Brand designer", slack: "#brand", covers: "Voice, word rules, do and don't pairs" },
  { area: "claims", label: "Claims", owner: "Marketing lead", slack: "#marketing", covers: "Allowed and not allowed claims" },
  { area: "visual", label: "Colors, type, logo", owner: "Brand designer", slack: "#brand", covers: "Colors, fonts, logos, imagery" },
];

export const ownerFor = (area: Area) => OWNERS.find((o) => o.area === area)!;
