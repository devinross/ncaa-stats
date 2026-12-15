import React, { useMemo, useState } from "react";
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid } from "recharts";
import { C, FONT_DISPLAY } from "./palette";
import TeamBadge, { teamInk } from "./TeamBadge.jsx";
import { Section, Go, SortTable, Tile, Tiles, Pills, dash, one, pct, shortDate, ordinal } from "./ui.jsx";
import { RosterTable, abbrYear } from "./TeamView.jsx";
import { PlayerShots } from "./ShotCharts.jsx";
import { PlayerFloor } from "./FloorCharts.jsx";

// ---------------------------------------------------------------------------
// The Players tab: a roster rail on the left, the selected player on the
// right — season line, game-by-game chart, shooting, and the full game log.
// ---------------------------------------------------------------------------

export default function PlayerView({ G, team, league, bundle, slug, pathFor, onGo }) {
  const { roster = [], games = [] } = bundle;
  const player = roster.find((p) => p.slug === slug) || roster[0];
  const href = (p) => pathFor({ team, player: p.slug });
  if (!player) return null;
  return (
    <div className="hf-container roster-layout" style={{ display: "grid", gridTemplateColumns: "220px minmax(0,1fr)", gap: 0, alignItems: "start" }}>
      <aside className="roster-rail" style={{ borderRight: `1px solid ${C.LINE}`, padding: "26px 0", minHeight: 600 }}>
        <div className="hf-eyebrow" style={{ fontSize: 10, marginBottom: 10 }}>
          Roster
        </div>
        <div style={{ display: "grid", gap: 2, paddingRight: 14 }}>
          {roster.map((p) => {
            const active = p.slug === player.slug;
            return (
              <Go
                key={p.slug}
                href={href(p)}
                onGo={onGo}
                style={{
                  display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "7px 10px", borderRadius: 10,
                  background: active ? C.BRAND : "transparent", color: active ? C.ON_BRAND : C.TXT,
                }}
              >
                <span style={{ fontSize: 14, fontWeight: active ? 600 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 12, opacity: 0.75 }}>{p.pts.toFixed(1)}</span>
              </Go>
            );
          })}
        </div>
      </aside>
      <main style={{ paddingLeft: 28, paddingTop: 26, minWidth: 0 }}>
        <Player key={player.slug} player={player} team={team} roster={roster} games={games} />
        <PlayerFloor player={player} rotation={bundle.rotation} onOff={bundle.onOff} women={G && G.key === "women"} />
        <PlayerShots
          player={player}
          shots={bundle.shots}
          assists={bundle.assists}
          avg={league && league.shotAvg}
          women={G && G.key === "women"}
          playerHref={(name) => {
            const p = roster.find((x) => x.name === name);
            return p ? href(p) : href(player);
          }}
          onGo={onGo}
        />
        <Section title={`${team.name} roster`} hint="per game">
          <RosterTable roster={roster} playerHref={href} onGo={onGo} selected={player.slug} />
        </Section>
      </main>
    </div>
  );
}

function rankOnTeam(roster, player, k) {
  const sorted = roster.filter((p) => p[k] != null).sort((a, b) => b[k] - a[k]);
  return sorted.findIndex((p) => p.slug === player.slug) + 1;
}

