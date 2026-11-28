// Feature: website-mode templates (shared by server and browser).
// T1 LinkedIn banner 1584 x 396: full-bleed brand image, logo top right, tagline bottom
//    right. The left 40% stays clear, because the profile photo covers the bottom left.
// T2 Country launch 1080 x 1350: full-bleed landmark photo, 30% dark overlay, the white
//    logo centred and large, one line below: "has arrived in {country}".
// T3 Event speaker 1080 x 1350: only if time. Real people come from uploads only.
// Every text field can be edited before the image is made.

export type TemplateId = "t1" | "t2" | "t3";

export type TemplateSpec = {
  id: TemplateId;
  name: string;
  size: [number, number];
  ratio: string;
  available: boolean;
  note: string;
};

export const TEMPLATES: TemplateSpec[] = [
  { id: "t1", name: "LinkedIn banner", size: [1584, 396], ratio: "21:9", available: true, note: "Brand image, logo top right, tagline bottom right" },
  { id: "t2", name: "Country launch", size: [1080, 1350], ratio: "4:5", available: true, note: "Landmark photo, white logo, \"has arrived in …\"" },
  { id: "t3", name: "Event speaker", size: [1080, 1350], ratio: "4:5", available: false, note: "Coming next. Speaker photos come from uploads only." },
];

export const LIMITS = { tagline: 60, country: 24 };

export type Fields = { tagline?: string; country?: string };

export type TemplateContext = {
  brandId: string;
  brandName: string;
  approved: boolean;
  colors: { name: string; hex: string }[];
  taglines: string[];
  logo?: string; // data URL or link
  logoItemId?: string;
  ink: string; // darkest brand color, for text on light images
};

export function imagePrompt(t: TemplateId, ctx: TemplateContext, f: Fields): string {
  if (t === "t1") {
    const colors = ctx.colors.map((c) => c.hex).slice(0, 4).join(", ") || "soft neutral tones";
    return `Wide calm abstract image in brand colors ${colors}, soft light, lots of empty space on the left, no text, no logo, no people.`;
  }
  return `Photo of a famous landmark in ${f.country || "France"}, low angle, clear sky, natural daylight, calm, no text, no people in focus.`;
}
