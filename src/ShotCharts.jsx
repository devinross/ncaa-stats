import React, { useMemo, useState } from "react";
import { C, FONT_DISPLAY } from "./palette";
import AssistBubbles from "./AssistBubbles.jsx";
import { Section, Pills } from "./ui.jsx";

// ---------------------------------------------------------------------------
// Shot zones, shot types and the assist network — all from ncaa.com's
// play-by-play (see scripts/pbp.mjs), which describes every shot in words but
// gives no court coordinates. So there are no shot dots: the court is split
// into the three zones the words can place a shot in.
//
//   At the rim   layups, dunks, tip-ins, hook shots
//   Mid-range    two-point jumpers (and floaters, fadeaways)
//   Three        every three
//
// Data shapes (team bundle):
//   shots   { games, defGames, of, off, def, players: { <name>: zones } }
//   assists { games, scheduled, web: { players: [[id, name, assists]], links: [[from, to, twos, threes]] } | null }
// where zones = { rim, mid, three, layup, dunk, tip, hook } each [made, attempted],
// and league.shotAvg is the same zones summed over every D1 team.
// ---------------------------------------------------------------------------

const ZONES = [
  ["rim", "At the rim"],
  ["mid", "Mid-range"],
  ["three", "Three"],
];
const KINDS = [
  ["layup", "Layups"],
  ["dunk", "Dunks"],
  ["tip", "Tip-ins"],
  ["hook", "Hook shots"],
  ["mid", "2-pt jumpers"],
  ["three", "Threes"],
];

const r1 = (n) => Math.round(n * 10) / 10;
const pctOf = ([m, a] = [0, 0]) => (a > 0 ? (m / a) * 100 : null);
const attempts = (z) => (z ? ZONES.reduce((s, [k]) => s + ((z[k] && z[k][1]) || 0), 0) : 0);
const shareOf = (z, k) => {
  const all = attempts(z);
  return all && z[k] ? (z[k][1] / all) * 100 : null;
};
const sign = (n) => (n > 0 ? `+${r1(n)}` : `${r1(n)}`);

