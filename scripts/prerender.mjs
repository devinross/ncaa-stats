// ---------------------------------------------------------------------------
// Prerender: one HTML file per route, for both leagues and every season.
//
// The app is client-rendered, so `vite build` emits a single index.html whose
// body is `<div id="root"></div>`. That gives search engines one title for the
// whole site and nothing to read until JavaScript runs. This script turns the
// build into real pages — each league page, one per team, one per player —
// each with:
//
//   * its own <title>, description, canonical and Open Graph tags, from
//     src/pageMeta.js — the same module the running app uses when you navigate
//     client-side, so the two can't drift
//   * a plain-HTML content shell of that page's actual numbers, built from the
//     same public/data files the app fetches. React replaces it on mount, so
//     it's on screen for a moment — but a crawler that doesn't run JavaScript
//     still gets the page's substance, and real links to every other page.
//   * JSON-LD describing what the page is (SportsTeam / Person / Dataset) plus
//     a breadcrumb trail.
//
//   * an og:image pointing at its own 1200x630 share card, the image
//     Messages, Slack, X and the rest show when someone shares the link. The
//     card is drawn on first request by api/og.js (see scripts/og-spec.mjs for
//     why it isn't a static file); the URL carries a hash of what's on it.
//
// Same approach as the NBA site's scripts/prerender.mjs. Runs as part of
// `npm run build`, after `vite build` and before scripts/sitemap.mjs.
// ---------------------------------------------------------------------------

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { GENDERS, seasonLabel } from "../src/league.js";
import { buildPath } from "../src/routes.js";
import { pageMeta, positionLabel, SITE_URL } from "../src/pageMeta.js";
import { SITE } from "../src/config.js";
import { PROSPECTS, findOnRoster, boardRows } from "../src/prospects.js";
import { cardSpec, ogImageUrl } from "./og-spec.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = resolve(root, "dist");
const dataDir = resolve(root, "public/data");
const template = readFileSync(resolve(distDir, "index.html"), "utf8");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f1 = (n) => (n == null ? "—" : Number(n).toFixed(1));
const signed = (n) => (n == null ? "—" : `${n > 0 ? "+" : ""}${Number(n).toFixed(1)}`);
const pct = (x) => (x == null ? "—" : `${(x * 100).toFixed(1)}%`);
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const humanDate = (iso) =>
  new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
const shortDate = (d) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

const index = readJson(resolve(dataDir, "index.json"));
const currentSeason = index.currentSeason;

// --- per-season state, set by renderSeason ---------------------------------
let G, gender, season, isArchive, league, byId, updatedISO, updatedHuman;
const path = (over = {}) => buildPath({ gender, season, currentSeason, ...over });
const leaguePath = () => path();
const teamPath = (team) => path({ team });
const playerPath = (team, slug) => path({ team, player: slug });
const label = () => `${seasonLabel(season)} NCAA ${G.long}`;

// --- content shells ----------------------------------------------------------
// Plain semantic HTML with real links. No styling: React replaces it on mount.

function ratingsTable(teams, title) {
  const rows = teams
    .map((t) => `<tr><td>${t.ranks.adjEM}</td><td><a href="${teamPath(t)}">${esc(t.name)}</a></td><td>${esc(t.conf)}</td>` +
      `<td>${t.w}–${t.l}</td><td>${signed(t.adjEM)}</td><td>${f1(t.adjO)}</td><td>${f1(t.adjD)}</td><td>${f1(t.adjT)}</td></tr>`)
    .join("");
  return `<h2>${esc(title)}</h2>
      <table><thead><tr><th>Rank</th><th>Team</th><th>Conference</th><th>W–L</th><th>Adj. margin</th><th>Adj. offense</th><th>Adj. defense</th><th>Adj. tempo</th></tr></thead>
      <tbody>${rows}</tbody></table>`;
}

