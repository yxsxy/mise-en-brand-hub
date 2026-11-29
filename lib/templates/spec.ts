// Feature: website-mode templates (shared by server and browser).
// T1 LinkedIn banner 1584 x 396: full-bleed brand image, logo top right, tagline bottom
//    right. The left 40% stays clear, because the profile photo covers the bottom left.
// T2 Country launch 1080 x 1350: full-bleed landmark photo, 30% dark overlay, the white
//    logo centred and large, one line below: "has arrived in {country}".
// T3 Event speaker 1080 x 1350: light background; top bar with logo left, date and time in
//    the middle, venue right; event name and session title (max 3 lines); speaker names and
//    roles; a brand-color gradient block at the bottom with black-and-white cut-out portraits.
//    Speaker photos come from uploads only. Gemini only edits them (background off, black and
//    white). It never makes a person. The photos stay in the browser and are never saved.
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
  { id: "t3", name: "Event speaker", size: [1080, 1350], ratio: "4:5", available: true, note: "Session card with uploaded speaker photos" },
];

export const LIMITS = { tagline: 60, country: 24, event: 32, date: 24, time: 16, venue: 32, title: 72, name: 28, role: 36 };

export type Speaker = { name: string; role: string };

export type Fields = {
  tagline?: string;
  country?: string;
  event?: string;
  date?: string;
  time?: string;
  venue?: string;
  title?: string;
  speakers?: Speaker[];
};

export const MAX_SPEAKERS = 2;

// Prompt for the speaker photo edit. Gemini edits the uploaded photo. It never makes a person.
export const PHOTO_EDIT_PROMPT =
  "Edit this photo. Keep the person exactly as they are: the same face, features, expression, hair, clothes and pose. " +
  "Remove the background completely and replace it with plain pure white (#FFFFFF). " +
  "Convert the person to black and white with natural contrast. " +
  "Frame the head and shoulders, centred, with the face large in the frame, with both shoulders fully inside the image and plain white space on the left, right and above the head. " +
  "Do not add, remove or change anything else. No text.";

export type TemplateContext = {
  brandId: string;
  brandName: string;
  approved: boolean;
  colors: { name: string; hex: string }[];
  taglines: string[];
  logo?: string; // data URL or link
  logoItemId?: string;
  ink: string; // darkest brand color, for text on light images
  paper: string; // lightest brand color, the T3 background
  accent: string; // brand accent, the T3 gradient block
};

export function imagePrompt(t: TemplateId, ctx: TemplateContext, f: Fields): string {
  if (t === "t1") {
    const colors = ctx.colors.map((c) => c.hex).slice(0, 4).join(", ") || "soft neutral tones";
    return `Wide calm abstract image in brand colors ${colors}, soft light, lots of empty space on the left, no text, no logo, no people.`;
  }
  return `Photo of a famous landmark in ${f.country || "France"}, low angle, clear sky, natural daylight, calm, no text, no people in focus.`;
}
