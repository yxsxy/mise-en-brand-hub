"use client";
// Feature: template renderers (website mode), drawn at full size for the PNG export.
// T1 LinkedIn banner 1584 x 396: image full bleed, logo top right, tagline bottom right,
//    left 40% clear. A soft light fade on the right keeps the tagline readable.
// T2 Country launch 1080 x 1350: image full bleed, 30% dark overlay, white logo centred
//    and large (CSS filter brightness(0) invert(1)), "has arrived in {country}" below.
// T3 Event speaker 1080 x 1350: light brand background; top bar (logo, date and time, venue);
//    event name, session title (max 3 lines), speaker names and roles; a brand gradient block
//    at the bottom with the black-and-white cut-out portraits standing on it.
import { forwardRef } from "react";
import type { Fields, TemplateId } from "@/lib/templates/spec";

const FONT = '"Inter Post", Inter, sans-serif';

type Props = {
  template: TemplateId;
  fields: Fields;
  image?: string;
  logo?: string;
  ink: string;
  brandName: string;
  paper?: string;
  accent?: string;
  photos?: (string | undefined)[];
};

// Mix a hex color with white. k = 0 keeps the color, k = 1 gives white.
function tint(hex: string, k: number) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (255 - c) * k));
  return `rgb(${ch.join(",")})`;
}

export const TemplateArt = forwardRef<HTMLDivElement, Props>(function TemplateArt(props, ref) {
  const { template, fields, image, logo, ink, brandName } = props;
  if (template === "t3") return <SpeakerArt ref={ref} {...props} />;
  if (template === "t1") {
    return (
      <div ref={ref} style={{ width: 1584, height: 396, position: "relative", overflow: "hidden", flexShrink: 0, background: "#EEF0F3" }}>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        )}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to left, rgba(255,255,255,.72), rgba(255,255,255,0) 55%)" }} />
        <div style={{ position: "absolute", top: 48, right: 64, height: 56, display: "flex", alignItems: "center" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={brandName} style={{ height: 48, width: "auto" }} />
          ) : (
            <span style={{ font: `600 36px ${FONT}`, color: ink }}>{brandName}</span>
          )}
        </div>
        <p style={{ position: "absolute", right: 64, bottom: 56, margin: 0, maxWidth: 1584 * 0.55, textAlign: "right", font: `600 46px/1.15 ${FONT}`, letterSpacing: "-0.02em", color: ink }}>
          {fields.tagline}
        </p>
      </div>
    );
  }
  return (
    <div ref={ref} style={{ width: 1080, height: 1350, position: "relative", overflow: "hidden", flexShrink: 0, background: "#1A1A1A" }}>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      )}
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.30)" }} />
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 40, padding: 96 }}>
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt={brandName} style={{ width: 640, height: "auto", filter: "brightness(0) invert(1)" }} />
        ) : (
          <span style={{ font: `700 120px ${FONT}`, color: "#fff" }}>{brandName}</span>
        )}
        <p style={{ margin: 0, font: `500 56px/1.2 ${FONT}`, color: "#fff", textAlign: "center", letterSpacing: "-0.01em" }}>has arrived in {fields.country}</p>
      </div>
    </div>
  );
});

const SpeakerArt = forwardRef<HTMLDivElement, Props>(function SpeakerArt({ fields, logo, ink, brandName, paper = "#F5F5F5", accent = "#0099FF", photos = [] }, ref) {
  const speakers = fields.speakers ?? [];
  const two = speakers.length > 1;
  const meta = { font: `500 24px/1.2 ${FONT}`, color: ink, opacity: 0.72 } as const;
  return (
    <div ref={ref} style={{ width: 1080, height: 1350, position: "relative", overflow: "hidden", flexShrink: 0, background: paper }}>
      <div style={{ position: "absolute", top: 56, left: 64, right: 64, height: 44, display: "flex", alignItems: "center" }}>
        <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={brandName} style={{ height: 36, width: "auto" }} />
          ) : (
            <span style={{ font: `600 30px ${FONT}`, color: ink }}>{brandName}</span>
          )}
        </div>
        <span style={{ ...meta, flex: 1, textAlign: "center" }}>{[fields.date, fields.time].filter(Boolean).join(" · ")}</span>
        <span style={{ ...meta, flex: 1, textAlign: "right" }}>{fields.venue}</span>
      </div>

      <div style={{ position: "absolute", top: 196, left: 64, right: 64, display: "flex", flexDirection: "column", gap: 28 }}>
        <span style={{ font: `600 24px/1 ${FONT}`, color: accent, letterSpacing: "0.08em", textTransform: "uppercase" }}>{fields.event}</span>
        <h1
          style={{
            margin: 0,
            font: `600 82px/1.04 ${FONT}`,
            letterSpacing: "-0.035em",
            color: ink,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {/* Non-breaking hyphens keep words like "AI-native" on one line. */}
          {(fields.title ?? "").replace(/-/g, "\u2011")}
        </h1>
        <div style={{ display: "flex", gap: 56, marginTop: 8 }}>
          {speakers.map((s, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ font: `600 32px/1.15 ${FONT}`, color: ink, letterSpacing: "-0.01em" }}>{s.name}</span>
              <span style={{ ...meta }}>{s.role}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ position: "absolute", left: 48, right: 48, bottom: 48, height: 500, borderRadius: 36, background: `linear-gradient(160deg, ${tint(accent, 0.62)} 0%, ${accent} 75%)` }} />
      {/* Portraits stand on the block. Same height for each speaker, the heads rise above the
          block, and two speakers overlap a little, like people standing together. */}
      <div
        style={{
          position: "absolute",
          left: 48,
          right: 48,
          bottom: 48,
          height: 700,
          borderRadius: "0 0 36px 36px",
          overflow: "hidden",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
        }}
      >
        {speakers.map((s, i) =>
          photos[i] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={photos[i]}
              alt={s.name}
              style={{
                height: two ? 620 : 660,
                width: "auto",
                maxWidth: two ? 560 : 820,
                objectFit: "contain",
                objectPosition: "bottom",
                filter: "grayscale(1) contrast(1.06)",
                display: "block",
                marginLeft: two && i > 0 ? -72 : 0,
                position: "relative",
                zIndex: speakers.length - i,
              }}
            />
          ) : (
            <div key={i} style={{ width: two ? 380 : 460, height: 460, margin: "0 12px 40px", borderRadius: 32, border: "4px dashed rgba(255,255,255,.7)", display: "grid", placeItems: "center", font: `500 28px ${FONT}`, color: "#fff" }}>
              Upload a photo
            </div>
          ),
        )}
      </div>
    </div>
  );
});