function Player({ player: p, team, roster, games }) {
  const ink = teamInk(team);
  const teamSub = (k) => {
    const r = rankOnTeam(roster, p, k);
    return r ? `${ordinal(r)} on team` : null;
  };
  const tot = p.tot;
  return (
    <>
      <Section>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 14 }}>
          <TeamBadge team={team} size={56} />
          <div>
            <h2 style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 26, letterSpacing: "-0.02em" }}>{p.name}</h2>
            <div style={{ fontSize: 13, color: C.MUTE, marginTop: 4 }}>
              {[p.num != null ? `#${p.num}` : null, p.pos, p.year, team.name].filter(Boolean).join(" · ")} · {p.gp} games, {p.gs} starts
            </div>
          </div>
        </div>
        <Tiles min={130}>
          <Tile label="Points" value={one(p.pts)} sub={teamSub("pts")} />
          <Tile label="Rebounds" value={one(p.reb)} sub={teamSub("reb")} />
          <Tile label="Assists" value={one(p.ast)} sub={teamSub("ast")} />
          <Tile label="Minutes" value={one(p.min)} sub={teamSub("min")} />
          <Tile label="True shooting" value={pct(p.ts)} sub={`eFG ${pct(p.efg)}`} />
          <Tile label="Usage" value={pct(p.usg)} sub={p.ptsShare != null ? `${pct(p.ptsShare)} of team pts` : null} />
        </Tiles>
      </Section>

      <GameChart player={p} games={games} ink={ink} />

      <div className="split-2" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 28, alignItems: "start" }}>
        <Section title="Shooting" hint="season totals">
          {[
            ["Field goals", tot.fgm, tot.fga, p.fgPct],
            ["2-pointers", tot.fgm - tot.fg3m, tot.fga - tot.fg3a, tot.fga - tot.fg3a ? (tot.fgm - tot.fg3m) / (tot.fga - tot.fg3a) : null],
            ["3-pointers", tot.fg3m, tot.fg3a, p.fg3Pct],
            ["Free throws", tot.ftm, tot.fta, p.ftPct],
          ].map(([label, m, a, v]) => (
            <div key={label} style={{ display: "grid", gridTemplateColumns: "110px minmax(0,1fr) 64px 60px", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: `1px solid ${C.LINE}` }}>
              <span style={{ fontSize: 14 }}>{label}</span>
              <div style={{ height: 8, background: C.PANEL_2, borderRadius: 99, overflow: "hidden" }}>
                <div style={{ width: `${(v || 0) * 100}%`, height: "100%", background: ink, borderRadius: 99 }} />
              </div>
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 12, color: C.MUTE, textAlign: "right" }}>
                {m}-{a}
              </span>
              <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, textAlign: "right" }}>{pct(v)}</span>
            </div>
          ))}
          <p style={{ fontSize: 12, color: C.MUTE, marginTop: 10 }}>
            {tot.fga ? `${pct(tot.fg3a / tot.fga)} of shots from three · ` : ""}
            {tot.fga ? `${(tot.fta / tot.fga).toFixed(2)} free throws per shot` : ""}
          </p>
        </Section>
        <Section title="Per game" hint="season averages">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 8 }}>
            {[
              ["Off reb", p.oreb],
              ["Steals", p.stl],
              ["Blocks", p.blk],
              ["Turnovers", p.tov],
              ["Fouls", p.pf],
              ["FGA", p.fga],
              ["3PA", p.fg3a],
              ["FTA", p.fta],
            ].map(([label, v]) => (
              <div key={label} style={{ background: C.PANEL_2, borderRadius: 12, padding: "10px 10px" }}>
                <div style={{ fontSize: 10, color: C.MUTE, textTransform: "uppercase", letterSpacing: 1, fontWeight: 600 }}>{label}</div>
                <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 18 }}>{one(v)}</div>
              </div>
            ))}
          </div>
          <p style={{ fontSize: 12, color: C.MUTE, marginTop: 10 }}>
            {p.astTo != null ? `${p.astTo.toFixed(1)} assists per turnover · ` : ""}
            {`${one(tot.pts / Math.max(tot.min, 1) * 40)} points per 40 minutes`}
          </p>
        </Section>
      </div>

      <PlayerLog player={p} games={games} />
    </>
  );
}

const STATS = [
  { key: "pts", label: "Points" },
  { key: "reb", label: "Rebounds" },
  { key: "ast", label: "Assists" },
  { key: "min", label: "Minutes" },
];

