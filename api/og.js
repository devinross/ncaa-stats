// ---------------------------------------------------------------------------
// GET /og/<page path>.png  (rewritten here by vercel.json as /api/og?p=…)
//
// Draws a page's 1200x630 share card on first request; Vercel's CDN keeps it
// after that. The prerendered page's og:image carries ?v=<hash of the card's
// contents> (scripts/og-spec.mjs), so new numbers mean a new URL and a fresh
// card, and an unchanged card is never redrawn.
//
// Reads the deployment's own data files (bundled via vercel.json's
// includeFiles) and only draws cards for pages that exist: anything else is a
// 404, so the endpoint can't be used to print arbitrary text on a card.
// ---------------------------------------------------------------------------

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GENDERS } from "../src/league.js";
import { parsePath, buildPath } from "../src/routes.js";
import { renderCard } from "../scripts/og-cards.mjs";
import { cardSpec, pagePathOf } from "../scripts/og-spec.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(root, "public/data");

// Warm invocations reuse what they've read.
const cache = new Map();
function readJson(rel) {
  if (!cache.has(rel)) {
    const file = resolve(dataDir, rel);
    cache.set(rel, existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
  }
  return cache.get(rel);
}

/** The page behind an og path, or null if there's no such page. */
export function resolvePage(ogPath) {
  const path = pagePathOf(ogPath);
  const index = readJson("index.json");
  if (!index) return null;
  const currentSeason = index.currentSeason;
  const seasonsFor = (g) => ((index.genders[g] && index.genders[g].seasons) || []).map((s) => s.season);
  const route = parsePath(path, { seasonsFor, currentSeason });
  if (!GENDERS[route.gender]) return null;

  const league = readJson(`${route.gender}/${route.season}/league.json`);
  if (!league) return null;
  const team = route.teamSlug ? league.teams.find((t) => t.id === route.teamSlug) : null;
  if (route.teamSlug && !team) return null;
  let player = null;
  if (route.playerSlug) {
    const bundle = readJson(`${route.gender}/${route.season}/teams/${team.id}.json`);
    player = bundle && (bundle.roster || []).find((p) => p.slug === route.playerSlug);
    if (!player) return null;
  }
  // parsePath is forgiving (an unknown season falls back to the current one);
  // only the page's own path, or "/", may draw its card.
  const own = buildPath({ gender: route.gender, season: route.season, currentSeason, team, player: player && player.slug });
  if (path !== own && !(path === "/" && !team)) return null;

  const archive = Number(route.season) !== Number(currentSeason);
  return cardSpec({ gender: route.gender, season: route.season, archive, league, team, player });
}

export default function handler(req, res) {
  const p = new URL(req.url, "http://localhost").searchParams.get("p");
  let spec;
  try {
    spec = resolvePage(p);
  } catch (err) {
    console.error(`og: ${p}: ${err.message}`);
    spec = null;
  }
  if (!spec) {
    res.statusCode = 404;
    res.setHeader("Cache-Control", "public, max-age=300");
    res.end("Not found");
    return;
  }
  const png = renderCard(spec);
  res.statusCode = 200;
  res.setHeader("Content-Type", "image/png");
  // The URL is versioned by the card's contents, so it can be cached hard.
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400");
  res.end(png);
}