function leagueShell(teamBundle) {
  const rated = league.teams.filter((t) => t.ranks && t.ranks.adjEM).sort((a, b) => a.ranks.adjEM - b.ranks.adjEM);
  const ap = (league.ap || []).filter((r) => r.id && byId.get(r.id));
  const apHtml = ap.length
    ? `<h2>AP Top 25</h2><ol>${ap.map((r) => `<li><a href="${teamPath(byId.get(r.id))}">${esc(r.name)}</a> (${esc(r.record)})</li>`).join("")}</ol>`
    : "";
  const leaders = (league.leaders || [])
    .map((b) => {
      const items = (b.rows || []).slice(0, 5).map((p) => {
        const team = byId.get(p.team);
        const name = team && p.slug ? `<a href="${playerPath(team, p.slug)}">${esc(p.name)}</a>` : esc(p.name);
        const v = b.key === "ts" ? `${(p.value * 100).toFixed(1)}%` : `${f1(p.value)} per game`;
        return `<li>${name}${team ? `, ${esc(team.name)}` : ""} — ${v}</li>`;
      }).join("");
      return items ? `<h3>${esc(b.label)}</h3><ol>${items}</ol>` : "";
    })
    .join("");
  const confs = (league.standings || [])
    .map((c) => {
      const links = c.teams.map((id) => byId.get(id)).filter(Boolean)
        .map((t) => `<li><a href="${teamPath(t)}">${esc(t.name)} ${esc(t.mascot)}</a> (${t.w}–${t.l}, ${t.cw}–${t.cl} conference)</li>`).join("");
      return `<h3>${esc(c.name)}</h3><ul>${links}</ul>`;
    })
    .join("");
  const other = GENDERS[gender === "men" ? "women" : "men"];
  return `<h1>${esc(label())} Stats</h1>
      <p>Adjusted ratings, four factors, ${isArchive ? "final standings" : "today's games"}, the AP Top 25 and league leaders for all ${league.teams.length} Division I ${G.label.toLowerCase()} basketball teams, from Highlight Factory. Updated ${esc(updatedHuman)}.</p>
      ${apHtml}
      ${rated.length ? ratingsTable(rated.slice(0, 25), `Top 25 by adjusted efficiency margin, ${seasonLabel(season)}`) : ""}
      ${leaders ? `<h2>${seasonLabel(season)} leaders</h2>${leaders}` : ""}
      <h2>What this covers</h2>
      <ul>
        <li>Adjusted ratings — offense, defense and tempo per 100 possessions, corrected for opponent and home court.</li>
        <li>Four factors — effective field-goal percentage, turnover rate, offensive rebound rate and free-throw rate, for a team and its opponents.</li>
        <li>Shot profile — rim, mid-range and three-point share and accuracy against the D1 average, and an assist network.</li>
        <li>Lineups, rotations and on/off — who plays together, when, and how the team does with each player on the floor.</li>
        <li>Player pages — per-game averages, shooting, and a full game log.</li>
      </ul>
      <h2>Teams by conference</h2>
      ${confs}
      ${!isArchive && PROSPECTS[gender] ? `<h2>${esc(PROSPECTS[gender].draft)} prospects</h2>${draftList(teamBundle)}` : ""}
      <p><a href="${buildPath({ gender: other.key, season, currentSeason })}">NCAA ${esc(other.long)} stats</a> · <a href="${SITE.parentUrl}">Highlight Factory</a>, the modern basketball film tool, powered with AI.</p>`;
}

function draftList(teamBundle) {
  const board = PROSPECTS[gender];
  const item = (pr) => {
    const team = pr.team ? byId.get(pr.team) : null;
    const player = team ? findOnRoster(pr, teamBundle(team).roster) : null;
    const name = team && player && player.slug ? `<a href="${playerPath(team, player.slug)}">${esc(pr.name)}</a>` : esc(pr.name);
    const where = team ? `<a href="${teamPath(team)}">${esc(team.name)}</a>` : esc(pr.from || "outside Division I");
    const line = player ? ` — ${f1(player.pts)} points, ${f1(player.reb)} rebounds, ${f1(player.ast)} assists per game` : "";
    const extra = [pr.to && `mock pick for the ${pr.to}`, pr.note].filter(Boolean).map(esc).join("; ");
    return `<li>${name}, ${where}${line}${extra ? `. ${extra}` : ""}</li>`;
  };
  const rows = boardRows(board);
  const groups = [...new Set(rows.map((r) => r.round))].map((round) => {
    const list = rows.filter((r) => r.round === round);
    return round === "watch"
      ? `<h3>Also watching</h3><ul>${list.map(item).join("")}</ul>`
      : `<h3>Round ${round}</h3><ol start="${list[0].pick}">${list.map(item).join("")}</ol>`;
  }).join("");
  return `${groups}
      <p>${esc(board.sourceNote)} Updated ${esc(humanDate(`${board.asOf}T12:00:00Z`))}.</p>`;
}