function GameTip({ active, payload, stat }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{ background: C.PANEL, border: `1px solid ${C.LINE}`, borderRadius: 12, padding: "8px 12px", fontSize: 12 }}>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
        {d.value} {stat.toLowerCase()}
      </div>
      <div style={{ color: C.MUTE }}>
        {shortDate(d.date)} {d.home ? "vs" : "at"} {d.opp} · {d.w ? "W" : "L"} {d.score}
      </div>
    </div>
  );
}

function GameChart({ player, games, ink }) {
  const [stat, setStat] = useState("pts");
  const data = useMemo(() => {
    let sum = 0;
    return player.log.map((l, i) => {
      const g = games[l.g] || {};
      sum += l[stat];
      return { i: i + 1, value: l[stat], avg: Math.round((sum / (i + 1)) * 10) / 10, date: g.date, opp: g.oppName, home: g.home, w: g.w, score: `${g.pts}-${g.oppPts}` };
    });
  }, [player, games, stat]);
  if (data.length < 2) return null;
  const label = STATS.find((s) => s.key === stat).label;
  return (
    <Section title="Game by game" hint="bars: each game · line: season average to date" boxed>
      <div style={{ marginBottom: 10 }}>
        <Pills options={STATS} value={stat} onChange={setStat} />
      </div>
      <div style={{ width: "100%", height: 220 }}>
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={C.LINE} vertical={false} />
            <XAxis dataKey="i" tick={{ fontSize: 10, fill: C.MUTE }} tickLine={false} axisLine={{ stroke: C.LINE }} />
            <YAxis tick={{ fontSize: 10, fill: C.MUTE }} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<GameTip stat={label} />} cursor={{ fill: C.HOVER_FILL }} />
            <Bar dataKey="value" fill={ink} fillOpacity={0.8} radius={[4, 4, 0, 0]} />
            <Line dataKey="avg" stroke={C.BRAND} strokeWidth={2} dot={false} type="monotone" isAnimationActive={false} />
            <ReferenceLine y={0} stroke={C.SEPARATOR} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}

function PlayerLog({ player, games }) {
  const rows = player.log.map((l) => ({ ...l, game: games[l.g] || {} }));
  const columns = [
    { key: "date", label: "Date", align: "left", best: "low", value: (r) => r.game.date, cell: (r) => <span style={{ color: C.MUTE }}>{shortDate(r.game.date)}</span> },
    {
      key: "opp", label: "Opponent", align: "left", best: "alpha", value: (r) => r.game.oppName,
      cell: (r) => (
        <span style={{ fontFamily: "var(--font-body)" }}>
          <span style={{ color: C.MUTE, fontSize: 12 }}>{r.game.home ? "vs " : "@ "}</span>
          {r.game.oppName}
          <span style={{ color: r.game.w ? "#1F8A3B" : C.LOSS_FG, fontSize: 12, marginLeft: 8, fontFamily: FONT_DISPLAY }}>
            {r.game.w ? "W" : "L"} {r.game.pts}-{r.game.oppPts}
          </span>
        </span>
      ),
    },
    { key: "min", label: "MIN", best: "high", cell: (r) => (r.min ? Math.round(r.min) : dash) },
    { key: "pts", label: "PTS", best: "high", weight: 600 },
    { key: "reb", label: "REB", best: "high" },
    { key: "ast", label: "AST", best: "high" },
    { key: "stl", label: "STL", best: "high" },
    { key: "blk", label: "BLK", best: "high" },
    { key: "tov", label: "TO", best: "low" },
    { key: "fgm", label: "FG", best: "high", cell: (r) => `${r.fgm}-${r.fga}` },
    { key: "fg3m", label: "3P", best: "high", cell: (r) => `${r.fg3m}-${r.fg3a}` },
    { key: "ftm", label: "FT", best: "high", cell: (r) => `${r.ftm}-${r.fta}` },
    { key: "pf", label: "PF", best: "low" },
  ];
  return (
    <Section title="Game log" hint={`${rows.length} games`}>
      <SortTable columns={columns} rows={rows} initialSort="date" initialDir="desc" rowKey={(r) => r.g} minWidth={820} />
    </Section>
  );
}

export { abbrYear };
