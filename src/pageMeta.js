// ---------------------------------------------------------------------------
// The <title>, description and canonical URL for every route, in one place.
//
// Imported by scripts/prerender.mjs (to write them into each prerendered HTML
// file) and by src/App.jsx (to update them during client-side navigation), so
// the page Google indexed and the page a visitor is looking at always agree.
// Node-safe: applyHead is the only thing that touches the DOM, and nothing in
// Node calls it.
// ---------------------------------------------------------------------------

import { SITE } from "./config.js";
import { GENDERS, seasonLabel } from "./league.js";

export const SITE_URL = SITE.url;

const POSITIONS = { G: "guard", F: "forward", C: "center" };

/** "G" -> "guard", "" -> null. Only the first listed position is used. */
export function positionLabel(pos) {
  const key = String(pos || "").trim().toUpperCase().charAt(0);
  return POSITIONS[key] || null;
}

/**
 * The canonical path for a route. "/" and "/men" are the same page (the men's
 * league page), so both point at "/".
 */
export const canonicalPath = (path) => (path === "/men" ? "/" : path || "/");

/**
 * Metadata for one route.
 *   { gender, season, archive, team, player, path }
 * `team` is a league.json team, `player` a roster entry, `archive` marks a
 * finished season. Titles stay near 60 characters and descriptions near 155
 * so neither gets cut off in search results.
 */
export function pageMeta({ gender = "men", season, archive = false, team, player, view, path = "/" }) {
  const G = GENDERS[gender] || GENDERS.men;
  const canonical = SITE_URL + canonicalPath(path);
  const yr = season ? `${seasonLabel(season)} ` : "";
  const wbb = gender === "women";

  if (view === "draft") {
    const draft = `${season ? Number(season) + 1 : ""} ${wbb ? "WNBA" : "NBA"} Draft`.trim();
    return {
      canonical,
      title: `${draft} Prospects — College Stats | NCAA ${G.label} Basketball`,
      description:
        `The top ${draft} prospects and their ${yr}college stats: ` +
        `points, rebounds, assists and shooting for every player on the watch list, updated nightly.`,
      ogTitle: `${draft} prospects — ${yr}college stats`,
    };
  }

  if (player && team) {
    const role = positionLabel(player.pos);
    return {
      canonical,
      title: `${player.name} ${yr}Stats & Game Log | ${team.name}${wbb ? " WBB" : ""}`,
      description:
        `${player.name} ${yr}stats — ${team.name} ${team.mascot || ""} ${G.label.toLowerCase()} basketball` +
        `${role ? ` ${role}` : ""}. Game log, points, rebounds and assists per game, shooting splits and on/off impact.`,
      ogTitle: `${player.name} — ${yr}${team.name} ${G.label} Basketball stats`,
    };
  }

  if (team) {
    return {
      canonical,
      title: `${team.name} ${G.label} Basketball ${yr}Stats & Ratings`,
      description:
        `${team.name} ${team.mascot || ""} ${yr}${G.label.toLowerCase()} basketball stats: adjusted offensive and ` +
        `defensive ratings, four factors, shot profile, lineups, on/off impact and every player's game log.`,
      ogTitle: `${team.name} ${G.label} Basketball — ${yr}stats`,
    };
  }

  if (archive && season) {
    return {
      canonical,
      title: `${seasonLabel(season)} NCAA ${G.label} Basketball Ratings & Stats`,
      description:
        `The ${seasonLabel(season)} NCAA ${G.label.toLowerCase()} Division I season: adjusted team ratings, ` +
        `conference standings, the AP Top 25, league leaders and every team and player.`,
      ogTitle: `${seasonLabel(season)} NCAA ${G.long} — ratings and stats`,
    };
  }

  return {
    canonical,
    title: `NCAA ${G.label} Basketball Stats & Ratings — D1 | Highlight Factory`,
    description:
      `${G.label} college basketball analytics for all of Division I: adjusted offensive and defensive ` +
      `ratings, four factors, today's games, the AP Top 25 and leaders. Updated nightly.`,
    ogTitle: `NCAA ${G.long} — D1 ratings, scores and leaders`,
  };
}

/** Browser-only: point the live document at `meta` after a client-side nav. */
export function applyHead(meta) {
  if (typeof document === "undefined") return;
  document.title = meta.title;
  const set = (selector, attr, value) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  };
  set('meta[name="description"]', "content", meta.description);
  set('link[rel="canonical"]', "href", meta.canonical);
  set('meta[property="og:url"]', "content", meta.canonical);
  set('meta[property="og:title"]', "content", meta.ogTitle);
  set('meta[property="og:description"]', "content", meta.description);
}
