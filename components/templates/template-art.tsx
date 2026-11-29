"use client";
// Feature: template renderers (website mode), drawn at full size for the PNG export.
// T1 LinkedIn banner 1584 x 396: image full bleed, logo top right, tagline bottom right,
//    left 40% clear. A soft light fade on the right keeps the tagline readable.
// T2 Country launch 1080 x 1350: image full bleed, 30% dark overlay, white logo centred
//    and large (CSS filter brightness(0) invert(1)), "has arrived in {country}" below.
// T3 Event speaker 1080 x 1350: follows the reference flyers in the Figma file (Section 1).
//    Logo with 2 small meta columns (date and time; event and venue), a large light headline,
//    one "Name, Role" line per speaker, a square block of soft grainy brand-color clouds,
//    and large black-and-white cut-out portraits whose heads rise above the block.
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

// Grain for the color block (an SVG noise tile, no image file and no package).
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

// T3 follows the pattern of the reference flyers (Figma, Section 1): small stacked meta
// columns next to the logo, a large light headline, one plain line per speaker, and a
// square color block with soft grainy clouds. The portraits are large and their heads rise
// well above the block. One speaker stands right of centre; two stand side by side.
const SpeakerArt = forwardRef<HTMLDivElement, Props>(function SpeakerArt({ fields, logo, ink, brandName, paper = "#F5F5F5", accent = "#0099FF", photos = [] }, ref) {
  const speakers = fields.speakers ?? [];
  const two = speakers.length > 1;
  const M = 44; // outer margin
  const meta = { font: `400 23px/1.28 ${FONT}`, color: ink, margin: 0 } as const;
  const clouds = [
    `radial-gradient(60% 75% at 30% 62%, ${accent} 0%, transparent 70%)`,
    `radial-gradient(45% 60% at 78% 40%, ${tint(accent, 0.25)} 0%, transparent 72%)`,
    `radial-gradient(55% 70% at 88% 92%, ${accent} 0%, transparent 70%)`,
    `linear-gradient(120deg, ${tint(accent, 0.78)} 0%, ${tint(accent, 0.55)} 100%)`,
  ].join(", ");
  return (
    <div ref={ref} style={{ width: 1080, height: 1350, position: "relative", overflow: "hidden", flexShrink: 0, background: paper }}>
      <div style={{ position: "absolute", top: 52, left: M, right: M, display: "flex", alignItems: "flex-start" }}>
        <div style={{ width: 335, height: 56, display: "flex", alignItems: "center" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={brandName} style={{ height: 44, width: "auto", maxWidth: 300 }} />
          ) : (
            <span style={{ font: `600 40px ${FONT}`, color: ink }}>{brandName}</span>
          )}
        </div>
        <div style={{ width: 340 }}>
          <p style={meta}>{fields.date}</p>
          <p style={meta}>{fields.time}</p>
        </div>
        <div style={{ flex: 1 }}>
          <p style={meta}>{fields.event}</p>
          <p style={meta}>{fields.venue}</p>
        </div>
      </div>

      <div style={{ position: "absolute", top: 236, left: M, right: M }}>
        <h1
          style={{
            margin: 0,
            maxWidth: 960,
            font: `400 84px/1.04 ${FONT}`,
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
        <div style={{ marginTop: 34, display: "flex", flexDirection: "column" }}>
          {speakers.map((s, i) => (
            <p key={i} style={{ margin: 0, font: `400 36px/1.3 ${FONT}`, letterSpacing: "-0.015em", color: ink }}>
              {[s.name, s.role].filter(Boolean).join(", ")}
              {two && i === 0 ? " &" : ""}
            </p>
          ))}
        </div>
      </div>

      <div style={{ position: "absolute", left: M, right: M, top: 815, bottom: M, background: clouds }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: GRAIN, opacity: 0.35, mixBlendMode: "soft-light" }} />
      </div>

      {/* Portraits stand on the bottom edge of the block; the heads rise above it. */}
      <div
        style={{
          position: "absolute",
          left: M,
          right: M,
          bottom: M,
          height: 860,
          overflow: "hidden",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: two ? "stretch" : "flex-end",
        }}
      >
        {speakers.map((s, i) =>
          photos[i] ? (
            two ? (
              // Two speakers: each fills half the block, so cut shoulders meet the edges.
              <div key={i} style={{ flex: "0 0 50%", height: 660, overflow: "hidden" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photos[i]} alt={s.name} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top", filter: "grayscale(1) contrast(1.06)", display: "block" }} />
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={photos[i]} alt={s.name} style={{ height: 780, width: "auto", maxWidth: 720, objectFit: "contain", objectPosition: "bottom right", filter: "grayscale(1) contrast(1.06)", display: "block" }} />
            )
          ) : (
            <div key={i} style={{ width: two ? 400 : 480, height: 420, margin: "0 auto 40px", border: "4px dashed rgba(255,255,255,.75)", display: "grid", placeItems: "center", font: `500 28px ${FONT}`, color: "#fff" }}>
              Upload a photo
            </div>
          ),
        )}
      </div>
    </div>
  );
});