function draftShell(teamBundle) {
  const board = PROSPECTS[gender];
  return `<h1>${esc(board.draft)} Prospects</h1>
      <p>${esc(board.blurb)}</p>
      ${draftList(teamBundle)}
      <p><a href="${leaguePath()}">${esc(label())} stats</a></p>`;
}

function teamSummaryText(team, bundle) {
  const roster = bundle.roster || [];
  const games = bundle.games || [];
  const top = roster.slice().sort((a, b) => b.pts - a.pts)[0];
  const best = games.filter((g) => g.w).sort((a, b) => b.pts - b.oppPts - (a.pts - a.oppPts))[0];
  const conf = (league.standings || []).find((c) => c.teams.includes(team.id));
  const confPos = conf ? conf.teams.indexOf(team.id) + 1 : null;
  const r = team.ranks || {};
  let s = `${team.ap ? `The No. ${team.ap} ` : "The "}${team.name} ${team.mascot} are ${team.w}-${team.l}`;
  if (conf) s += ` (${team.cw}-${team.cl} ${conf.name}, ${ordinal(confPos)} in the standings)`;
  if (r.adjEM) {
    const style = r.adjO < r.adjD ? "an offense-first team" : r.adjD < r.adjO ? "a defense-first team" : "a balanced team";
    s += ` and rank ${ordinal(r.adjEM)} of ${league.teams.length} in D1 once schedule is accounted for (${signed(team.adjEM)} per 100 possessions against an average team) — ${style}, ${ordinal(r.adjO)} on offense and ${ordinal(r.adjD)} on defense.`;
  } else s += ".";
  if (top) s += ` ${top.name} leads them at ${top.pts.toFixed(1)} points a game${top.ts ? ` on ${(top.ts * 100).toFixed(1)}% true shooting` : ""}.`;
  if (best) s += ` Their biggest win: ${best.pts}-${best.oppPts} ${best.home ? "over" : "at"} ${best.oppName} on ${shortDate(best.date)}.`;
  return s;
}

