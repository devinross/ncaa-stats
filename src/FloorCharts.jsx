import React, { useMemo, useState } from "react";
import { ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer } from "recharts";
import { C, FONT_DISPLAY, FONT_BODY } from "./palette";
import { Section, SortTable, Pills } from "./ui.jsx";
import { Coverage } from "./ShotCharts.jsx";

// ---------------------------------------------------------------------------
// Rotations and on/off — who's on the floor, and what happens when they are.
//
// Both come from the five on the floor, rebuilt from play-by-play: the box
// score's starters, then every "Subbing in / Subbing out" row (see readStints
// in scripts/pbp.mjs). A team-game only counts if its five stays five and the
// minutes it implies match the box score's.
//
// Team bundle shapes:
//   rotation { games, scheduled, players: [{ name, gp, starts, mpg, shifts, avgShift, firstIn, plus, mins: [% per minute] }] }
//   onOff    [{ name, gp, minOn, minOff, offOn, defOn, offOff, defOff, netOn, netOff, offDiff, defDiff, netDiff, plusMinus }]
//   lineups  [{ id, players: [name ×5], name: "A / B / C / D / E", gp, min, off, def, net, plus }] — top 20 by minutes, 5+ min
// ---------------------------------------------------------------------------

const firstName = (n) => String(n).trim().split(" ")[0];
const restName = (n) => {
  const parts = String(n).trim().split(" ");
  return parts.length > 1 ? parts.slice(1).join(" ") : parts[0];
};
const signed = (n) => (n == null ? "—" : `${n > 0 ? "+" : ""}${n}`);

