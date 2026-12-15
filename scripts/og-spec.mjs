// ---------------------------------------------------------------------------
// What goes on a page's share card, from the same data files the page reads.
//
// Shared by scripts/prerender.mjs, which puts each card's URL in the page's
// og:image tag (versioned by a hash of this spec, so a card's URL changes
// exactly when its numbers do), and by api/og.js, which draws the card the
// first time that URL is requested. Both build the spec here, so the card a
// link unfurls to always matches the hash on the page.
//
// Cards are drawn on demand rather than at build time because there are
// ~10,700 of them and the site redeploys nightly: as static files they'd be
// ~570 MB per deploy.
// ---------------------------------------------------------------------------

import { createHash } from "node:crypto";
import { GENDERS, seasonLabel } from "../src/league.js";
import { positionLabel, SITE_URL } from "../src/pageMeta.js";

const f1 = (n) => (n == null ? "—" : Number(n).toFixed(1));
const signed = (n) => (n == null ? "—" : `${n > 0 ? "+" : ""}${Number(n).toFixed(1)}`);
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const lastWord = (name) => String(name).trim().split(/\s+/).at(-1);

/**
 * The card for one page.
 *   gender, season, archive   which league page set
 *   league                    that season's league.json
 *   team, player              the team (league.json entry) and roster entry, if any
 */
export function cardSpec({ gender, season, archive, league, team, player }) {
  const G = GENDERS[gender];
  // Only what the card draws from the team, so the spec (and its hash) don't
  // churn on fields the card never shows.
  const badgeTeam = team && { id: team.id, color: team.color, logo: !!team.logo, abbr: team.abbr };

  if (player && team) {
    const role = positionLabel(player.pos);
    return {
      team: badgeTeam,
      eyebrow: [player.num != null && `#${player.num}`, role && role[0].toUpperCase() + role.slice(1), `${team.name} ${team.mascot}`]
        .filter(Boolean).join(" · "),
      title: player.name,
      ...(player.gp
        ? { stats: [
            { value: f1(player.pts), label: "PPG" },
            { value: f1(player.reb), label: "RPG" },
            { value: f1(player.ast), label: "APG" },
            { value: player.ts != null ? `${(player.ts * 100).toFixed(1)}%` : "—", label: "TS%" },
          ] }
        : { detail: `No ${seasonLabel(season)} games yet` }),
    };
  }

  if (team) {
    const r = team.ranks || {};
    return {
      team: badgeTeam,
      eyebrow: [`${seasonLabel(season)} ${G.long}`, team.ap && `No. ${team.ap} AP`, team.conf].filter(Boolean).join(" · "),
      title: `${team.name} ${team.mascot}`,
      ...(team.gp
        ? { stats: [
            { value: `${team.w}–${team.l}`, label: "Record" },
            { value: signed(team.adjEM), label: "Adj. margin" },
            ...(r.adjEM ? [{ value: ordinal(r.adjEM), label: "D1 rank" }] : []),
          ] }
        : { detail: `No ${seasonLabel(season)} games yet` }),
    };
  }

  const byId = new Map(league.teams.map((t) => [t.id, t]));
  const top = league.teams.find((t) => t.ranks && t.ranks.adjEM === 1);
  const apOne = (league.ap || []).find((x) => x.rank === 1 && x.id && byId.get(x.id));
  const pts = (league.leaders || []).find((b) => b.key === "pts");
  const scorer = pts && pts.rows && pts.rows[0];
  const stats = [];
  if (top) stats.push({ value: `${top.abbr} ${signed(top.adjEM)}`, label: "Top rated" });
  if (apOne) stats.push({ value: byId.get(apOne.id).abbr, label: "AP No. 1" });
  if (scorer) stats.push({ value: f1(scorer.value), label: `PPG, ${lastWord(scorer.name)}` });
  return {
    eyebrow: archive ? `${seasonLabel(season)} season · final` : `${seasonLabel(season)} season · updated nightly`,
    title: `NCAA ${G.long}`,
    ...(stats.length ? { stats } : { detail: "D1 ratings, lineups & leaders" }),
  };
}

/** "/" -> "/og/home.png", "/men/team/duke" -> "/og/men/team/duke.png". */
export const ogImagePath = (path) => `/og${path === "/" ? "/home" : path}.png`;

/** The inverse: "home" -> "/", "men/team/duke" -> "/men/team/duke". */
export const pagePathOf = (ogPath) => {
  const p = String(ogPath || "").replace(/^\/+|\.png$/g, "");
  return p === "home" || p === "" ? "/" : `/${p}`;
};

/** The card's absolute URL, versioned by what's on it. */
export function ogImageUrl(path, spec) {
  const v = createHash("sha256").update(JSON.stringify(spec)).digest("hex").slice(0, 10);
  return `${SITE_URL}${ogImagePath(path)}?v=${v}`;
}
