// ---------------------------------------------------------------------------
// Play-by-play: ncaa.com's text feed -> shot types, shot zones and assists.
//
// ncaa.com publishes play-by-play in two formats, depending on the stats
// vendor behind the game (in practice: men's games use A, women's games B):
//
//   A  "Bol Dengdit makes two point layup (Marcus Adams Jr. assists)"
//      "Chance Trujillo misses three point jump shot"
//      Every field goal names its value (two / three point), its kind (layup,
//      dunk, tip shot, hook shot, jump shot…) and, when made, the assister.
//
//   B  "Layup MISSED by Butler's Taya Ellis."
//      "Jumper by Oral Roberts's Preslee Hartsock."
//      The kind only, and no assists. Threes are almost always just "Jumper",
//      so a B game can say how many of a player's shots were at the rim, but
//      not which of their jumpers were threes. The box score can: it has each
//      player's 3PA and 3PM, and every three is a jumper, so per player
//      two-point jumpers = jumpers − box-score threes (makes likewise).
//
// Both formats list many plays twice — once plain and once annotated, once
// with a trailing period and once without, or once with the name and verb run
// together ("Trujillomisses"). Duplicates are merged on (period, clock,
// shooter, result, kind) within a few rows of each other.
//
// Players are matched to a team through the box score's rosters, never the
// row's team id, which is unreliable.
//
// Every team-game is checked against its box score before it counts: its
// attempts and makes have to come within 2 of the box score's, and in an A
// game its threes too. A team-game that misses is left out, and the coverage
// line under each chart ("from 9 of 11 games") says so. Assists count only
// when the feed's assist total also matches.
// ---------------------------------------------------------------------------

/** The three zones a shot is put in: at the rim, two-point jumper, three. */
export const ZONES = ["rim", "mid", "three"];
/** Finer kinds within the rim zone (A games only). */
export const RIM_KINDS = ["layup", "dunk", "tip", "hook"];

/** ncaa-api play-by-play -> what's cached: [[period, [[clock, text], …]], …]. */
export function slimPbp(raw) {
  return (raw.periods || []).map((p) => [
    Number(p.periodNumber) || 0,
    (p.playbyplayStats || []).map((e) => [e.clock || "", String(e.homeText || e.visitorText || e.eventDescription || "")]),
  ]);
}

const clean = (s) =>
  String(s || "")
    .replace(/\s+/g, " ")
    .replace(/\.\s*$/, "")
    .trim();

