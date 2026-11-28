"use client";
// Feature: template renderers (website mode), drawn at full size for the PNG export.
// T1 LinkedIn banner 1584 x 396: image full bleed, logo top right, tagline bottom right,
//    left 40% clear. A soft light fade on the right keeps the tagline readable.
// T2 Country launch 1080 x 1350: image full bleed, 30% dark overlay, white logo centred
//    and large (CSS filter brightness(0) invert(1)), "has arrived in {country}" below.
import { forwardRef } from "react";
import type { Fields, TemplateId } from "@/lib/templates/spec";

const FONT = '"Inter Post", Inter, sans-serif';

type Props = { template: TemplateId; fields: Fields; image?: string; logo?: string; ink: string; brandName: string };

export const TemplateArt = forwardRef<HTMLDivElement, Props>(function TemplateArt({ template, fields, image, logo, ink, brandName }, ref) {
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
