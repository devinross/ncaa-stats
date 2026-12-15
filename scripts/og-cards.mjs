// ---------------------------------------------------------------------------
// Per-page social cards: the 1200x630 image Messages, Slack, X and the rest
// unfurl when someone shares a link to a team, a player or a tool page.
//
// Drawn as SVG and rasterised with resvg (a prebuilt native addon — no
// browser), so it runs inside `npm run build` on Vercel and the cards carry the
// same nightly numbers as the pages they describe. scripts/prerender.mjs calls
// renderCard once per page and writes the PNG next to the HTML.
//
// Same template as the NBA site's cards (and the Highlight Factory hub's link
// previews): white ground, a tile on the left — the team badge, or the brand
// mark for league pages — then a gray eyebrow, the name in JetBrains Mono, and
// the numbers under it. The badge is the site's TeamBadge: the team's color
// washed down a disc with the school's logo on it (public/logos/<id>.svg).
// ---------------------------------------------------------------------------

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

export const CARD_W = 1200;
export const CARD_H = 630;

const GRAY = "#7E7E7E";
const MONO = "JetBrains Mono";
const SANS = "Inter";
// Every JetBrains Mono glyph advances 0.6em. Inter is proportional; 0.56em is
// a little over its average for the digits, capitals and punctuation the
// eyebrow and labels carry, so fitting by it errs on the side of room.
const MONO_ADVANCE = 0.6;
const SANS_ADVANCE = 0.56;

const FONT_FILES = [
  "JetBrainsMono-Regular.ttf",
  "JetBrainsMono-SemiBold.ttf",
  "Inter-Regular.otf",
  "Inter-Medium.otf",
].map((f) => resolve(here, "fonts", f));

// The mark's artwork, lifted from the SVG the favicon is built from so the two
// can't drift.
const markSvg = readFileSync(resolve(root, "public/brand/mark.svg"), "utf8");
const MARK_PATH = /<path[^>]*\sd="([^"]+)"/.exec(markSvg)[1];
const BRAND_CORAL = "#DB6A59";

// The school's logo as a data URI, read once per team.
const logoCache = new Map();
function logoHref(team) {
  if (!team || !team.logo) return null;
  if (!logoCache.has(team.id)) {
    let href = null;
    try {
      href = `data:image/svg+xml;base64,${readFileSync(resolve(root, "public/logos", `${team.id}.svg`)).toString("base64")}`;
    } catch (_) {
      console.warn(`og-cards: no logo file for ${team.id} — drawing the abbreviation instead.`);
    }
    logoCache.set(team.id, href);
  }
  return logoCache.get(team.id);
}

// src/TeamBadge.jsx's wash: one school color, saturated, from full strength at
// the top to a lighter tint at the bottom. (Copied rather than imported: that
// file is JSX.)
const OPACITY = 0.72, SATURATION = 1.35, MIN_BRIGHTNESS = 0.55;
function teamWashStops(team) {
  const base = (team && team.color) || "#3A1136";
  return [wash(base, 1), wash(base, 0.55)];
}
function wash(hex, alphaScale) {
  const raw = String(hex).replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const n = parseInt(full, 16) || 0;
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = Math.min((max ? d / max : 0) * SATURATION, 1), v = Math.max(max, MIN_BRIGHTNESS);
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (q) => Math.round((q + m) * 255);
  return `rgba(${to(rr)}, ${to(gg)}, ${to(bb)}, ${(OPACITY * alphaScale).toFixed(3)})`;
}

// The hub's Row: a 300px tile, 48px gap, 96px side padding.
const PAD = 96;
const TILE = 300;
const TEXT_X = PAD + TILE + 48;
const TEXT_W = CARD_W - PAD - TEXT_X;

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The largest size, up to `max`, at which `text` fits in `width`. */
function fitSize(text, width, max, advance = MONO_ADVANCE) {
  return Math.floor(Math.min(max, width / Math.max([...String(text)].length * advance, 1)));
}

