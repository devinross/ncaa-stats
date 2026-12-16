#!/usr/bin/env node
// ---------------------------------------------------------------------------
// npm run fetch [-- --gender men|women] [--season 2026] [--refresh-days 3]
//
// Pulls a season of Division I basketball (men's and women's) from ncaa-api
// (https://github.com/henrygd/ncaa-api, a JSON front end for ncaa.com) and
// writes the static files the site reads:
//
//   public/data/index.json                         { currentSeason, genders: { men: { seasons } } }
//   public/data/<gender>/<season>/league.json      teams, standings, AP poll, scoreboard, leaders
//   public/data/<gender>/<season>/teams/<seo>.json games, roster, player game logs
//
// Like the NBA site, the browser never calls the API: everything is computed
// here, once, from every box score of the season.
//
// The public API allows 3 requests a second per IP, so this script stays just
// under that and caches everything that can't change any more under
// data-cache/ (finished box scores, scoreboards for days that are over). The
// first run of a season takes a while — a couple of box scores a second — and
// every run after that only fetches the last few days. Point NCAA_API at your
// own instance (`docker run -p 3000:3000 henrygd/ncaa-api`) and raise NCAA_RPS
// to go faster.
// ---------------------------------------------------------------------------

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readGame, readStints, hasScores, slimPbp, ZONES, RIM_KINDS } from "./pbp.mjs";
import { LEAGUE, GENDERS, GENDER_KEYS, seasonWindow, emojiFor, seasonLabel } from "../src/league.js";
import { slugify, rosterSlugs } from "../src/routes.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "data");
const CACHE = path.join(ROOT, "data-cache");

const API = (process.env.NCAA_API || LEAGUE.apiHost).replace(/\/$/, "");
const RPS = Number(process.env.NCAA_RPS) || 2.8;

// --- args -------------------------------------------------------------------
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const season = Number(arg("season", LEAGUE.currentSeason));
const genders = arg("gender", null) ? [arg("gender")] : GENDER_KEYS;
const refreshDays = Number(arg("refresh-days", 3));
for (const g of genders) if (!GENDERS[g]) throw new Error(`Unknown --gender ${g} (men | women)`);

// --- http -------------------------------------------------------------------
let nextSlot = 0;
let requests = 0;
async function throttle() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + 1000 / RPS;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