// White → brand plum: one quantity, one hue.
function shade(pct) {
  if (pct <= 1) return C.PANEL_2;
  const e = Math.pow(Math.min(100, pct) / 100, 0.78);
  const from = [245, 240, 244], to = [58, 17, 54];
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * e)).join(",")})`;
}

// ----- rotation grid ---------------------------------------------------------------

export function RotationChart({ rotation, women, playerHref, onGo }) {
  const [hover, setHover] = useState(null);
  if (!rotation || !rotation.players || !rotation.games) return null;
  const minutes = rotation.players[0] ? rotation.players[0].mins.length : 40;
  const periodLen = women ? 10 : 20;
  const labels = women ? ["Q1", "Q2", "Q3", "Q4"] : ["1st half", "2nd half"];
  // Players who matter to the rotation: 5+ minutes a game, in a quarter of the games.
  const players = rotation.players.filter((p) => p.mpg >= 5 && p.gp >= Math.max(1, Math.ceil(rotation.games * 0.25)));
  const clock = (m) => {
    const p = Math.floor(m / periodLen);
    const left = periodLen - (m % periodLen);
    return `${labels[p]} ${left}:00–${left - 1}:00`;
  };
  const go = (name) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onGo(playerHref(name));
  };
  const th = { padding: "6px 8px", borderBottom: `1px solid ${C.LINE}`, color: C.MUTE, fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4, whiteSpace: "nowrap" };
  const td = { padding: "6px 8px", borderBottom: `1px solid ${C.LINE}`, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };

  return (
    <Section boxed title="Rotation pattern · who's on the floor, minute by minute" hint="darker = on the floor more often">
      <Coverage games={rotation.games} of={rotation.scheduled}>
        Each column is one minute of game time, shaded by the share of a player's own games they were on the floor for it.
        Rows that are mirror images of each other are substitution pairs.
      </Coverage>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, fontSize: 11, color: C.MUTE, flexWrap: "wrap" }}>
        <span>Share of games on floor</span>
        {[0, 25, 50, 75, 100].map((v) => (
          <span key={v} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 12, height: 12, borderRadius: 2, background: shade(v), border: `1px solid ${C.LINE}` }} />
            {v}%
          </span>
        ))}
      </div>
      <div className="scroll-x" style={{ overflowX: "auto" }}>
        <div style={{ minWidth: 640 }}>
          {players.map((p) => (
            <div key={p.name} style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center", marginBottom: 3 }}>
              <div style={{ fontSize: 12, textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={`${p.name}: ${p.gp} games, ${p.starts} starts`}>
                <a href={playerHref(p.name)} onClick={go(p.name)} style={{ color: C.TXT, textDecoration: "none", borderBottom: `1px solid ${C.LINE}` }}>
                  <span style={{ color: C.MUTE }}>{firstName(p.name).charAt(0)}. </span>
                  {restName(p.name)}
                </a>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${minutes}, 1fr)`, gap: 1.5 }}>
                {p.mins.map((v, m) => (
                  <div
                    key={m}
                    onMouseEnter={() => setHover({ p, m, v })}
                    onMouseLeave={() => setHover(null)}
                    style={{
                      height: 18,
                      background: shade(v),
                      borderRadius: 2,
                      marginLeft: m > 0 && m % periodLen === 0 ? 3 : 0,
                      outline: hover && hover.p === p && hover.m === m ? `2px solid ${C.BRAND}` : "none",
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
          <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, marginTop: 6 }}>
            <div />
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${labels.length}, 1fr)`, fontSize: 11, color: C.MUTE }}>
              {labels.map((q) => (
                <div key={q} style={{ textAlign: "center" }}>{q}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div style={{ minHeight: 20, marginTop: 10, fontSize: 12, color: C.MUTE, fontFamily: FONT_BODY }}>
        {hover ? (
          <>
            <span style={{ color: C.BRAND, fontWeight: 700, fontFamily: FONT_DISPLAY }}>{hover.p.name}</span>
            {" · "}{clock(hover.m)}{" · on the floor in "}
            <strong style={{ color: C.TXT }}>{hover.v}%</strong> of their {hover.p.gp} games
          </>
        ) : (
          "Hover a cell for the exact share."
        )}
      </div>
      <div className="scroll-x" style={{ overflowX: "auto", marginTop: 14 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 560 }}>
          <thead>
            <tr>
              {["Player", "GP", "Starts", "MPG", "Shifts/g", "Avg shift", "First in", "+/− per g"].map((h, i) => (
                <th key={h} style={{ ...th, textAlign: i === 0 ? "left" : "right" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.name}>
                <td style={{ ...td, textAlign: "left" }}>
                  <a href={playerHref(p.name)} onClick={go(p.name)} style={{ color: C.TXT, textDecoration: "none", fontWeight: 600 }}>{p.name}</a>
                </td>
                <td style={td}>{p.gp}</td>
                <td style={td}>{p.starts}</td>
                <td style={td}>{p.mpg}</td>
                <td style={td}>{p.shifts}</td>
                <td style={td}>{p.avgShift == null ? "—" : `${p.avgShift} min`}</td>
                <td style={{ ...td, color: p.firstIn == null ? C.MUTE : C.TXT }}>{p.firstIn == null ? "always starts" : `${p.firstIn} min`}</td>
                <td style={{ ...td, color: p.plus > 0 ? C.GOOD : p.plus < 0 ? C.LOSS_FG : C.MUTE }}>{signed(p.plus)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 11, color: C.MUTE, margin: "8px 2px 0", lineHeight: 1.5 }}>
        A shift is one unbroken stretch on the floor. "First in" is the average game time of a player's first appearance
        in the games they came off the bench. Players under 5 minutes a game, or in under a quarter of the team's games,
        are left out of the grid. Overtime counts in the numbers but not the grid.
      </p>
    </Section>
  );
}

// ----- on/off --------------------------------------------------------------------

function domain(values) {
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const pad = Math.max(2, (hi - lo) * 0.18);
  return [Math.floor(lo - pad), Math.ceil(hi + pad)];
}

function OnOffTip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  const row = (label, val, color) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
      <span style={{ color: C.MUTE }}>{label}</span>
      <span style={{ color: color || C.TXT, fontWeight: 700 }}>{val}</span>
    </div>
  );
  return (
    <div style={{ background: C.PANEL, border: `1px solid ${C.LINE}`, borderRadius: 10, padding: "10px 12px", fontSize: 12, minWidth: 200 }}>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: C.BRAND, marginBottom: 6 }}>{d.name}</div>
      {row("Offense on − off", `${signed(d.offDiff)} / 100`, d.offDiff >= 0 ? C.GOOD : C.BAD)}
      {row("Defense on − off", `${signed(d.defDiff)} / 100`, d.defDiff <= 0 ? C.GOOD : C.BAD)}
      {row("Net on − off", `${signed(d.netDiff)} / 100`, d.netDiff >= 0 ? C.GOOD : C.BAD)}
      {row("Minutes on / off", `${d.minOn} / ${d.minOff}`)}
    </div>
  );
}

export function OnOffChart({ onOff, games, scheduled, playerHref, onGo }) {
  const [view, setView] = useState("chart");
  // An on/off split over a few minutes is noise: at least 4 minutes a game
  // covered, and some time off the floor to compare against.
  const rows = useMemo(
    () => (onOff || []).filter((p) => p.netDiff != null && p.minOn >= Math.max(40, games * 4) && p.minOff >= 20),
    [onOff, games]
  );
  if (!rows.length) return null;
  const data = rows.map((p) => ({ ...p, x: p.offDiff, y: p.defDiff }));
  const xDom = domain(data.map((d) => d.x));
  const yDom = domain(data.map((d) => d.y));
  const renderDot = ({ cx, cy, payload }) => {
    if (cx == null || cy == null) return null;
    const r = 5 + Math.min(9, Math.sqrt(payload.minOn) / 3);
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill={payload.netDiff >= 0 ? C.GOOD : C.BAD} fillOpacity={0.55} stroke={payload.netDiff >= 0 ? C.GOOD : C.BAD} strokeWidth={1.5} />
        <text x={cx} y={cy - r - 4} textAnchor="middle" fontSize={10.5} fill={C.TXT} fontFamily={FONT_BODY}>
          {restName(payload.name)}
        </text>
      </g>
    );
  };
  const columns = [
    { key: "name", label: "Player", align: "left", sticky: true, best: "alpha", value: (p) => p.name, cell: (p) => <a href={playerHref(p.name)} onClick={(e) => { e.preventDefault(); onGo(playerHref(p.name)); }} style={{ color: C.TXT, fontWeight: 600, textDecoration: "none" }}>{p.name}</a> },
    { key: "minOn", label: "MIN ON", best: "high", cell: (p) => p.minOn },
    { key: "netOn", label: "NET ON", best: "high", cell: (p) => signed(p.netOn) },
    { key: "netOff", label: "NET OFF", best: "high", cell: (p) => signed(p.netOff) },
    { key: "netDiff", label: "ON − OFF", best: "high", cell: (p) => signed(p.netDiff), color: (p) => (p.netDiff >= 0 ? C.GOOD : C.LOSS_FG), weight: 700 },
    { key: "offDiff", label: "OFF Δ", title: "Offense on − off, points per 100", best: "high", cell: (p) => signed(p.offDiff) },
    { key: "defDiff", label: "DEF Δ", title: "Defense on − off, points allowed per 100 (lower is better)", best: "low", cell: (p) => signed(p.defDiff) },
    { key: "plusMinus", label: "+/−", best: "high", cell: (p) => signed(p.plusMinus) },
  ];
  return (
    <Section boxed title="On/off impact" hint="per 100 possessions · team with them on the floor vs off">
      <Coverage games={games} of={scheduled}>
        How the team scores and defends with each player on the floor, against when they sit. Possessions are estimated from each game's pace.
      </Coverage>
      <div style={{ marginBottom: 12 }}>
        <Pills options={[{ key: "chart", label: "Chart" }, { key: "table", label: "Table" }]} value={view} onChange={setView} />
      </div>
      {view === "chart" ? (
        <>
          <ResponsiveContainer width="100%" height={380}>
            <ScatterChart margin={{ top: 20, right: 24, bottom: 30, left: 8 }}>
              <CartesianGrid stroke={C.LINE} strokeDasharray="3 3" />
              <XAxis type="number" dataKey="x" domain={xDom} tick={{ fontSize: 11, fill: C.MUTE }} label={{ value: "Offense on − off (pts / 100) →", position: "insideBottom", offset: -16, fontSize: 11, fill: C.MUTE }} />
              <YAxis type="number" dataKey="y" domain={yDom} reversed tick={{ fontSize: 11, fill: C.MUTE }} label={{ value: "← Defense on − off (better ↑)", angle: -90, position: "insideLeft", fontSize: 11, fill: C.MUTE, dy: 70 }} />
              <ZAxis type="number" dataKey="minOn" range={[60, 60]} />
              <ReferenceLine x={0} stroke={C.MUTE} strokeOpacity={0.5} />
              <ReferenceLine y={0} stroke={C.MUTE} strokeOpacity={0.5} />
              <Tooltip content={<OnOffTip />} cursor={false} />
              <Scatter data={data} shape={renderDot} />
            </ScatterChart>
          </ResponsiveContainer>
          <p style={{ fontSize: 11, color: C.MUTE, margin: "4px 2px 0", lineHeight: 1.5, textAlign: "center" }}>
            Right = the offense is better with them on · up = the defense is better · green = net positive · dot size = minutes.
          </p>
        </>
      ) : (
        <SortTable columns={columns} rows={rows} initialSort="netDiff" rowKey={(p) => p.name} minWidth={640} />
      )}
      <p style={{ fontSize: 11, color: C.MUTE, margin: "10px 2px 0", lineHeight: 1.5 }}>
        On/off is noisy over a college season and tangled with who a player shares the floor with; read big gaps as a
        hint, not a verdict. Players under {Math.max(40, games * 4)} minutes on the floor are left out.
      </p>
    </Section>
  );
}

// ----- lineups ------------------------------------------------------------------

export function LineupsChart({ lineups, games, scheduled }) {
  const [view, setView] = useState("used");
  const list = (lineups || []).filter((l) => l.net != null);
  if (!list.length) return null;
  // Net rating over a handful of minutes is noise: ranking by it needs a
  // minute a game covered (10 at least).
  const MIN_RANKED = Math.max(10, games);
  const ranked = list.filter((l) => l.min >= MIN_RANKED);
  const rows = view === "net" && ranked.length > 1 ? ranked.slice().sort((a, b) => b.net - a.net).slice(0, 10) : list.slice(0, 8);
  const maxAbsNet = Math.max(1, ...rows.map((l) => Math.abs(l.net)));
  const options = [{ key: "used", label: "Most used" }];
  if (ranked.length > 1) options.push({ key: "net", label: "By net rating" });
  return (
    <Section boxed title="Lineups" hint="five-man units · net = points per 100 possessions">
      <Coverage games={games} of={scheduled}>
        Every five that shared the floor, rebuilt from play-by-play substitutions.
      </Coverage>
      {options.length > 1 && (
        <div style={{ marginBottom: 6 }}>
          <Pills options={options} value={view} onChange={setView} />
        </div>
      )}
      {rows.map((l, i) => {
        const w = Math.min(50, (Math.abs(l.net) / maxAbsNet) * 50);
        const good = l.net >= 0;
        return (
          <div key={l.id} className="lineup-row" title={l.players.join(", ")} style={{ display: "grid", gridTemplateColumns: "22px minmax(0, 1fr) 62px minmax(70px, 130px)", gap: 12, alignItems: "center", padding: "11px 0", borderBottom: i < rows.length - 1 ? `1px solid ${C.LINE}55` : "none" }}>
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: C.MUTE, fontSize: 13 }}>{i + 1}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.35, overflowWrap: "anywhere" }}>{l.name}</div>
              <div style={{ fontSize: 11, color: C.MUTE }}>
                {l.min} min · {l.gp} GP · OFF {l.off} / DEF {l.def} · {signed(l.plus)}
              </div>
            </div>
            <div style={{ textAlign: "right", fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 18, color: good ? C.GOOD : C.BAD }}>{signed(l.net)}</div>
            <div style={{ position: "relative", height: 8, background: C.PANEL_2, borderRadius: 6 }}>
              <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 1, background: C.MUTE, opacity: 0.5 }} />
              <div style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 6, background: good ? C.GOOD : C.BAD, left: good ? "50%" : `${50 - w}%`, width: `${w}%` }} />
            </div>
          </div>
        );
      })}
      <p style={{ fontSize: 11, color: C.MUTE, margin: "10px 2px 0", lineHeight: 1.5 }}>
        {view === "net" && ranked.length > 1
          ? `Fives with at least ${MIN_RANKED} minutes together, best to worst.`
          : "The fives that played the most minutes together."}{" "}
        Possessions are estimated from each game's pace; small samples swing hard.
      </p>
    </Section>
  );
}

// ----- player page ---------------------------------------------------------------

export function PlayerFloor({ player, rotation, onOff, women }) {
  const r = rotation && rotation.players && rotation.players.find((p) => p.name === player.name);
  const o = onOff && onOff.find((p) => p.name === player.name);
  if (!r && !o) return null;
  const tile = (label, value, sub, color) => (
    <div style={{ background: C.PANEL, border: `1px solid ${C.LINE}`, borderRadius: 16, padding: "14px 16px" }}>
      <div style={{ fontSize: 10.5, color: C.MUTE, letterSpacing: 1.2, textTransform: "uppercase", fontWeight: 600 }}>{label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 24, marginTop: 4, color: color || C.TXT }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: C.MUTE, marginTop: 2 }}>{sub}</div>}
    </div>
  );
  return (
    <Section boxed title="On the floor" hint="from play-by-play substitutions">
      <Coverage games={rotation.games} of={rotation.scheduled}>Rebuilt from who checked in and out.</Coverage>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
        {o && o.netDiff != null && tile("On − off", `${signed(o.netDiff)}`, `net per 100 · on ${signed(o.netOn)}, off ${signed(o.netOff)}`, o.netDiff >= 0 ? C.GOOD : C.LOSS_FG)}
        {o && tile("Plus-minus", signed(o.plusMinus), `${o.minOn} minutes on the floor`)}
        {r && tile("Shifts a game", r.shifts, r.avgShift != null ? `${r.avgShift} min each` : null)}
        {r && (r.starts * 2 >= r.gp || r.firstIn == null
          ? tile("Role", "Starter", `${r.starts} starts in ${r.gp} games`)
          : tile("First in", `${r.firstIn} min`, `off the bench · ${r.starts} starts in ${r.gp} games`))}
      </div>
      {r && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 10.5, color: C.MUTE, letterSpacing: 1.2, textTransform: "uppercase", fontWeight: 600, marginBottom: 8 }}>Minute by minute</div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${r.mins.length}, 1fr)`, gap: 1.5 }}>
            {r.mins.map((v, m) => (
              <div key={m} title={`Minute ${m + 1}: on the floor in ${v}% of games`} style={{ height: 22, background: shade(v), borderRadius: 2, marginLeft: m > 0 && m % (women ? 10 : 20) === 0 ? 3 : 0 }} />
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}
