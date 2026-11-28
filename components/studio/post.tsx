"use client";
// Feature: post renderer. Draws the two getSoorted layouts at full size (1080 x 1350),
// to the spec of the Figma components (read on 28 Nov 2026):
//   layout/checklist (C): padding 72. Logo top left (240 x 80). Checklist card (radius 24,
//     2px #DAE7E7 border, padding 64/64/96/64, gap 32) with turquoise check circles and
//     Marcellus 64 items. Amber sticker (Inter Semi Bold 40, radius 12, rotated -3deg) on the
//     bottom edge of the card. Footer: body (Inter 30, line 140%) and CTA (Inter Semi Bold 28).
//   layout/object (A): logo centred. Headline Marcellus 88 (line 105%, 2 lines). Cut-out
//     object 720 x 720 with a soft shadow. Answer line: highlight (#FFE9C7, radius 6) + rest,
//     Inter Medium 36. CTA centred.
// Backgrounds come from the post/frame variants: Base, Raised, Ink.
// The renderer is plain HTML, so html-to-image can export it as a PNG.

import { forwardRef } from "react";
import { BACKGROUNDS, type Background, type ChecklistSlots, type ObjectSlots, type Slots, isChecklist } from "@/lib/studio/spec";

const INK = "#092F2F";
const INTER = '"Inter Post", Inter, sans-serif';

type Props = { slots: Slots; background: Background; logo?: string; logoReversed?: string; object?: string };

export const Post = forwardRef<HTMLDivElement, Props>(function Post({ slots, background, logo, logoReversed, object }, ref) {
  const c = BACKGROUNDS[background];
  const logoSrc = background === "Ink" ? logoReversed : logo;
  return (
    <div
      ref={ref}
      style={{ width: 1080, height: 1350, flexShrink: 0, background: c.bg, color: c.text, padding: 72, boxSizing: "border-box", display: "flex", flexDirection: "column", position: "relative", overflow: "hidden" }}
    >
      {isChecklist(slots) ? <Checklist s={slots} text={c.text} logo={logoSrc} /> : <ObjectLayout s={slots} text={c.text} logo={logoSrc} object={object} />}
    </div>
  );
});

function Logo({ src, center }: { src?: string; center?: boolean }) {
  return (
    <div style={{ width: 240, height: 80, alignSelf: center ? "center" : "flex-start", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="getsoorted" crossOrigin="anonymous" style={{ width: 188, height: "auto" }} />
      ) : (
        <span style={{ font: `400 40px Marcellus, serif` }}>getsoorted</span>
      )}
    </div>
  );
}

function Check() {
  return (
    <span style={{ width: 64, height: 64, borderRadius: 999, background: "#2BC6C7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
        <path d="M8 18.5l7 7 13-14" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function Checklist({ s, text, logo }: { s: ChecklistSlots; text: string; logo?: string }) {
  return (
    <>
      <Logo src={logo} />
      <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
        <div
          style={{ position: "relative", width: 936, background: "#FBFAF9", border: "2px solid #DAE7E7", borderRadius: 24, padding: "64px 64px 96px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 32 }}
        >
          {s.items.map((it, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <Check />
              <span style={{ font: `400 64px/110% Marcellus, serif`, letterSpacing: "-0.005em", color: INK, whiteSpace: "nowrap" }}>{it}</span>
            </div>
          ))}
          {s.sticker && (
            <div
              style={{ position: "absolute", right: 40, bottom: -42, transform: "rotate(-3deg)", background: "#FFE9C7", border: "2px solid #FFB343", borderRadius: 12, padding: "16px 24px", font: `600 40px ${INTER}`, color: INK, whiteSpace: "nowrap" }}
            >
              {s.sticker}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24, flexShrink: 0 }}>
        <p style={{ margin: 0, font: `400 30px/140% ${INTER}`, color: text }}>{s.body}</p>
        <p style={{ margin: 0, font: `600 28px/120% ${INTER}`, color: text }}>{s.cta}</p>
      </div>
    </>
  );
}

function ObjectLayout({ s, text, logo, object }: { s: ObjectSlots; text: string; logo?: string; object?: string }) {
  return (
    <>
      <Logo src={logo} center />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 48, paddingTop: 35 }}>
        <h2 style={{ margin: 0, width: 936, textAlign: "center", font: `400 88px/105% Marcellus, serif`, letterSpacing: "-0.01em", color: text }}>
          {s.headline[0]}
          <br />
          {s.headline[1]}
        </h2>
        <div style={{ position: "relative", width: 720, height: 720, flexShrink: 0 }}>
          <div style={{ position: "absolute", left: 80, top: 676, width: 560, height: 44, borderRadius: "50%", background: "rgba(61,51,41,.10)" }} />
          {object ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={object} alt="" crossOrigin="anonymous" style={{ position: "absolute", inset: 0, width: 720, height: 720, objectFit: "contain" }} />
          ) : null}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, font: `500 36px/130% ${INTER}`, color: text }}>
          <span style={{ background: "#FFE9C7", color: INK, borderRadius: 6, padding: "4px 8px" }}>{s.highlight}</span>
          <span>{s.rest}</span>
        </div>
        <p style={{ margin: 0, font: `600 28px/120% ${INTER}`, color: text }}>{s.cta}</p>
      </div>
    </>
  );
}