function hexLerp(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const mix = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((1 << 24) | (mix(16) << 16) | (mix(8) << 8) | mix(0)).toString(16).slice(1)}`;
}

/** "From 11 of 12 games" — the denominator under every chart here. */
export function Coverage({ games, of, children }) {
  return (
    <p style={{ fontSize: 12, color: C.MUTE, margin: "0 0 12px", lineHeight: 1.5 }}>
      {children} From <strong style={{ color: C.TXT }}>{games}</strong> of {of} games
      {games < of ? " — the rest had play-by-play that didn't match the box score, or none at all." : "."}
    </p>
  );
}

// ----- the court -------------------------------------------------------------
// Court units: 0–500 × 0–470, ten to the foot, hoop at (250, 425). Schematic:
// the arc is drawn at about the college line (22ft 1¾in) and the lane at 12ft.

const PATHS = [
  ["three", "M0,0 L0,470 L52,470 L52,330 Q250,70 448,330 L448,470 L500,470 L500,0 Z"],
  ["mid", "M52,330 L52,470 L448,470 L448,330 Q250,70 52,330 Z"],
  ["rim", "M190,280 L310,280 L310,470 L190,470 Z"],
];
const LABEL_AT = { three: [250, 92], mid: [250, 228], rim: [250, 372] };

export function ZoneCourt({ zones, avg, baseDesc = "the D1 average" }) {
  const [mode, setMode] = useState("eff");
  const total = attempts(zones);
  const baseTotal = attempts(avg);
  if (!total) return null;

  const fillFor = (k) => {
    const z = zones[k];
    const b = avg && avg[k];
    if (!z || !z[1]) return mode === "vol" ? { fill: C.SHOT_COLD, opacity: 0.7 } : { fill: C.PANEL_2, opacity: 0.3 };
    if (mode === "vol") {
      if (!b || !b[1] || !baseTotal) return { fill: C.PANEL_2, opacity: 0.55 };
      const ratio = z[1] / total / (b[1] / baseTotal);
      const t = Math.max(-1, Math.min(1, Math.log2(ratio) / Math.log2(1.5)));
      return { fill: t >= 0 ? hexLerp(C.PANEL_2, C.SHOT_HOT, t) : hexLerp(C.PANEL_2, C.SHOT_COLD, -t), opacity: 0.7 };
    }
    const lp = pctOf(b);
    if (lp == null) return { fill: C.PANEL_2, opacity: 0.55 };
    const t = Math.max(-1, Math.min(1, (pctOf(z) - lp) / 10));
    return { fill: t >= 0 ? hexLerp(C.PANEL_2, C.GOOD, t) : hexLerp(C.PANEL_2, C.BAD, -t), opacity: 0.7 };
  };

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Pills
          options={[{ key: "eff", label: "Efficiency" }, { key: "vol", label: "Volume" }]}
          value={mode}
          onChange={setMode}
        />
      </div>
      <svg viewBox="-8 0 516 470" width="100%" style={{ display: "block", maxWidth: 460, margin: "0 auto" }} role="img"
        aria-label={ZONES.map(([k, name]) => `${name}: ${zones[k] ? `${zones[k][0]} of ${zones[k][1]}` : "none"}`).join(", ")}>
        {PATHS.map(([k, d]) => {
          const { fill, opacity } = fillFor(k);
          return <path key={k} d={d} fill={fill} fillOpacity={opacity} />;
        })}
        <g fill="none" stroke={C.LINE} strokeWidth={2} strokeOpacity={0.9}>
          <rect x={1} y={1} width={498} height={468} rx={4} />
          <rect x={190} y={280} width={120} height={190} />
          <path d="M190,280 A60,60 0 0,0 310,280" />
          <path d="M52,470 L52,330 Q250,70 448,330 L448,470" strokeWidth={2.5} />
          <line x1={234} y1={432} x2={266} y2={432} strokeWidth={3} stroke={C.MUTE} />
          <circle cx={250} cy={425} r={5} stroke={C.MUTE} strokeWidth={2} />
        </g>
        {ZONES.map(([k, name]) => {
          const [x, y] = LABEL_AT[k];
          const z = zones[k] || [0, 0];
          const p = pctOf(z);
          const share = shareOf(zones, k);
          return (
            <g key={`l-${k}`} textAnchor="middle" style={{ pointerEvents: "none" }}>
              <text x={x} y={y - 14} fontSize={11} fontWeight={600} fill={C.MUTE}>{name}</text>
              <text x={x} y={y + 6} fontSize={19} fontWeight={700} fontFamily={FONT_DISPLAY} fill={C.TXT}>
                {p == null ? "—" : `${r1(p)}%`}
              </text>
              <text x={x} y={y + 22} fontSize={10.5} fill={C.MUTE}>
                {z[0]}/{z[1]}{share != null ? ` · ${Math.round(share)}% of shots` : ""}
              </text>
            </g>
          );
        })}
      </svg>
      <p style={{ fontSize: 11, color: C.MUTE, margin: "12px 2px 0", lineHeight: 1.5, textAlign: "center" }}>
        {mode === "eff"
          ? `Each zone shaded by FG% vs ${baseDesc} there: green above, red below.`
          : `Each zone shaded by its share of shots vs ${baseDesc}: red more often, blue less.`}
      </p>
    </div>
  );
}

// ----- shot types --------------------------------------------------------------

/** One row per kind of shot: share of attempts (bar, D1 tick) and FG%. */
export function ShotMix({ zones, avg, baseLabel = "D1" }) {
  const total = attempts(zones);
  const baseTotal = attempts(avg);
  if (!total) return null;
  // A kind the feed never uses (the men's feed files tip-ins as layups) isn't shown.
  const rows = KINDS.filter(([k]) => (avg && avg[k] && avg[k][1]) || (zones[k] && zones[k][1])).map(([k, label]) => {
    const z = zones[k] || [0, 0];
    const b = (avg && avg[k]) || [0, 0];
    return {
      k,
      label,
      z,
      share: (z[1] / total) * 100,
      baseShare: baseTotal ? (b[1] / baseTotal) * 100 : null,
      pct: pctOf(z),
      basePct: pctOf(b),
    };
  });
  const max = Math.max(...rows.map((r) => Math.max(r.share, r.baseShare || 0)), 1);
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(90px, 116px) 1fr 52px 124px", gap: 12, fontSize: 10.5, color: C.MUTE, letterSpacing: 1, textTransform: "uppercase", fontWeight: 600 }}>
        <span>Shot</span>
        <span style={{ whiteSpace: "nowrap" }}>Share · <span style={{ color: C.TXT }}>|</span> {baseLabel}</span>
        <span style={{ textAlign: "right" }}>FG%</span>
        <span style={{ textAlign: "right" }}>vs {baseLabel}</span>
      </div>
      {rows.map((r) => {
        const d = r.pct != null && r.basePct != null ? r.pct - r.basePct : null;
        return (
          <div key={r.k} style={{ display: "grid", gridTemplateColumns: "minmax(90px, 116px) 1fr 52px 124px", gap: 12, alignItems: "center", fontSize: 13 }}>
            <span style={{ fontWeight: 600 }}>{r.label}</span>
            <div style={{ position: "relative", height: 16 }}>
              <div style={{ position: "absolute", inset: "3px 0", background: C.PANEL_2, borderRadius: 6 }} />
              <div style={{ position: "absolute", left: 0, top: 3, bottom: 3, width: `${(r.share / max) * 100}%`, background: `linear-gradient(90deg, ${C.ACCENT}, ${C.BRAND})`, borderRadius: 6 }} />
              {r.baseShare != null && (
                <div title={`${baseLabel}: ${r1(r.baseShare)}%`} style={{ position: "absolute", left: `calc(${(r.baseShare / max) * 100}% - 1px)`, top: 0, bottom: 0, width: 2, background: C.TXT, borderRadius: 1 }} />
              )}
              <span style={{ position: "absolute", left: `calc(${(r.share / max) * 100}% + 6px)`, top: -1, fontSize: 11, fontFamily: FONT_DISPLAY, color: C.MUTE, whiteSpace: "nowrap" }}>
                {Math.round(r.share)}%
              </span>
            </div>
            <span style={{ textAlign: "right", fontFamily: FONT_DISPLAY, fontWeight: 600 }}>{r.pct == null ? "—" : `${r1(r.pct)}`}</span>
            <span style={{ textAlign: "right", whiteSpace: "nowrap", fontFamily: FONT_DISPLAY, fontWeight: 600, color: d == null ? C.MUTE : d >= 0 ? C.GOOD : C.LOSS_FG }}>
              {d == null ? "—" : sign(d)}
              <span style={{ color: C.MUTE, fontWeight: 400, fontSize: 11 }}> · {r.z[0]}/{r.z[1]}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ----- team sections ---------------------------------------------------------------

export function TeamShots({ team, shots, avg }) {
  const [side, setSide] = useState("off");
  if (!shots || !shots.games) return null;
  const zones = side === "off" ? shots.off : shots.def;
  const games = side === "off" ? shots.games : shots.defGames;
  return (
    <Section boxed title={`${team.name} shot profile`} hint="from play-by-play · vs the D1 average">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <Pills options={[{ key: "off", label: "Their shots" }, { key: "def", label: "Opponents' shots" }]} value={side} onChange={setSide} />
      </div>
      <Coverage games={games} of={shots.of}>
        {side === "off" ? "Every field goal attempt, by where and how it was taken." : "What opponents got against this defense."}
      </Coverage>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 28, alignItems: "start" }}>
        <ZoneCourt zones={zones} avg={avg} />
        <div>
          <ShotMix zones={zones} avg={avg} />
          <p style={{ fontSize: 12, color: C.MUTE, margin: "16px 2px 0", lineHeight: 1.5 }}>
            ncaa.com's play-by-play names every shot but doesn't say where on the floor it was taken, so
            shots are placed by kind: layups, dunks, tip-ins and hooks <strong style={{ color: C.TXT }}>at the rim</strong>,
            other twos as <strong style={{ color: C.TXT }}>mid-range</strong>.
          </p>
        </div>
      </div>
    </Section>
  );
}

export function AssistNetwork({ assists, roster, team, women }) {
  if (women) return null; // the women's feed doesn't record assists
  const web = assists && assists.web;
  if (!web || !web.players || !web.players.length) return null;
  return (
    <Section boxed title="Assist network · who sets up whom" hint="bubble size = assists · pick a passer">
      <Coverage games={assists.games} of={assists.scheduled}>Every assisted basket, by who passed and who finished.</Coverage>
      <AssistBubbles web={web} roster={roster} team={team} />
    </Section>
  );
}

// ----- player page ---------------------------------------------------------------

/** A player's passes and finishes: who they set up most, and who sets them up. */
function Partners({ assists, name, playerHref, onGo }) {
  const links = (assists && assists.web && assists.web.links) || [];
  const to = links.filter((l) => l[0] === name).map(([, n, two, three]) => ({ n, two, three, t: two + three })).sort((a, b) => b.t - a.t);
  const from = links.filter((l) => l[1] === name).map(([n, , two, three]) => ({ n, two, three, t: two + three })).sort((a, b) => b.t - a.t);
  if (!to.length && !from.length) return null;
  const List = ({ title, rows }) => {
    const max = Math.max(1, ...rows.map((r) => r.t));
    return (
      <div>
        <div style={{ fontSize: 10.5, color: C.MUTE, letterSpacing: 1, textTransform: "uppercase", fontWeight: 600, marginBottom: 10 }}>{title}</div>
        {rows.length ? rows.slice(0, 6).map((r) => (
          <div key={r.n} style={{ marginBottom: 9 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 3 }}>
              <a href={playerHref(r.n)} onClick={(e) => { e.preventDefault(); onGo(playerHref(r.n)); }} style={{ color: C.TXT, fontWeight: 600, textDecoration: "none" }}>{r.n}</a>
              <span style={{ fontFamily: FONT_DISPLAY, color: C.MUTE, fontSize: 12 }}>{r.t} <span style={{ opacity: 0.7 }}>· {r.three} for 3</span></span>
            </div>
            <div style={{ height: 7, background: C.PANEL_2, borderRadius: 5, overflow: "hidden" }}>
              <div style={{ width: `${(r.t / max) * 100}%`, height: "100%", background: `linear-gradient(90deg, ${C.ACCENT}, ${C.BRAND})`, borderRadius: 5 }} />
            </div>
          </div>
        )) : <p style={{ fontSize: 13, color: C.MUTE, margin: 0 }}>None yet.</p>}
      </div>
    );
  };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 28 }}>
      <List title="Assists to" rows={to} />
      <List title="Assisted by" rows={from} />
    </div>
  );
}

export function PlayerShots({ player, shots, assists, avg, women, playerHref, onGo }) {
  const zones = shots && shots.players && shots.players[player.name];
  const hasShots = attempts(zones) > 0;
  const hasLinks = !women && assists && assists.web && assists.web.links.some((l) => l[0] === player.name || l[1] === player.name);
  if (!hasShots && !hasLinks) return null;
  return (
    <>
      {hasShots && (
        <Section boxed title="Shot profile" hint="from play-by-play · vs the D1 average">
          <Coverage games={shots.games} of={shots.of}>Every field goal attempt, by where and how it was taken.</Coverage>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 28, alignItems: "start" }}>
            <ZoneCourt zones={zones} avg={avg} />
            <ShotMix zones={zones} avg={avg} />
          </div>
        </Section>
      )}
      {hasLinks && (
        <Section boxed title="Passing partners" hint="assisted baskets, both ways">
          <Coverage games={assists.games} of={assists.scheduled}>Made baskets this player assisted, and assists they finished.</Coverage>
          <Partners assists={assists} name={player.name} playerHref={playerHref} onGo={onGo} />
        </Section>
      )}
    </>
  );
}
