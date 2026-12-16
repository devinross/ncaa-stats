// ---------------------------------------------------------------------------
// URL scheme. Same shape as the NBA site, with the league (men / women) first:
//
//   /                                   men's league page (same as /men)
//   /men                                men's league page, current season
//   /men/team/duke                      a team's Team tab
//   /men/team/duke/cooper-flagg         a player's Players tab
//   /women/team/south-carolina          …and the same for women's
//   /men/2025-26/team/duke              a past season, when it's been fetched
//   /men/draft                          draft prospects (current season only)
//
// Imported by the browser app and scripts/fetch-data.mjs, so it stays free of
// browser globals.
// ---------------------------------------------------------------------------

import { GENDERS, seasonLabel, parseSeasonLabel } from "./league.js";

/** "Saint Mary's (CA)" -> "saint-marys-ca"; "Nikolić" -> "nikolic". */
export function slugify(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Team URLs use ncaa.com's own slug, which is also the team's id here. */
export const teamSlug = (team) => team.id;

/** Slugs for a roster, aligned to its indices; repeats get a numeric suffix. */
export function rosterSlugs(roster = []) {
  const seen = new Map();
  return roster.map((p) => {
    const base = slugify(p.name) || "player";
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}

export function buildPath({ gender, season, currentSeason, team, player, view }) {
  if (view === "draft") return `/${gender}/draft`;
  const prefix = `/${gender}${Number(season) === Number(currentSeason) ? "" : `/${seasonLabel(season)}`}`;
  if (!team) return prefix;
  const base = `${prefix}/team/${teamSlug(team)}`;
  return player ? `${base}/${player}` : base;
}

/** pathname -> { gender, season, view, teamSlug, playerSlug }. Pure string work. */
export function parsePath(pathname, { seasonsFor = () => [], currentSeason } = {}) {
  const parts = String(pathname || "/").split("/").filter(Boolean);
  const gender = GENDERS[parts[0]] ? parts.shift() : "men";
  if (parts[0] === "draft") return { gender, season: currentSeason, view: "draft", teamSlug: null, playerSlug: null };
  let season = currentSeason;
  const leading = parts.length ? parseSeasonLabel(parts[0]) : null;
  if (leading != null) {
    parts.shift();
    if (seasonsFor(gender).includes(leading)) season = leading;
  }
  if (parts[0] !== "team" || !parts[1]) return { gender, season, view: null, teamSlug: null, playerSlug: null };
  return { gender, season, view: null, teamSlug: parts[1], playerSlug: parts[2] || null };
}