/** Greedy word wrap for the mono face; null if a single word can't fit. */
function wrap(text, maxChars) {
  const lines = [];
  for (const word of String(text).split(/\s+/)) {
    if (word.length > maxChars) return null;
    const last = lines.at(-1);
    if (last && last.length + 1 + word.length <= maxChars) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The title at the hub's 70px, stepping down until it wraps into two lines. */
function titleLines(title) {
  for (const size of [70, 62, 54, 48, 42]) {
    const lines = wrap(title, Math.floor(TEXT_W / (size * MONO_ADVANCE)));
    if (lines && lines.length <= 2) return { size, lines };
  }
  return { size: 42, lines: [title] };
}

// ---- tiles -----------------------------------------------------------------

/**
 * TeamBadge: the team's wash down a disc, the logo centered at 0.64 of the
 * diameter with a thin white outline (src/TeamBadge.jsx's proportions).
 */
function badgeSvg(team, size) {
  const [top, bottom] = teamWashStops(team);
  const x = 0, y = 0;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const href = logoHref(team);
  const glyph = size * 0.64;
  const center = href
    ? `<image x="${cx - glyph / 2}" y="${cy - glyph / 2}" width="${glyph}" height="${glyph}" href="${href}" filter="url(#outline)"/>`
    : `<text x="${cx}" y="${cy + size * 0.1}" text-anchor="middle" font-family="${SANS}" font-weight="500" font-size="${size * 0.28}">${esc(team.abbr || "")}</text>`;
  return `
  <defs>
    <linearGradient id="badge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${top}"/>
      <stop offset="1" stop-color="${bottom}"/>
    </linearGradient>
    <filter id="outline" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="0" stdDeviation="1.6" flood-color="#FFFFFF" flood-opacity="1"/>
      <feDropShadow dx="0" dy="0" stdDeviation="1.6" flood-color="#FFFFFF" flood-opacity="1"/>
    </filter>
  </defs>
  <circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="#FFFFFF"/>
  <circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="url(#badge)"/>
  ${center}`;
}

// The badge is the slow part of a card (the logo's white outline is a blur),
// and it's the same on every card for a team — so each team's is rasterised
// once and placed on its cards as a PNG.
const badgeCache = new Map();
function badge(team, x, y, size) {
  const key = `${team.id}|${size}`;
  if (!badgeCache.has(key)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${badgeSvg(team, size)}</svg>`;
    const png = new Resvg(svg, { fitTo: { mode: "original" }, font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: SANS } })
      .render()
      .asPng();
    badgeCache.set(key, `data:image/png;base64,${png.toString("base64")}`);
  }
  return `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${badgeCache.get(key)}"/>`;
}

/** The brand mark, filling the tile the way the badge does. */
function mark(x, y, size) {
  const scale = (size * 0.8) / 28;
  const w = 27 * scale;
  const h = 28 * scale;
  return `
  <g transform="translate(${(x + (size - w) / 2).toFixed(1)}, ${(y + (size - h) / 2).toFixed(1)}) scale(${scale.toFixed(3)})">
    <path d="${MARK_PATH}" fill="#000000" fill-rule="evenodd" transform="translate(0.4, 0.5)"/>
    <circle cx="15.4" cy="12.5" r="5" fill="${BRAND_CORAL}"/>
  </g>`;
}

// ---- card ------------------------------------------------------------------

/**
 * The card's SVG.
 *   eyebrow   small gray line above the title ("#2 · Guard · Thunder")
 *   title     the name, in mono; wraps to two lines
 *   detail    one gray line under the title, or
 *   stats     up to four {value, label} pairs under the title
 *   team      draws its badge as the tile; without it, the brand mark
 */
export function cardSvg({ eyebrow, title, detail, stats, team }) {
  const t = titleLines(title);
  const lead = t.size * 1.15;
  const eyebrowSize = eyebrow ? Math.min(30, fitSize(eyebrow, TEXT_W, 30, SANS_ADVANCE)) : 0;
  const detailSize = detail ? Math.min(42, fitSize(detail, TEXT_W, 42, SANS_ADVANCE)) : 0;
  const statsH = stats?.length ? 24 + 52 + 34 : 0;

  // Stack the block and center it on the tile, as the hub's flex row does.
  const blockH =
    (eyebrow ? eyebrowSize * 1.2 + 12 : 0) + lead * t.lines.length + (detail ? 12 + detailSize * 1.2 : 0) + statsH;
  let y = (CARD_H - blockH) / 2;
  const parts = [];

  if (eyebrow) {
    parts.push(
      `<text x="${TEXT_X}" y="${(y + eyebrowSize * 0.95).toFixed(1)}" font-family="${SANS}" font-size="${eyebrowSize}" fill="${GRAY}">${esc(eyebrow)}</text>`
    );
    y += eyebrowSize * 1.2 + 12;
  }
  t.lines.forEach((line, i) => {
    parts.push(
      `<text x="${TEXT_X}" y="${(y + lead * i + t.size * 0.88).toFixed(1)}" font-family="${MONO}" font-size="${t.size}">${esc(line)}</text>`
    );
  });
  y += lead * t.lines.length;

  if (detail) {
    y += 12;
    parts.push(
      `<text x="${TEXT_X}" y="${(y + detailSize * 0.95).toFixed(1)}" font-family="${SANS}" font-size="${detailSize}" fill="${GRAY}">${esc(detail)}</text>`
    );
  }

  if (stats?.length) {
    y += 24;
    const w = TEXT_W / stats.length;
    // One size for the row, set by the longest value, so the numbers line up.
    const valueSize = Math.min(...stats.map((s) => fitSize(s.value, w - 32, 48)));
    stats.forEach((s, i) => {
      const x = TEXT_X + w * i;
      const labelSize = Math.min(22, fitSize(s.label, w - 12, 22, SANS_ADVANCE));
      parts.push(
        `<text x="${x}" y="${(y + 44).toFixed(1)}" font-family="${MONO}" font-size="${valueSize}" font-weight="600">${esc(s.value)}</text>`,
        `<text x="${x}" y="${(y + 52 + 28).toFixed(1)}" font-family="${SANS}" font-size="${labelSize}" font-weight="500" fill="${GRAY}">${esc(s.label)}</text>`
      );
    });
  }

  const tileY = (CARD_H - TILE) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}" fill="#000000">
  <rect width="100%" height="100%" fill="#FFFFFF"/>
  ${team ? badge(team, PAD, tileY, TILE) : mark(PAD, tileY, TILE)}
  ${parts.join("\n  ")}
</svg>`;
}

/** The card as a PNG buffer. */
export function renderCard(spec) {
  const resvg = new Resvg(cardSvg(spec), {
    fitTo: { mode: "original" },
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: MONO },
  });
  return resvg.render().asPng();
}
