import React, { useState } from "react";
import { C } from "./palette";

// A team's mark: its color washed down a disc, with the mascot emoji on it —
// the same recipe as the NBA site's TeamBadge (and the iOS app's). ncaa.com
// gives one color per school, so the wash runs from that color into a lighter
// tint of itself rather than into a second team color.

const OPACITY = 0.72;
const SATURATION = 1.35;
const MIN_BRIGHTNESS = 0.55;

/** The badge's top and bottom color stops, for drawing the disc in SVG. */
export function teamWash(team) {
  const base = (team && team.color) || C.BRAND;
  return [wash(base, 1), wash(base, 0.55)];
}

export function teamGradient(team) {
  const [top, bottom] = teamWash(team);
  return `linear-gradient(180deg, ${top}, ${bottom})`;
}

/** The team's color as a readable accent on white (chart bars, rules). */
export function teamInk(team) {
  const base = (team && team.color) || C.BRAND;
  const { r, g, b } = hexToRgb(base);
  const [h, s, v] = rgbToHsv(r, g, b);
  // Very light colors (gold, white) don't read on a white page.
  const c = hsvToRgb(h, Math.max(s, 0.35), Math.min(v, 0.75));
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

/**
 * The team-color disc, with the school's logo on it when the fetcher downloaded
 * one (team.logo) and the mascot emoji otherwise — a school without a logo, a
 * non-D1 opponent, or a logo that fails to load. Logos often use the same color
 * as the disc, so they get a thin white outline to stay readable on it.
 */
export default function TeamBadge({ team, size = 50, style }) {
  const [broken, setBroken] = useState(false);
  const logo = team && team.logo && !broken;
  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "50%",
        background: team ? teamGradient(team) : C.PANEL_2,
        display: "grid",
        placeItems: "center",
        fontSize: size * 0.52,
        lineHeight: 1,
        ...style,
      }}
    >
      {logo ? (
        <img
          src={`/logos/${team.id}.svg`}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          style={{
            width: "64%",
            height: "64%",
            objectFit: "contain",
            display: "block",
            filter: "drop-shadow(0 0 0.6px #fff) drop-shadow(0 0 0.6px #fff)",
          }}
        />
      ) : team ? (
        team.emoji || "🏀"
      ) : (
        "🏀"
      )}
    </div>
  );
}

function wash(hex, alphaScale) {
  const { r, g, b } = hexToRgb(hex);
  const [h, s, v] = rgbToHsv(r, g, b);
  const stop = hsvToRgb(h, Math.min(s * SATURATION, 1), Math.max(v, MIN_BRIGHTNESS));
  return `rgba(${stop.r}, ${stop.g}, ${stop.b}, ${OPACITY * alphaScale})`;
}

function hexToRgb(hex) {
  const raw = String(hex).replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const n = parseInt(full, 16) || 0;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsv(r, g, b) {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}