/** "Marcus Adams Jr." / "Adams Jr., Marcus" -> "marcus adams jr" */
export function personKey(name) {
  let n = String(name || "").trim();
  const comma = /^([^,]+),\s*([^,]+)$/.exec(n);
  if (comma && !/^(jr|sr|ii|iii|iv)\.?$/i.test(comma[2].trim())) n = `${comma[2]} ${comma[1]}`;
  return n
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.,'’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// A shot's kind, from the words describing it. Hooks count as rim shots: in
// college they're almost all taken from the post.
function kindOf(words) {
  const d = words.toLowerCase();
  if (/3 ?pointer|three/.test(d)) return "three";
  if (/dunk/.test(d)) return "dunk";
  if (/tip|putback|put back/.test(d)) return "tip";
  if (/layup|lay up|alley/.test(d)) return "layup";
  if (/hook/.test(d)) return "hook";
  return "jumper"; // jump shot, jumpshot, Jumper, 2 Pointer, floater, fadeaway…
}

// A: "<shooter> makes|misses two|three point <kind>[ (<assister> assists)]"
const RE_A = /^(.+?) ?(makes|misses) (two|three) point ([a-z\- ]+?)(?: \((.+?) assists\))?$/i;
// B: "<Kind>[ MISSED] by <Team>'s <shooter>"
const RE_B = /^(Jumper|Layup|Dunk|Tip ?In|Tip Shot|Tip|Hook Shot|Hook|Alley ?Oop|2 Pointer|3 Pointer|Three Pointer|Two Pointer)\s*(MISSED)?\s*by (.+?)'s? (.+)$/i;

/**
 * Read one game's (slim) play-by-play against its (slim) box score.
 *
 * Returns { format, teams: { <seo>: tally | null } } where a tally is
 *   { players: { <name>: { rim: [m, a], mid: [m, a], three: [m, a],
 *                          layup/dunk/tip/hook: [m, a] (A only) } },
 *     links: [[passer, scorer, isThree], …] | null }
 * links is null in B games and when the assists didn't check out; a null
 * tally means the team-game's shots didn't check out against the box score.
 */
export function readGame(slim, box) {
  // Roster lookup: person key -> { team, name } (the box score's spelling).
  const roster = new Map();
  for (const t of box.teams) for (const p of t.players) roster.set(personKey(p.name), { team: t.seo, name: p.name });
  const byLast = new Map();
  for (const [k, v] of roster) {
    const last = k.split(" ").slice(-1)[0];
    byLast.set(last, byLast.has(last) ? null : v);
  }
  const who = (name) => {
    const k = personKey(name);
    if (roster.has(k)) return roster.get(k);
    const parts = k.split(" ");
    for (let i = 1; i < parts.length; i++) {
      const tail = parts.slice(i).join(" ");
      if (roster.has(tail)) return roster.get(tail);
    }
    return byLast.get(parts[parts.length - 1]) || null;
  };

  const shots = [];
  let a = 0, b = 0;
  for (const [period, rows] of slim || []) {
    for (let i = 0; i < rows.length; i++) {
      const [clock, rawText] = rows[i];
      // "Trujillomisses" -> "Trujillo misses"
      const text = clean(rawText).replace(/([a-z.])(makes|misses) /g, "$1 $2 ");
      if (!text) continue;
      let shot = null;
      let m = RE_A.exec(text);
      if (m && !/free throw/i.test(m[4])) {
        a++;
        const three = m[3].toLowerCase() === "three";
        const kind = three ? "three" : kindOf(m[4]);
        shot = { p: who(m[1]), made: m[2].toLowerCase() === "makes", kind: kind === "three" ? (three ? "three" : "jumper") : kind, ast: m[5] ? who(m[5]) : null };
      } else if ((m = RE_B.exec(text))) {
        b++;
        shot = { p: who(m[4]), made: !m[2], kind: kindOf(m[1]), ast: null };
      }
      if (!shot || !shot.p) continue;
      const key = `${period}|${clock}|${shot.p.name}|${shot.made}|${shot.kind}`;
      const dup = shots.slice(-6).find((s) => s.key === key && i - s.row <= 6);
      if (dup) {
        if (!dup.ast && shot.ast) dup.ast = shot.ast;
        dup.row = i;
        continue;
      }
      shots.push({ key, row: i, ...shot });
    }
  }
  const format = a >= b ? "A" : "B";
  const near = (x, y) => Math.abs(x - y) <= 2;

  const teams = {};
  for (const t of box.teams) {
    const mine = shots.filter((s) => s.p.team === t.seo);
    const S = t.stats;
    const made = mine.filter((s) => s.made);
    const ok = mine.length > 0 && near(mine.length, S.fga) && near(made.length, S.fgm) &&
      (format === "B" || (near(mine.filter((s) => s.kind === "three").length, S.fg3a) && near(made.filter((s) => s.kind === "three").length, S.fg3m)));
    if (!ok) {
      teams[t.seo] = null;
      continue;
    }
    const players = {};
    const slot = (name) => (players[name] = players[name] || { rim: [0, 0], mid: [0, 0], three: [0, 0] });
    const add = (name, key, isMade) => {
      const p = slot(name);
      p[key] = p[key] || [0, 0];
      p[key][1]++;
      if (isMade) p[key][0]++;
    };
    const jumpers = new Map(); // B: name -> [made, att] of every jumper, threes included
    for (const s of mine) {
      if (RIM_KINDS.includes(s.kind)) {
        add(s.p.name, "rim", s.made);
        add(s.p.name, s.kind, s.made);
      } else if (format === "A") {
        add(s.p.name, s.kind === "three" ? "three" : "mid", s.made);
      } else {
        const j = jumpers.get(s.p.name) || [0, 0];
        j[1]++;
        if (s.made) j[0]++;
        jumpers.set(s.p.name, j);
      }
    }
    if (format === "B") {
      // Split each player's jumpers with the box score's threes.
      for (const bp of t.players) {
        const j = jumpers.get(bp.name) || [0, 0];
        if (!j[1] && !bp.fg3a) continue;
        const p3m = Math.min(bp.fg3m, j[0]), p3a = Math.min(bp.fg3a, j[1]);
        const p = slot(bp.name);
        p.three = [p3m, p3a];
        p.mid = [Math.max(0, j[0] - p3m), Math.max(0, j[1] - p3a)];
      }
      // Box-score threes that outnumber a player's jumpers mean the feed filed
      // a three under another kind, so the split can't be trusted.
      const threes = Object.values(players).reduce((x, p) => x + p.three[1], 0);
      if (!near(threes, S.fg3a)) {
        teams[t.seo] = null;
        continue;
      }
    }
    let links = null;
    if (format === "A") {
      const assisted = made.filter((s) => s.ast && s.ast.team === t.seo && s.ast.name !== s.p.name);
      if (near(assisted.length, S.ast)) links = assisted.map((s) => [s.ast.name, s.p.name, s.kind === "three" ? 1 : 0]);
    }
    teams[t.seo] = { players, links };
  }
  return { format, teams };
}