function teamShell(team, bundle) {
  const r = team.ranks || {};
  const of = league.teams.length;
  const rk = (k) => (r[k] ? ` (${ordinal(r[k])} of ${of})` : "");
  const roster = (bundle.roster || [])
    .map((p) => `<li><a href="${playerPath(team, p.slug)}">${esc(p.name)}</a>${p.num != null ? ` #${esc(p.num)}` : ""}${p.pos ? `, ${esc(p.pos)}` : ""}${p.year ? `, ${esc(p.year)}` : ""}` +
      (p.gp ? ` — ${f1(p.pts)} points, ${f1(p.reb)} rebounds, ${f1(p.ast)} assists per game in ${p.gp} games` : "") + `</li>`)
    .join("");
  const games = (bundle.games || []).slice(-10).reverse()
    .map((g) => {
      const opp = byId.get(g.opp);
      const name = opp ? `<a href="${teamPath(opp)}">${esc(g.oppName)}</a>` : esc(g.oppName);
      return `<li>${shortDate(g.date)}: ${g.w ? "W" : "L"} ${g.pts}-${g.oppPts} ${g.home ? "vs" : "at"} ${name}</li>`;
    })
    .join("");
  const upcoming = (bundle.upcoming || []).slice(0, 5)
    .map((g) => {
      const opp = byId.get(g.opp);
      const name = opp ? `<a href="${teamPath(opp)}">${esc(g.oppName)}</a>` : esc(g.oppName);
      return `<li>${shortDate(g.date)}: ${g.home ? "vs" : "at"} ${name}</li>`;
    })
    .join("");
  const conf = (league.standings || []).find((c) => c.teams.includes(team.id));
  const confLinks = conf
    ? conf.teams.filter((id) => id !== team.id).map((id) => byId.get(id)).filter(Boolean)
        .map((t) => `<li><a href="${teamPath(t)}">${esc(t.name)}</a></li>`).join("")
    : "";
  return `<h1>${esc(team.name)} ${esc(team.mascot)} ${seasonLabel(season)} ${G.label} Basketball Stats</h1>
      <p>${esc(teamSummaryText(team, bundle))} Updated ${esc(updatedHuman)}.</p>
      <h2>Ratings</h2>
      <ul>
        <li>Record ${team.w}–${team.l}${conf ? `, ${team.cw}–${team.cl} in the ${esc(conf.name)}` : ""}${team.ap ? `, No. ${team.ap} in the AP poll` : ""}.</li>
        <li>Adjusted efficiency margin ${signed(team.adjEM)}${rk("adjEM")}.</li>
        <li>Adjusted offense ${f1(team.adjO)}${rk("adjO")}, adjusted defense ${f1(team.adjD)}${rk("adjD")}, adjusted tempo ${f1(team.adjT)}${rk("adjT")}.</li>
        <li>${f1(team.ppg)} points scored and ${f1(team.oppg)} allowed per game.</li>
        <li>Strength of schedule ${signed(team.sos)}${rk("sos")}.</li>
      </ul>
      <h2>Four factors</h2>
      <ul>
        <li>Effective FG% ${pct(team.efg)} (opponents ${pct(team.oEfg)}).</li>
        <li>Turnover rate ${pct(team.tovPct)} (opponents ${pct(team.oTovPct)}).</li>
        <li>Offensive rebound rate ${pct(team.orbPct)}, defensive rebound rate ${pct(team.drbPct)}.</li>
        <li>Free-throw rate ${pct(team.ftr)} (opponents ${pct(team.oFtr)}).</li>
      </ul>
      ${games ? `<h2>Recent results</h2><ul>${games}</ul>` : ""}
      ${upcoming ? `<h2>Upcoming games</h2><ul>${upcoming}</ul>` : ""}
      <h2>${esc(team.name)} roster</h2>
      <ul>${roster}</ul>
      <h2>Also on this page</h2>
      <p>Shot profile against the D1 average, the assist network, most-used lineups, on/off impact, the rotation minute by minute, and the full game log.</p>
      ${confLinks ? `<h2>${esc(conf.name)}</h2><ul>${confLinks}</ul>` : ""}
      <p><a href="${leaguePath()}">All ${esc(label())} teams</a></p>`;
}

function playerShell(team, player) {
  const role = positionLabel(player.pos);
  const tp = teamPath(team);
  const who = `${esc(player.name)}${player.num != null ? `, #${esc(player.num)}` : ""}${role ? `, ${role}` : ""}${player.year ? ` (${esc(player.year)})` : ""}`;
  if (!player.gp) {
    return `<h1>${esc(player.name)}</h1>
      <p>${who} for <a href="${tp}">${esc(team.name)} ${esc(team.mascot)}</a> ${G.label.toLowerCase()} basketball. No ${seasonLabel(season)} games played yet.</p>
      <p><a href="${tp}">${esc(team.name)} team stats</a> · <a href="${leaguePath()}">All ${esc(label())} teams</a></p>`;
  }
  const high = Math.max(...(player.log || []).map((g) => g.pts || 0), 0);
  return `<h1>${esc(player.name)} ${seasonLabel(season)} Stats</h1>
      <p>${who} for <a href="${tp}">${esc(team.name)} ${esc(team.mascot)}</a> ${G.label.toLowerCase()} basketball. ${f1(player.pts)} points, ${f1(player.reb)} rebounds and ${f1(player.ast)} assists per game in ${player.gp} games (${player.gs} starts), averaging ${f1(player.min)} minutes. Updated ${esc(updatedHuman)}.</p>
      <h2>${seasonLabel(season)} per-game averages</h2>
      <ul>
        <li>${f1(player.pts)} points</li>
        <li>${f1(player.reb)} rebounds (${f1(player.oreb)} offensive)</li>
        <li>${f1(player.ast)} assists, ${f1(player.tov)} turnovers</li>
        <li>${f1(player.stl)} steals, ${f1(player.blk)} blocks</li>
        <li>${f1(player.min)} minutes</li>
      </ul>
      <h2>Shooting</h2>
      <ul>
        <li>${pct(player.fgPct)} from the field (${f1(player.fgm)}-${f1(player.fga)} per game)</li>
        <li>${pct(player.fg3Pct)} from three (${f1(player.fg3m)}-${f1(player.fg3a)} per game)</li>
        <li>${pct(player.ftPct)} from the line</li>
        <li>${pct(player.ts)} true shooting, ${pct(player.usg)} usage</li>
        <li>Season high ${high} points</li>
      </ul>
      <h2>Also on this page</h2>
      <p>Full game log, points by game, shot profile, passing partners, and on/off and rotation numbers.</p>
      <p><a href="${tp}">${esc(team.name)} team stats</a> · <a href="${leaguePath()}">All ${esc(label())} teams</a></p>`;
}