async function api(p, { allow404 = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    await throttle();
    requests++;
    let res;
    try {
      res = await fetch(`${API}${p}`, { headers: { accept: "application/json" } });
    } catch (e) {
      if (attempt >= 4) throw new Error(`${p}: ${e.message}`);
      await sleep(1500 * attempt);
      continue;
    }
    if (res.status === 404 && allow404) return null;
    if (res.ok) return res.json();
    if ((res.status === 428 || res.status === 429 || res.status >= 500) && attempt < 5) {
      await sleep(2000 * attempt);
      continue;
    }
    throw new Error(`${p}: HTTP ${res.status}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const LOGOS = path.join(ROOT, "public", "logos");
const exists = (file) => fs.access(file).then(() => true, () => false);

/** A school's logo SVG, or null if there isn't one. */
async function fetchLogo(slug) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    await throttle();
    requests++;
    try {
      const res = await fetch(`${API}/logo/${slug}.svg`);
      if (res.ok) {
        const body = await res.text();
        const isSvg = /svg/i.test(res.headers.get("content-type") || "") && /<svg[\s>]/i.test(body);
        return isSvg ? body : null;
      }
      if (res.status === 404) return null;
    } catch {}
    await sleep(1500 * attempt);
  }
  return null;
}

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
}
async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data));
}

// --- dates (America/New_York, which is what ncaa.com schedules in) ---------
const ET_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
const todayET = () => ET_DAY.format(new Date());
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
function* days(from, to) {
  for (let d = from; d <= to; d = addDays(d, 1)) yield d;
}

// --- names ------------------------------------------------------------------
// Standings, the AP poll and the scoreboard don't spell schools the same way
// ("Michigan State" vs "Michigan St.", "UConn" vs "Connecticut"), so every name
// is reduced to a key before it's compared.
const ALIASES = {
  uconn: "connecticut",
  "ole miss": "mississippi",
  "miami fl": "miami",
  "miami (fl)": "miami",
  "miami fla": "miami",
  "nc state": "nc st",
  "north carolina state": "nc st",
  usc: "southern california",
  "southern cal": "southern california",
  lsu: "lsu",
  byu: "byu",
  tcu: "tcu",
  smu: "smu",
  ucf: "ucf",
  vcu: "vcu",
  "saint marys": "st marys ca",
  "saint marys ca": "st marys ca",
  "st marys": "st marys ca",
  "saint johns": "st johns ny",
  "st johns": "st johns ny",
  "saint josephs": "st josephs",
  "saint louis": "saint louis",
  "st louis": "saint louis",
  "texas am": "texas am",
  "texas a&m": "texas am",
  "mcneese state": "mcneese",
  "mcneese st": "mcneese",
  "loyola chicago": "loyola chicago",
  "loyola il": "loyola chicago",
  unc: "north carolina",
  "uc san diego": "uc san diego",
  "california baptist": "california baptist",
  "cal baptist": "california baptist",
  "fau": "fla atlantic",
  "florida atlantic": "fla atlantic",
  "fiu": "fiu",
  "florida international": "fiu",
  "app state": "appalachian st",
  "appalachian state": "appalachian st",
  "southern miss": "southern miss",
  "southern mississippi": "southern miss",
  "umass": "massachusetts",
  "unlv": "unlv",
  "utep": "utep",
  "utsa": "utsa",
};
function nameKey(name) {
  let k = String(name || "")
    .replace(/\(\d+\)\s*$/, "") // AP first-place votes: "Illinois (49)"
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "&")
    .replace(/['’.()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (ALIASES[k]) return ALIASES[k];
  k = k.replace(/\bstate\b/g, "st").replace(/\bsaint\b/g, "st").replace(/&/g, "");
  k = k.replace(/\s+/g, " ").trim();
  return ALIASES[k] || k;
}

// --- box scores -------------------------------------------------------------
const STAT_KEYS = {
  fgm: "fieldGoalsMade",
  fga: "fieldGoalsAttempted",
  fg3m: "threePointsMade",
  fg3a: "threePointsAttempted",
  ftm: "freeThrowsMade",
  fta: "freeThrowsAttempted",
  oreb: "offensiveRebounds",
  reb: "totalRebounds",
  ast: "assists",
  tov: "turnovers",
  pf: "personalFouls",
  stl: "steals",
  blk: "blockedShots",
  pts: "points",
};
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
function statLine(raw) {
  const out = {};
  for (const [k, src] of Object.entries(STAT_KEYS)) out[k] = num(raw && raw[src]);
  return out;
}

/** The ncaa-api box score, cut down to what the site uses. */
function slimBox(box, date) {
  const byId = new Map((box.teams || []).map((t) => [String(t.teamId), t]));
  const teams = (box.teamBoxscore || []).map((tb) => {
    const t = byId.get(String(tb.teamId)) || {};
    const players = (tb.playerStats || []).map((p) => ({
      name: `${(p.firstName || "").trim()} ${(p.lastName || "").trim()}`.trim(),
      num: p.number ?? null,
      pos: p.position || "",
      year: p.year || p.elig || "",
      starter: !!p.starter,
      min: num(p.minutesPlayed),
      ...statLine(p),
    }));
    return {
      seo: t.seoname,
      short: t.nameShort,
      full: t.nameFull,
      mascot: t.teamName,
      abbr: t.name6Char,
      color: t.color,
      home: !!t.isHome,
      stats: statLine(tb.teamStats),
      players: players.filter((p) => p.name),
    };
  });
  return { id: String(box.contestId), date, status: box.status, teams };
}

// --- one gender, one season ---------------------------------------------------
async function run(genderKey) {
  const G = GENDERS[genderKey];
  const cacheDir = path.join(CACHE, genderKey, String(season));
  const today = todayET();
  const win = seasonWindow(season);
  const isCurrent = season === LEAGUE.currentSeason;
  const lastDay = isCurrent ? (addDays(today, 3) < win.last ? addDays(today, 3) : win.last) : win.last;
  console.log(`\n== ${G.long} ${seasonLabel(season)} (${win.first} → ${lastDay})`);

  // 1. Standings: the list of D1 schools and their conferences.
  const standingsRaw = isCurrent ? await api(`/standings/${G.sport}/d1`) : null;
  const conferences = [];
  const d1 = new Map(); // nameKey -> { conf, row }
  for (const block of (standingsRaw && standingsRaw.data) || []) {
    const conf = { name: block.conference, teams: [] };
    for (const row of block.standings || []) {
      const key = nameKey(row.School);
      d1.set(key, { conf: block.conference, row });
      conf.teams.push(key);
    }
    conferences.push(conf);
  }
  console.log(`   standings: ${d1.size} schools in ${conferences.length} conferences`);

  // 2. AP poll.
  let ap = [];
  if (isCurrent) {
    const r = await api(`/rankings/${G.sport}/d1/associated-press`, { allow404: true });
    ap = ((r && r.data) || []).map((row) => ({
      rank: Number(row.RANK),
      key: nameKey(row.SCHOOL),
      name: String(row.SCHOOL).replace(/\s*\(\d+\)\s*$/, ""),
      firstPlace: Number((/\((\d+)\)/.exec(row.SCHOOL) || [])[1] || 0),
      points: Number(row.POINTS) || 0,
      record: row.RECORD || "",
      prev: row["PREVIOUS RANKING"] || row["PREVIOUS"] || "",
    }));
    console.log(`   AP poll: ${ap.length} teams${r && r.updated ? ` (${r.updated})` : ""}`);
  }

  // 3. Scoreboard, day by day.
  const games = [];
  let fetchedDays = 0;
  for (const day of days(win.first, lastDay)) {
    const file = path.join(cacheDir, "scoreboard", `${day}.json`);
    const settled = day < addDays(today, -refreshDays);
    let sb = settled ? await readJson(file) : null;
    if (!sb) {
      const [y, m, d] = day.split("-");
      const raw = await api(`/scoreboard/${G.sport}/d1/${y}/${m}/${d}/all-conf`, { allow404: true });
      sb = ((raw && raw.games) || []).map(({ game: g }) => ({
        id: String(g.gameID),
        date: day,
        tip: g.startTimeEpoch ? Number(g.startTimeEpoch) * 1000 : null,
        time: g.startTime || "",
        state: g.gameState, // pre | live | final
        period: g.currentPeriod || "",
        clock: g.contestClock || "",
        network: g.network || "",
        away: side(g.away),
        home: side(g.home),
      }));
      await writeJson(file, sb);
      fetchedDays++;
    }
    games.push(...sb);
  }
  console.log(`   scoreboard: ${games.length} games (${fetchedDays} days fetched)`);

  // 4. Box scores for every finished game.
  const finals = games.filter((g) => g.state === "final");
  const boxes = new Map();
  let fetched = 0, missing = 0;
  const todo = [];
  for (const g of finals) {
    const box = await readJson(path.join(cacheDir, "box", `${g.id}.json`));
    if (box) boxes.set(g.id, box);
    else todo.push(g);
  }
  // A few requests in flight at once: the throttle still spaces their starts,
  // but one slow response no longer holds up the next.
  const worker = async () => {
    while (todo.length) {
      const g = todo.shift();
      try {
        const raw = await api(`/game/${g.id}/boxscore`, { allow404: true });
        if (raw && raw.teamBoxscore) {
          const box = slimBox(raw, g.date);
          if (box.teams.length === 2) {
            await writeJson(path.join(cacheDir, "box", `${g.id}.json`), box);
            boxes.set(g.id, box);
          }
        }
      } catch (e) {
        console.warn(`   ! box ${g.id}: ${e.message}`);
      }
      fetched++;
      if (fetched % 100 === 0) console.log(`   …${fetched} box scores fetched, ${todo.length} to go`);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  missing = finals.length - boxes.size;
  console.log(`   box scores: ${boxes.size} (${fetched} fetched, ${missing} unavailable)`);

  // 4b. Play-by-play for every game with a box score: the source of shot types,
  //     shot zones and the assist network (see scripts/pbp.mjs). Cached slim,
  //     like box scores. A game ncaa.com has no play-by-play for is noted as
  //     such and asked again for a week, in case it's posted late.
  const pbps = new Map();
  const pbpTodo = [];
  for (const g of finals) {
    if (!boxes.has(g.id)) continue;
    const cached = await readJson(path.join(cacheDir, "pbp", `${g.id}.json`));
    // Older caches kept no running score, which on/off needs: fetch those again.
    if (cached && cached.periods && hasScores(cached.periods)) pbps.set(g.id, cached.periods);
    else if (!cached || cached.periods || g.date >= addDays(today, -7)) pbpTodo.push(g);
  }
  let pbpFetched = 0;
  const pbpWorker = async () => {
    while (pbpTodo.length) {
      const g = pbpTodo.shift();
      try {
        const raw = await api(`/game/${g.id}/play-by-play`, { allow404: true });
        const periods = raw && raw.periods && raw.periods.length ? slimPbp(raw) : null;
        await writeJson(path.join(cacheDir, "pbp", `${g.id}.json`), periods ? { periods } : { empty: true });
        if (periods) pbps.set(g.id, periods);
      } catch (e) {
        console.warn(`   ! play-by-play ${g.id}: ${e.message}`);
      }
      pbpFetched++;
      if (pbpFetched % 100 === 0) console.log(`   …${pbpFetched} play-by-plays fetched, ${pbpTodo.length} to go`);
    }
  };
  await Promise.all(Array.from({ length: 4 }, pbpWorker));
  console.log(`   play-by-play: ${pbps.size} games (${pbpFetched} fetched)`);

  // 5. Teams. D1 is whoever the standings list; anyone else is an opponent only.
  //    Identity, colors and mascots come from the box scores.
  const info = new Map(); // seo -> identity
  for (const g of games) {
    for (const s of [g.home, g.away]) if (s.seo && !info.has(s.seo)) info.set(s.seo, { seo: s.seo, short: s.short, abbr: s.abbr });
  }
  for (const box of boxes.values()) {
    for (const t of box.teams) if (t.seo) info.set(t.seo, { ...(info.get(t.seo) || {}), seo: t.seo, short: t.short, full: t.full, mascot: t.mascot, abbr: t.abbr, color: t.color });
  }
  const keyToSeo = new Map();
  for (const t of info.values()) {
    keyToSeo.set(nameKey(t.short), t.seo);
    if (t.full) keyToSeo.set(nameKey(t.full), keyToSeo.get(nameKey(t.full)) || t.seo);
  }
  const unmatched = [];
  const d1Seo = new Map(); // seo -> { conf, row }
  for (const [key, entry] of d1) {
    const seo = keyToSeo.get(key);
    if (seo) d1Seo.set(seo, entry);
    else unmatched.push(entry.row.School);
  }
  if (unmatched.length) console.warn(`   ! standings schools not seen in any game: ${unmatched.join(", ")}`);
  // A season with no standings (past seasons) falls back to whoever plays in
  // a D1 conference on the scoreboard.
  if (!d1Seo.size) {
    for (const g of games) for (const s of [g.home, g.away]) if (s.conf && !d1Seo.has(s.seo)) d1Seo.set(s.seo, { conf: s.confName || s.conf, row: null });
  }

  // 6. Per-team game logs and season aggregates.
  const teamGames = new Map([...d1Seo.keys()].map((seo) => [seo, []]));
  for (const g of games) {
    if (g.state !== "final") continue;
    const box = boxes.get(g.id);
    for (const [me, them] of [[g.home, g.away], [g.away, g.home]]) {
      if (!teamGames.has(me.seo)) continue;
      const mine = box && box.teams.find((t) => t.seo === me.seo);
      const theirs = box && box.teams.find((t) => t.seo !== me.seo);
      const pts = mine ? mine.stats.pts || Number(me.score) : Number(me.score);
      const oppPts = theirs ? theirs.stats.pts || Number(them.score) : Number(them.score);
      if (!Number.isFinite(pts) || !Number.isFinite(oppPts)) continue;
      teamGames.get(me.seo).push({
        id: g.id,
        date: g.date,
        opp: them.seo,
        oppName: them.short,
        oppRank: them.rank || null,
        home: me === g.home,
        w: pts > oppPts,
        pts,
        oppPts,
        t: mine ? mine.stats : null,
        o: theirs ? theirs.stats : null,
        min: mine ? Math.round(mine.players.reduce((a, p) => a + p.min, 0) / 5) || LEAGUE.regulationMinutes : LEAGUE.regulationMinutes,
        players: mine ? mine.players : [],
      });
    }
  }

  const teams = [];
  const rosters = new Map();
  for (const [seo, list] of teamGames) {
    list.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const id = info.get(seo) || { seo, short: seo };
    const entry = d1Seo.get(seo);
    const row = entry && entry.row;
    const agg = aggregate(list);
    const w = list.filter((g) => g.w).length;
    const l = list.length - w;
    let streak = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      if (!streak) streak = list[i].w ? 1 : -1;
      else if (list[i].w === streak > 0) streak += streak > 0 ? 1 : -1;
      else break;
    }
    const last10 = list.slice(-10);
    const team = {
      id: seo,
      name: id.short || seo,
      full: id.full || id.short || seo,
      mascot: id.mascot || "",
      abbr: id.abbr || "",
      color: id.color || null,
      emoji: emojiFor(id.mascot),
      conf: (entry && entry.conf) || "",
      w: row ? Number(row["Overall W"]) : w,
      l: row ? Number(row["Overall L"]) : l,
      cw: row ? Number(row["Conference W"]) : null,
      cl: row ? Number(row["Conference L"]) : null,
      streak,
      l10w: last10.filter((g) => g.w).length,
      l10l: last10.filter((g) => !g.w).length,
      gp: list.length,
      ...agg,
    };
    teams.push(team);
    rosters.set(seo, buildRoster(list, agg));
  }

  // Schedule-adjusted ratings (KenPom-style), written onto each team.
  adjustRatings(teams, teamGames);

  // Shot zones, shot types and assists from play-by-play.
  const readCache = new Map();
  const readOf = (id) => {
    if (!readCache.has(id)) readCache.set(id, pbps.has(id) && boxes.has(id) ? readGame(pbps.get(id), boxes.get(id)) : null);
    return readCache.get(id);
  };
  const shotsBy = new Map();
  const shotGp = new Map();
  const leagueShots = blankShots();
  for (const t of teams) {
    const S = { games: 0, defGames: 0, of: teamGames.get(t.id).filter((g) => g.t).length, off: blankShots(), def: blankShots(), players: {} };
    const pgp = new Map(); // player -> covered games played, the denominator for per-game shot rates
    const A = { games: 0, links: new Map() };
    for (const g of teamGames.get(t.id)) {
      const r = readOf(g.id);
      if (!r) continue;
      const mine = r.teams[t.id];
      const theirs = r.teams[g.opp];
      if (mine) {
        S.games++;
        const bt = boxes.get(g.id).teams.find((x) => x.seo === t.id);
        for (const bp of (bt && bt.players) || []) if (bp.min > 0 || bp.fga > 0) pgp.set(bp.name, (pgp.get(bp.name) || 0) + 1);
        for (const [name, p] of Object.entries(mine.players)) {
          addShots(S.off, p);
          addShots((S.players[name] = S.players[name] || blankShots()), p);
        }
        if (mine.links) {
          A.games++;
          for (const [from, to, three] of mine.links) {
            const k = `${from}\u0000${to}`;
            const l = A.links.get(k) || [from, to, 0, 0];
            l[three ? 3 : 2]++;
            A.links.set(k, l);
          }
        }
      }
      if (theirs) {
        S.defGames++;
        for (const p of Object.values(theirs.players)) addShots(S.def, p);
      }
    }
    for (const z of [...ZONES, ...RIM_KINDS]) {
      leagueShots[z][0] += S.off[z][0];
      leagueShots[z][1] += S.off[z][1];
    }
    // Shares and percentages onto the team, for the league table and ranks.
    const att = (x) => ZONES.reduce((a, z) => a + x[z][1], 0);
    const oA = att(S.off), dA = att(S.def);
    if (S.games && oA) {
      t.rimShare = r3(S.off.rim[1] / oA);
      t.rimPct = S.off.rim[1] ? r3(S.off.rim[0] / S.off.rim[1]) : null;
      t.midShare = r3(S.off.mid[1] / oA);
      t.midPct = S.off.mid[1] ? r3(S.off.mid[0] / S.off.mid[1]) : null;
      t.threeShare = r3(S.off.three[1] / oA);
    }
    if (S.defGames && dA) {
      t.oRimShare = r3(S.def.rim[1] / dA);
      t.oRimPct = S.def.rim[1] ? r3(S.def.rim[0] / S.def.rim[1]) : null;
      t.oMidShare = r3(S.def.mid[1] / dA);
      t.oThreeShare = r3(S.def.three[1] / dA);
    }
    const web = A.games
      ? (() => {
          const links = [...A.links.values()];
          const given = new Map();
          for (const [from, , two, three] of links) given.set(from, (given.get(from) || 0) + two + three);
          const names = new Set(links.flatMap(([f, to]) => [f, to]));
          return {
            players: [...names].map((n) => [n, n, given.get(n) || 0]).sort((a, b) => b[2] - a[2]),
            links,
          };
        })()
      : null;
    shotsBy.set(t.id, { shots: S, assists: { games: A.games, scheduled: S.of, web } });
    shotGp.set(t.id, pgp);
  }

  // Rotations and on/off, from who was on the floor (see readStints).
  const fmt = genderKey === "men" ? { periods: 2, periodSecs: 1200 } : { periods: 4, periodSecs: 600 };
  const REG_MIN = (fmt.periods * fmt.periodSecs) / 60;
  const stintCache = new Map();
  const stintsOf = (id) => {
    if (!stintCache.has(id)) stintCache.set(id, pbps.has(id) && boxes.has(id) ? readStints(pbps.get(id), boxes.get(id), fmt) : null);
    return stintCache.get(id);
  };
  const possOf = (x) => x.fga - x.oreb + x.tov + 0.475 * x.fta;
  const floorBy = new Map();
  for (const t of teams) {
    const P = new Map(); // name -> { gp, sec, pf, pa, poss, grid: seconds per regulation minute }
    const T = { sec: 0, pf: 0, pa: 0, poss: 0 };
    const L = new Map(); // sorted five -> { five, sec, pf, pa, poss, games:Set }
    let games = 0;
    for (const g of teamGames.get(t.id)) {
      const r = g.t && g.o ? stintsOf(g.id) : null;
      const mine = r && r.teams[t.id];
      if (!mine) continue;
      games++;
      const secs = mine.stints.reduce((a, st) => Math.max(a, st[1]), 0);
      const rate = secs ? (possOf(g.t) + possOf(g.o)) / 2 / secs : 0; // possessions per second, this game
      const played = new Set();
      for (const [a, b, five, pf, pa] of mine.stints) {
        const dur = b - a;
        T.sec += dur; T.pf += pf; T.pa += pa; T.poss += dur * rate;
        if (five.length === 5 && dur > 0) {
          const key = [...five].sort().join("|");
          let l = L.get(key);
          if (!l) L.set(key, (l = { five: key.split("|"), sec: 0, pf: 0, pa: 0, poss: 0, games: new Set() }));
          l.sec += dur; l.pf += pf; l.pa += pa; l.poss += dur * rate; l.games.add(g.id);
        }
        for (const n of five) {
          let e = P.get(n);
          if (!e) P.set(n, (e = { gp: 0, sec: 0, pf: 0, pa: 0, poss: 0, grid: new Array(REG_MIN).fill(0) }));
          if (dur > 0) played.add(n);
          e.sec += dur; e.pf += pf; e.pa += pa; e.poss += dur * rate;
          // Spread the stint over the regulation minutes it covers.
          for (let m = Math.floor(a / 60); m < Math.min(REG_MIN, Math.ceil(b / 60)); m++) {
            e.grid[m] += Math.max(0, Math.min(b, (m + 1) * 60) - Math.max(a, m * 60));
          }
        }
      }
      for (const n of played) P.get(n).gp++;
      // Shifts: unbroken runs on the floor. A run starting at 0 is a start.
      const runs = new Map(); // name -> [[from, to], …]
      for (const [a, b, five] of mine.stints) {
        if (b <= a) continue;
        for (const n of five) {
          const list = runs.get(n) || [];
          const lastRun = list[list.length - 1];
          if (lastRun && lastRun[1] === a) lastRun[1] = b;
          else list.push([a, b]);
          runs.set(n, list);
        }
      }
      for (const [n, list] of runs) {
        const e = P.get(n);
        e.shifts = (e.shifts || 0) + list.length;
        if (list[0][0] === 0) e.starts = (e.starts || 0) + 1;
        else {
          e.firstInSum = (e.firstInSum || 0) + list[0][0];
          e.benchGames = (e.benchGames || 0) + 1;
        }
      }
    }
    const per100 = (pts, poss) => (poss > 0 ? r1((pts / poss) * 100) : null);
    const players = [...P.entries()].filter(([, e]) => e.gp > 0).map(([name, e]) => ({ name, ...e }));
    const rotation = games
      ? {
          games,
          scheduled: teamGames.get(t.id).filter((g) => g.t).length,
          players: players
            .map((e) => ({
              name: e.name,
              gp: e.gp,
              starts: e.starts || 0,
              mpg: r1(e.sec / 60 / e.gp),
              shifts: r1((e.shifts || 0) / e.gp),
              avgShift: e.shifts ? r1(e.sec / 60 / e.shifts) : null,
              firstIn: e.benchGames ? r1(e.firstInSum / 60 / e.benchGames) : null,
              plus: r1((e.pf - e.pa) / e.gp),
              mins: e.grid.map((s) => Math.round((s / 60 / e.gp) * 100)),
            }))
            .sort((a, b) => b.mpg - a.mpg),
        }
      : null;
    const onOff = games
      ? players
          .map((e) => {
            const offOn = per100(e.pf, e.poss), defOn = per100(e.pa, e.poss);
            const offOff = per100(T.pf - e.pf, T.poss - e.poss), defOff = per100(T.pa - e.pa, T.poss - e.poss);
            const ok = offOn != null && offOff != null;
            return {
              name: e.name,
              gp: e.gp,
              minOn: Math.round(e.sec / 60),
              minOff: Math.round((T.sec - e.sec) / 60),
              offOn, defOn, offOff, defOff,
              netOn: ok ? r1(offOn - defOn) : null,
              netOff: ok ? r1(offOff - defOff) : null,
              offDiff: ok ? r1(offOn - offOff) : null,
              defDiff: ok ? r1(defOn - defOff) : null,
              netDiff: ok ? r1(offOn - defOn - (offOff - defOff)) : null,
              plusMinus: e.pf - e.pa,
            };
          })
          .sort((a, b) => b.minOn - a.minOn)
      : null;
    // Five-man units, named by surname (first initial added where two share one).
    const surname = (n) => n.trim().split(/\s+/).slice(-1)[0];
    const surnameCount = new Map();
    for (const { name } of players) surnameCount.set(surname(name), (surnameCount.get(surname(name)) || 0) + 1);
    const short = (n) => (surnameCount.get(surname(n)) > 1 ? `${n.trim()[0]}. ${surname(n)}` : surname(n));
    const order = new Map(players.slice().sort((a, b) => b.sec - a.sec).map((e, i) => [e.name, i]));
    const lineups = games
      ? [...L.values()]
          .filter((l) => l.sec >= 5 * 60)
          .sort((a, b) => b.sec - a.sec)
          .slice(0, 20)
          .map((l) => {
            const five = l.five.slice().sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
            const off = per100(l.pf, l.poss), def = per100(l.pa, l.poss);
            return {
              id: l.five.join("|"),
              players: five,
              name: five.map(short).join(" / "),
              gp: l.games.size,
              min: r1(l.sec / 60),
              off, def,
              net: off != null && def != null ? r1(off - def) : null,
              plus: l.pf - l.pa,
            };
          })
      : null;
    floorBy.set(t.id, { rotation, onOff, onOffGames: games, lineups });
  }

  // D1 ranks for every rated number (1 = best).
  const RANKED = {
    adjEM: "high", adjO: "high", adjD: "low", adjT: "high", sos: "high", ncSos: "high",
    ppg: "high", oppg: "low", diff: "high", ortg: "high", drtg: "low", net: "high", pace: "high",
    efg: "high", tovPct: "low", orbPct: "high", ftr: "high",
    oEfg: "low", oTovPct: "high", drbPct: "high", oFtr: "low",
    fg3Pct: "high", fg3Rate: "high", ftPct: "high", rpg: "high", apg: "high", spg: "high", bpg: "high",
    rimShare: "high", rimPct: "high", midShare: "high", midPct: "high", threeShare: "high", oRimShare: "low", oRimPct: "low", oMidShare: "high", oThreeShare: "low",
  };
  const rated = teams.filter((t) => t.gp > 0);
  for (const [k, best] of Object.entries(RANKED)) {
    const sorted = rated.filter((t) => t[k] != null).sort((a, b) => (best === "high" ? b[k] - a[k] : a[k] - b[k]));
    sorted.forEach((t, i) => {
      t.ranks = t.ranks || {};
      t.ranks[k] = i + 1;
    });
  }

  // AP rank onto each team.
  for (const row of ap) {
    const seo = keyToSeo.get(row.key);
    row.id = seo || null;
    const t = seo && teams.find((x) => x.id === seo);
    if (t) t.ap = row.rank;
    else console.warn(`   ! AP poll team not matched: ${row.name}`);
  }

  // Player slugs, stored on the league file so a URL resolves without the roster.
  for (const t of teams) {
    const roster = rosters.get(t.id);
    const slugs = rosterSlugs(roster);
    roster.forEach((p, i) => (p.slug = slugs[i]));
  }

  // Leaders. Each board keeps, best first, every row that makes the top 10 of
  // D1, of its conference or of the AP Top 25, so the page can narrow a board
  // to a conference or the poll and still show ten. The first ten rows are
  // still the D1 top 10.
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const topTen = (sorted) => {
    const seen = new Map();
    const take = (k) => {
      const n = seen.get(k) || 0;
      seen.set(k, n + 1);
      return n < 10;
    };
    return sorted.filter((r, i) => {
      const t = teamById.get(r.team);
      const inConf = t && t.conf ? take(`conf:${t.conf}`) : false;
      const inAp = t && t.ap ? take("ap") : false;
      return i < 10 || inConf || inAp;
    });
  };
  const pool = [];
  for (const t of teams) {
    for (const p of rosters.get(t.id)) {
      if (t.gp && p.gp >= Math.ceil(t.gp * LEAGUE.leaderMinShare)) pool.push({ p, t });
    }
  }
  const leaderCats = [
    ["pts", "Points", (p) => p.pts],
    ["reb", "Rebounds", (p) => p.reb],
    ["ast", "Assists", (p) => p.ast],
    ["stl", "Steals", (p) => p.stl],
    ["blk", "Blocks", (p) => p.blk],
    ["fg3m", "3-pointers made", (p) => p.fg3m],
    ["ts", "True shooting %", (p) => (p.tot.fga >= 5 * p.gp ? p.ts : null)],
  ];
  const leaders = leaderCats.map(([key, label, val]) => ({
    key,
    label,
    rows: topTen(
      pool
        .map(({ p, t }) => ({ name: p.name, slug: p.slug, team: t.id, value: val(p) }))
        .filter((r) => r.value != null)
        .sort((a, b) => b.value - a.value),
    ),
  }));

  // Shot profile leaders, from play-by-play. Same pool as the leaders above,
  // plus at least 5 games covered; rates are per covered game.
  const shotPool = [];
  for (const { p, t } of pool) {
    const z = shotsBy.get(t.id).shots.players[p.name];
    const gp = shotGp.get(t.id).get(p.name) || 0;
    if (z && gp >= 5) shotPool.push({ p, t, z, gp });
  }
  const fga = (z) => z.rim[1] + z.mid[1] + z.three[1];
  const shotCats = [
    ["rimM", "Rim makes", false, ({ z, gp }) => z.rim[0] / gp, ({ z }) => `${z.rim[0]}/${z.rim[1]}`],
    ["rimPct", "Rim FG%", true, ({ z, gp }) => (z.rim[1] >= 3 * gp ? z.rim[0] / z.rim[1] : null), ({ z }) => `${z.rim[0]}/${z.rim[1]}`],
    ["dunk", "Dunks", false, ({ z, gp }) => z.dunk[0] / gp, ({ z }) => `${z.dunk[0]} dunks`],
    ["rimShare", "Rim rate", true, ({ z, gp }) => (fga(z) >= 6 * gp ? z.rim[1] / fga(z) : null), ({ z }) => `${z.rim[1]} of ${fga(z)} FGA`],
    ["midM", "Mid-range makes", false, ({ z, gp }) => z.mid[0] / gp, ({ z }) => `${z.mid[0]}/${z.mid[1]}`],
    ["midPct", "Mid-range FG%", true, ({ z, gp }) => (z.mid[1] >= 2 * gp ? z.mid[0] / z.mid[1] : null), ({ z }) => `${z.mid[0]}/${z.mid[1]}`],
  ];
  const shotLeaders = shotCats
    .map(([key, label, isPct, val, detail]) => ({
      key,
      label,
      pct: isPct,
      rows: topTen(
        shotPool
          .map((x) => ({ name: x.p.name, slug: x.p.slug, team: x.t.id, value: val(x), detail: detail(x) }))
          .filter((r) => r.value != null)
          .sort((a, b) => b.value - a.value),
      ).map((r) => ({ ...r, value: isPct ? r3(r.value) : r1(r.value) })),
    }))
    // A kind the feed hardly records for this league (dunks, in women's games) isn't a leaderboard.
    .filter((c) => c.rows.length && c.rows[0].value >= (c.pct ? 0 : 0.3));

  // Scoreboard window for the league page: a week back, three days ahead.
  const recordOf = new Map(teams.map((t) => [t.id, `${t.w}-${t.l}`]));
  const sbFrom = isCurrent ? addDays(today, -7) : addDays(lastDay, -7);
  const scoreboard = games
    .filter((g) => g.date >= sbFrom)
    .filter((g) => d1Seo.has(g.home.seo) || d1Seo.has(g.away.seo))
    .map((g) => ({
      id: g.id, date: g.date, tip: g.tip, state: g.state, period: g.period, clock: g.clock, network: g.network,
      home: { ...g.home, record: recordOf.get(g.home.seo) || null },
      away: { ...g.away, record: recordOf.get(g.away.seo) || null },
    }));

  // Conference standings in the order ncaa.com gives them.
  const standings = conferences.map((c) => ({
    name: c.name,
    teams: c.teams.map((k) => keyToSeo.get(k)).filter((seo) => seo && teamGames.has(seo)),
  }));

  // 7. Logos: one SVG per school, downloaded once and served from
  //    public/logos/ (shared by both leagues — a school has one slug). A team
  //    without one keeps its emoji badge.
  let newLogos = 0;
  for (const t of teams) {
    const file = path.join(LOGOS, `${t.id}.svg`);
    if (!(await exists(file))) {
      const svg = await fetchLogo(t.id);
      if (svg) {
        await fs.mkdir(LOGOS, { recursive: true });
        await fs.writeFile(file, svg);
        newLogos++;
      }
    }
    t.logo = await exists(file);
  }
  console.log(`   logos: ${teams.filter((t) => t.logo).length}/${teams.length} (${newLogos} new)`);

  // 8. Write.
  const dir = path.join(OUT, genderKey, String(season));
  await fs.rm(path.join(dir, "teams"), { recursive: true, force: true });
  const generatedAt = new Date().toISOString();
  for (const t of teams) {
    const list = teamGames.get(t.id);
    await writeJson(path.join(dir, "teams", `${t.id}.json`), {
      totals: { tot: t.tot || null, oppTot: t.oppTot || null, boxGames: t.boxGames || 0 },
      games: list.map(({ players, ...g }) => g),
      roster: rosters.get(t.id),
      ...shotsBy.get(t.id),
      ...floorBy.get(t.id),
      upcoming: games
        .filter((g) => g.state !== "final" && (g.home.seo === t.id || g.away.seo === t.id))
        .slice(0, 5)
        .map((g) => ({ id: g.id, date: g.date, tip: g.tip, state: g.state, network: g.network, home: g.home.seo === t.id, opp: g.home.seo === t.id ? g.away.seo : g.home.seo, oppName: g.home.seo === t.id ? g.away.short : g.home.short })),
    });
  }
  for (const t of teams) {
    delete t.tot;
    delete t.oppTot;
    delete t.poss;
  }
  teams.sort((a, b) => a.name.localeCompare(b.name));
  await writeJson(path.join(dir, "league.json"), {
    meta: { season, gender: genderKey, generatedAt, games: boxes.size, pbpGames: pbps.size, final: !isCurrent },
    shotAvg: leagueShots,
    teams,
    standings,
    ap,
    leaders,
    shotLeaders,
    scoreboard,
    opponents: Object.fromEntries([...info.values()].filter((t) => !d1Seo.has(t.seo)).map((t) => [t.seo, t.short])),
  });
  console.log(`   wrote ${teams.length} teams → public/data/${genderKey}/${season}/`);
  return { teams: teams.length, generatedAt };
}

function side(s) {
  const conf = (s.conferences && s.conferences[0]) || {};
  return {
    seo: s.names && s.names.seo,
    short: s.names && s.names.short,
    abbr: s.names && s.names.char6,
    score: s.score === "" ? null : Number(s.score),
    rank: s.rank ? Number(s.rank) : null,
    seed: s.seed || null,
    conf: conf.conferenceSeo || "",
  };
}

// --- schedule-adjusted ratings ---------------------------------------------
//
// KenPom-style. A game's raw offensive efficiency (points per 100 possessions)
// says as much about the defense it came against as about the offense, so each
// team's adjusted offense is the average of its game efficiencies, each scaled
// by how good the opposing defense is relative to D1 average:
//
//   adjO(team) = mean over games of  offEff(game) × avgEff / adjD(opponent)
//   adjD(team) = mean over games of  defEff(game) × avgEff / adjO(opponent)
//   adjT(team) = mean over games of  pace(game)   × avgPace / adjT(opponent)
//
// Every team's rating depends on every other's, so the formulas are applied
// over and over until the numbers stop moving. AdjEM = adjO − adjD is the
// expected margin per 100 possessions against an average D1 team on a neutral
// floor.
//
// Details:
// - Home court is worth about 1.4% of efficiency to each side, so a home
//   team's offense is scaled down and its defense up (and the reverse away).
//   ncaa.com's scoreboard doesn't flag neutral sites, so a neutral-site game
//   is treated as a home game for whichever team ncaa.com lists at home.
// - Only games between two D1 teams count; a win over a non-D1 school says
//   nothing about where a team sits in D1 (KenPom drops them too).
// - Each team starts with PRIOR_GAMES worth of a D1-average game, which keeps
//   a team with only a handful of D1 games from sitting at the extremes on two
//   lopsided results. It washes out as the season goes on.
// - No recency weighting and no preseason prior: every game counts the same.
const HOME_EDGE = 0.014;
const PRIOR_GAMES = 1.5;

function adjustRatings(teams, teamGames) {
  const rows = new Map();
  let effSum = 0, paceSum = 0, n = 0;
  for (const [seo, list] of teamGames) {
    const mine = [];
    for (const g of list) {
      if (!teamGames.has(g.opp) || !g.t || !g.o || !g.t.fga || !g.o.fga) continue;
      const poss = (POSS(g.t) + POSS(g.o)) / 2;
      if (!(poss > 0) || !(g.min > 0)) continue;
      const oe = (100 * g.pts) / poss;
      const de = (100 * g.oppPts) / poss;
      const pace = (poss / g.min) * LEAGUE.regulationMinutes;
      effSum += oe;
      paceSum += pace;
      n++;
      mine.push({
        opp: g.opp,
        conf: g.home,
        oe: oe * (g.home ? 1 - HOME_EDGE : 1 + HOME_EDGE),
        de: de * (g.home ? 1 + HOME_EDGE : 1 - HOME_EDGE),
        pace,
      });
    }
    rows.set(seo, mine);
  }
  if (!n) return;
  const avgE = effSum / n, avgP = paceSum / n;

  const blend = (vals, avg) => (vals.reduce((a, v) => a + v, 0) + PRIOR_GAMES * avg) / (vals.length + PRIOR_GAMES);
  let O = new Map(), D = new Map(), T = new Map();
  for (const seo of rows.keys()) {
    O.set(seo, avgE);
    D.set(seo, avgE);
    T.set(seo, avgP);
  }
  for (let it = 0; it < 200; it++) {
    const nO = new Map(), nD = new Map(), nT = new Map();
    let delta = 0;
    for (const [seo, mine] of rows) {
      nO.set(seo, blend(mine.map((r) => (r.oe * avgE) / D.get(r.opp)), avgE));
      nD.set(seo, blend(mine.map((r) => (r.de * avgE) / O.get(r.opp)), avgE));
      nT.set(seo, blend(mine.map((r) => (r.pace * avgP) / T.get(r.opp)), avgP));
      delta = Math.max(delta, Math.abs(nO.get(seo) - O.get(seo)), Math.abs(nD.get(seo) - D.get(seo)));
    }
    // Re-center so the D1 average stays the D1 average rather than drifting.
    const mO = mean([...nO.values()]), mD = mean([...nD.values()]);
    for (const k of nO.keys()) {
      nO.set(k, (nO.get(k) * avgE) / mO);
      nD.set(k, (nD.get(k) * avgE) / mD);
    }
    O = nO; D = nD; T = nT;
    if (delta < 1e-4) break;
  }

  const confOf = new Map(teams.map((t) => [t.id, t.conf]));
  const em = (seo) => O.get(seo) - D.get(seo);
  for (const t of teams) {
    const mine = rows.get(t.id) || [];
    if (!mine.length) continue;
    t.adjO = r1(O.get(t.id));
    t.adjD = r1(D.get(t.id));
    t.adjEM = r1(em(t.id));
    t.adjT = r1(T.get(t.id));
    // Strength of schedule: the average AdjEM of the D1 teams played, overall
    // and outside the conference.
    t.sos = r1(mean(mine.map((r) => em(r.opp))));
    const nc = mine.filter((r) => confOf.get(r.opp) !== t.conf);
    t.ncSos = nc.length ? r1(mean(nc.map((r) => em(r.opp)))) : null;
    t.d1Games = mine.length;
  }
}
const mean = (v) => v.reduce((a, x) => a + x, 0) / (v.length || 1);

// --- aggregation ------------------------------------------------------------
const POSS = (s) => s.fga - s.oreb + s.tov + 0.475 * s.fta;
const r1 = (n) => Math.round(n * 10) / 10;
const r3 = (n) => Math.round(n * 1000) / 1000;

function sumStats(list, key) {
  const out = Object.fromEntries(Object.keys(STAT_KEYS).map((k) => [k, 0]));
  for (const g of list) for (const k in out) out[k] += g[key][k] || 0;
  return out;
}

/** Season totals, per-game and per-possession numbers for one team. */
function aggregate(list) {
  const withBox = list.filter((g) => g.t && g.o && g.t.fga > 0 && g.o.fga > 0);
  const gp = list.length;
  if (!gp) return { ppg: null, oppg: null, diff: null };
  const ppg = list.reduce((a, g) => a + g.pts, 0) / gp;
  const oppg = list.reduce((a, g) => a + g.oppPts, 0) / gp;
  const base = { ppg: r1(ppg), oppg: r1(oppg), diff: r1(ppg - oppg) };
  if (!withBox.length) return base;

  const t = sumStats(withBox, "t");
  const o = sumStats(withBox, "o");
  const poss = withBox.reduce((a, g) => a + (POSS(g.t) + POSS(g.o)) / 2, 0);
  const minutes = withBox.reduce((a, g) => a + g.min, 0);
  const n = withBox.length;
  const tDreb = t.reb - t.oreb, oDreb = o.reb - o.oreb;
  return {
    ...base,
    ortg: r1((100 * t.pts) / poss),
    drtg: r1((100 * o.pts) / poss),
    net: r1((100 * (t.pts - o.pts)) / poss),
    pace: r1((poss / minutes) * LEAGUE.regulationMinutes),
    // Four factors, ours and the opponents'.
    efg: r3((t.fgm + 0.5 * t.fg3m) / t.fga),
    tovPct: r3(t.tov / poss),
    orbPct: r3(t.oreb / (t.oreb + oDreb)),
    ftr: r3(t.fta / t.fga),
    oEfg: r3((o.fgm + 0.5 * o.fg3m) / o.fga),
    oTovPct: r3(o.tov / poss),
    drbPct: r3(tDreb / (tDreb + o.oreb)),
    oFtr: r3(o.fta / o.fga),
    fgPct: r3(t.fgm / t.fga),
    fg3Pct: r3(t.fg3a ? t.fg3m / t.fg3a : 0),
    fg3Rate: r3(t.fg3a / t.fga),
    ftPct: r3(t.fta ? t.ftm / t.fta : 0),
    oFgPct: r3(o.fgm / o.fga),
    oFg3Pct: r3(o.fg3a ? o.fg3m / o.fg3a : 0),
    rpg: r1(t.reb / n),
    apg: r1(t.ast / n),
    spg: r1(t.stl / n),
    bpg: r1(t.blk / n),
    tpg: r1(t.tov / n),
    astPct: r3(t.ast / t.fgm),
    boxGames: n,
    tot: t,
    oppTot: o,
    poss: r1(poss),
  };
}

/** Every player who appeared for a team: season line, per-game line, game log. */
// [made, attempted] per zone and rim kind.
function blankShots() {
  return Object.fromEntries([...ZONES, ...RIM_KINDS].map((z) => [z, [0, 0]]));
}
function addShots(into, p) {
  for (const z of [...ZONES, ...RIM_KINDS]) {
    if (!p[z]) continue;
    into[z][0] += p[z][0];
    into[z][1] += p[z][1];
  }
}

function buildRoster(list, agg) {
  const by = new Map();
  list.forEach((g, gi) => {
    for (const p of g.players) {
      const played = p.min > 0 || p.fga > 0 || p.fta > 0 || p.pts > 0 || p.reb > 0;
      let e = by.get(p.name);
      if (!e) {
        e = { name: p.name, num: p.num, pos: p.pos, year: p.year, gp: 0, gs: 0, tot: Object.fromEntries([...Object.keys(STAT_KEYS), "min"].map((k) => [k, 0])), log: [] };
        by.set(p.name, e);
      }
      // Latest box score wins for jersey / position / class.
      if (p.num != null) e.num = p.num;
      if (p.pos) e.pos = p.pos;
      if (p.year) e.year = p.year;
      if (!played) continue;
      e.gp++;
      if (p.starter) e.gs++;
      for (const k in e.tot) e.tot[k] += p[k] || 0;
      e.log.push({
        g: gi, min: p.min, pts: p.pts, reb: p.reb, oreb: p.oreb, ast: p.ast, stl: p.stl, blk: p.blk, tov: p.tov, pf: p.pf,
        fgm: p.fgm, fga: p.fga, fg3m: p.fg3m, fg3a: p.fg3a, ftm: p.ftm, fta: p.fta, gs: p.starter ? 1 : 0,
      });
    }
  });
  const T = agg.tot;
  const teamMin = list.reduce((a, g) => a + g.min, 0);
  const roster = [...by.values()]
    .filter((e) => e.gp > 0)
    .map((e) => {
      const s = e.tot;
      const per = (k) => r1(s[k] / e.gp);
      const tsa = s.fga + 0.44 * s.fta;
      // Usage: the share of team plays a player used while on the floor.
      const usg = T && s.min > 0
        ? r3(((s.fga + 0.44 * s.fta + s.tov) * teamMin) / (s.min * (T.fga + 0.44 * T.fta + T.tov)))
        : null;
      return {
        name: e.name,
        num: e.num,
        pos: e.pos,
        year: e.year,
        gp: e.gp,
        gs: e.gs,
        min: per("min"),
        pts: per("pts"),
        reb: per("reb"),
        oreb: per("oreb"),
        ast: per("ast"),
        stl: per("stl"),
        blk: per("blk"),
        tov: per("tov"),
        pf: per("pf"),
        fgm: per("fgm"),
        fga: per("fga"),
        fg3m: per("fg3m"),
        fg3a: per("fg3a"),
        ftm: per("ftm"),
        fta: per("fta"),
        fgPct: s.fga ? r3(s.fgm / s.fga) : null,
        fg3Pct: s.fg3a ? r3(s.fg3m / s.fg3a) : null,
        ftPct: s.fta ? r3(s.ftm / s.fta) : null,
        efg: s.fga ? r3((s.fgm + 0.5 * s.fg3m) / s.fga) : null,
        ts: tsa ? r3(s.pts / (2 * tsa)) : null,
        usg,
        astTo: s.tov ? r1(s.ast / s.tov) : null,
        ptsShare: T && T.pts ? r3(s.pts / T.pts) : null,
        tot: s,
        log: e.log,
      };
    })
    .sort((a, b) => b.min * b.gp - a.min * a.gp);
  return roster;
}

// --- main -------------------------------------------------------------------
const started = Date.now();
const indexFile = path.join(OUT, "index.json");
const index = (await readJson(indexFile)) || { currentSeason: LEAGUE.currentSeason, genders: {} };
index.currentSeason = LEAGUE.currentSeason;
for (const g of genders) {
  const result = await run(g);
  const entry = index.genders[g] || { seasons: [] };
  entry.seasons = [...new Set([...entry.seasons.map((s) => s.season), season])]
    .sort((a, b) => b - a)
    .map((s) => (s === season ? { season, teams: result.teams } : entry.seasons.find((x) => x.season === s)));
  index.genders[g] = entry;
}
index.generatedAt = new Date().toISOString();
await writeJson(indexFile, index);
console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)}s, ${requests} API requests.`);