// --- JSON-LD -------------------------------------------------------------------

const organization = {
  "@type": "Organization",
  "@id": `${SITE.parentUrl}/#organization`,
  name: "Highlight Factory",
  url: `${SITE.parentUrl}/`,
  logo: `${SITE_URL}/favicon.svg`,
  description: "The modern basketball film tool, powered with AI.",
};

const breadcrumbs = (trail) => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: SITE_URL + t.path })),
});

function jsonLd({ team, player, p }) {
  const crumbs = [{ name: `${label()} Stats`, path: leaguePath() }];
  if (team) crumbs.push({ name: `${team.name} ${team.mascot}`, path: teamPath(team) });
  if (player) crumbs.push({ name: player.name, path: p });
  let main;
  if (player) {
    main = {
      "@type": "Person", "@id": `${SITE_URL}${p}#person`, name: player.name, url: SITE_URL + p,
      jobTitle: "College basketball player",
      affiliation: { "@type": "SportsTeam", name: `${team.name} ${team.mascot}`, url: SITE_URL + teamPath(team) },
    };
  } else if (team) {
    main = {
      "@type": "SportsTeam", "@id": `${SITE_URL}${p}#team`, name: `${team.name} ${team.mascot}`, url: SITE_URL + p,
      sport: "Basketball", gender: gender === "women" ? "Female" : "Male",
      memberOf: { "@type": "SportsOrganization", name: team.conf },
      ...(team.full ? { alternateName: team.full } : {}),
      description: `${team.name} ${seasonLabel(season)} ${G.label.toLowerCase()} basketball: ${team.w}-${team.l}, ${f1(team.ppg)} points per game.`,
    };
  } else {
    main = {
      "@type": "Dataset", "@id": `${SITE_URL}${p}#dataset`, name: `${label()} team and player stats`,
      description: `Adjusted ratings, four factors, shot profiles and per-game stats for every Division I ${G.label.toLowerCase()} basketball team and player in ${seasonLabel(season)}.`,
      url: SITE_URL + p, isAccessibleForFree: true, dateModified: updatedISO,
      temporalCoverage: `${season}-11/${season + 1}-04`,
      creator: { "@id": `${SITE.parentUrl}/#organization` },
      keywords: [`NCAA ${G.long}`, "college basketball", "adjusted efficiency", "four factors", "basketball analytics"],
      distribution: { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE_URL}/data/${gender}/${season}/league.json` },
    };
  }
  return { "@context": "https://schema.org", "@graph": [organization, main, ...(team ? [breadcrumbs(crumbs)] : [])] };
}

// --- share cards -------------------------------------------------------------------

const ogFor = (p, team, player) =>
  ogImageUrl(p, cardSpec({ gender, season, archive: isArchive, league, team, player }));

// --- assembling a page ---------------------------------------------------------

function replaceOnce(html, pattern, replacement, what) {
  if (!pattern.test(html)) {
    console.error(`prerender: no match for ${what} in index.html — the template shape changed.`);
    process.exit(1);
  }
  return html.replace(pattern, () => replacement);
}

function buildPage({ p, team, player, view, shell, ogImage }) {
  const meta = pageMeta({ gender, season, archive: isArchive, team, player, view, path: p });
  let html = template;
  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(meta.title)}</title>`, "<title>");
  html = replaceOnce(html, /<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${esc(meta.description)}" />`, "description");
  html = replaceOnce(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${meta.canonical}" />`, "canonical");
  html = replaceOnce(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(meta.ogTitle)}" />`, "og:title");
  html = replaceOnce(html, /<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${esc(meta.description)}" />`, "og:description");
  html = replaceOnce(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${meta.canonical}" />`, "og:url");
  html = replaceOnce(html, /<meta property="og:image" [^>]*>/, `<meta property="og:image" content="${ogImage}" />`, "og:image");
  html = replaceOnce(html, /<meta\s+property="og:image:alt"[\s\S]*?\/>/, `<meta property="og:image:alt" content="${esc(meta.ogTitle)}" />`, "og:image:alt");
  html = replaceOnce(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${ogImage}" />`, "twitter:image");
  html = replaceOnce(
    html,
    /<div id="root"><\/div>/,
    `<div id="root"><div id="seo-shell">\n      ${shell}\n      <noscript><p><strong>This site needs JavaScript to draw its charts.</strong> The summary above lists what it covers.</p></noscript>\n    </div></div>`,
    "#root"
  );
  // JSON can't contain "</script>" safely; escape the slash in any "</".
  const ld = JSON.stringify(jsonLd({ team, player, p })).replace(/<\//g, "<\\/");
  return html.replace("</head>", `  <script type="application/ld+json">${ld}</script>\n  </head>`);
}

let count = 0;
function writePage(p, html) {
  const dir = p === "/" ? distDir : resolve(distDir, "." + p);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, "index.html"), html);
  count++;
}

function renderSeason(g, year) {
  const dir = resolve(dataDir, g, String(year));
  if (!existsSync(resolve(dir, "league.json"))) return;
  gender = g; G = GENDERS[g]; season = Number(year);
  isArchive = season !== Number(currentSeason);
  league = readJson(resolve(dir, "league.json"));
  if (!league.teams?.length) {
    console.error(`prerender: ${g} ${year} has no teams — refusing to write empty pages for it.`);
    process.exit(1);
  }
  byId = new Map(league.teams.map((t) => [t.id, t]));
  updatedISO = league.meta?.generatedAt || index.generatedAt || new Date().toISOString();
  updatedHuman = humanDate(updatedISO);

  const teamBundle = (team) => {
    const file = resolve(dir, "teams", `${team.id}.json`);
    return existsSync(file) ? readJson(file) : { roster: [] };
  };
  const lp = leaguePath();
  writePage(lp, buildPage({ p: lp, shell: leagueShell(teamBundle), ogImage: ogFor(lp) }));
  // "/" is the men's league page; its canonical is "/" either way.
  if (g === "men" && !isArchive) writePage("/", buildPage({ p: "/", shell: leagueShell(teamBundle), ogImage: ogFor("/") }));

  if (!isArchive && PROSPECTS[g]) {
    const dp = buildPath({ gender, view: "draft" });
    writePage(dp, buildPage({ p: dp, view: "draft", shell: draftShell(teamBundle), ogImage: ogFor(lp) }));
  }

  for (const team of league.teams) {
    const file = resolve(dir, "teams", `${team.id}.json`);
    const bundle = existsSync(file) ? readJson(file) : {};
    const tp = teamPath(team);
    writePage(tp, buildPage({ p: tp, team, shell: teamShell(team, bundle), ogImage: ogFor(tp, team) }));
    for (const player of bundle.roster || []) {
      if (!player.slug) continue;
      const pp = playerPath(team, player.slug);
      writePage(pp, buildPage({ p: pp, team, player, shell: playerShell(team, player), ogImage: ogFor(pp, team, player) }));
    }
  }
}

const started = Date.now();
for (const [g, { seasons }] of Object.entries(index.genders)) {
  for (const { season: year } of seasons) renderSeason(g, year);
}
console.log(`prerender: ${count} pages in ${((Date.now() - started) / 1000).toFixed(1)}s`);
