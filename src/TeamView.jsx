import React, { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine, CartesianGrid } from "recharts";
import { C, FONT_DISPLAY } from "./palette";
import TeamBadge, { teamInk } from "./TeamBadge.jsx";
import { TeamShots, AssistNetwork } from "./ShotCharts.jsx";
import { RotationChart, OnOffChart, LineupsChart } from "./FloorCharts.jsx";
import { Section, Go, SortTable, Tile, Tiles, RankChip, dash, one, pct, signed, shortDate, ordinal } from "./ui.jsx";

// ---------------------------------------------------------------------------
// A team's Team tab: the headline ratings against all of D1, the four factors
// on both ends, the season game by game, and the roster's per-game lines.
// ---------------------------------------------------------------------------

export default function TeamView({ G, team, league, bundle, pathFor, onGo }) {
  const { games = [], roster = [], upcoming = [] } = bundle;
  const byId = useMemo(() => new Map(league.teams.map((t) => [t.id, t])), [league]);
  const of = league.teams.filter((t) => t.adjEM != null).length;
  const r = team.ranks || {};
  const playerHref = (p) => pathFor({ team, player: p.slug });
  const playerHrefByName = (name) => {
    const p = roster.find((x) => x.name === name);
    return p ? playerHref(p) : pathFor({ team });
  };
  const ink = teamInk(team);

  return (
    <main className="hf-container" style={{ paddingTop: 26 }}>
      <Section>
        <Summary team={team} league={league} games={games} roster={roster} of={of} />
      </Section>

      <Section title="Ratings" hint={`adjusted for opponent and home court · rank among ${of} D1 teams`}>
        <Tiles>
          <Tile label="Adj. margin" value={signed(team.adjEM)} sub={<><RankChip rank={r.adjEM} of={of} /> · vs avg D1 team</>} color={team.adjEM >= 0 ? "#1F8A3B" : C.LOSS_FG} />
          <Tile label="Adj. offense" value={one(team.adjO)} sub={<><RankChip rank={r.adjO} of={of} /> · raw {one(team.ortg)}</>} />
          <Tile label="Adj. defense" value={one(team.adjD)} sub={<><RankChip rank={r.adjD} of={of} /> · raw {one(team.drtg)}</>} />
          <Tile label="Adj. tempo" value={one(team.adjT)} sub={<><RankChip rank={r.adjT} of={of} /> · poss / 40 min</>} />
          <Tile label="Schedule" value={signed(team.sos)} sub={<><RankChip rank={r.sos} of={of} /> · opponents' avg margin</>} />
          <Tile label="Points" value={one(team.ppg)} sub={<><RankChip rank={r.ppg} of={of} /> · per game</>} />
          <Tile label="Allowed" value={one(team.oppg)} sub={<><RankChip rank={r.oppg} of={of} /> · per game</>} />
        </Tiles>
      </Section>

      <div className="split-2" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 28, alignItems: "start" }}>
        <FourFactors team={team} league={league} of={of} />
        <Shooting team={team} totals={bundle.totals} of={of} />
      </div>

      <MarginChart games={games} ink={ink} />

      <TeamShots team={team} shots={bundle.shots} avg={league.shotAvg} />
      <AssistNetwork assists={bundle.assists} roster={roster} team={team} women={G.key === "women"} />
      <OnOffChart onOff={bundle.onOff} games={bundle.onOffGames || 0} scheduled={bundle.rotation ? bundle.rotation.scheduled : 0} playerHref={playerHrefByName} onGo={onGo} />
      <LineupsChart lineups={bundle.lineups} games={bundle.onOffGames || 0} scheduled={bundle.rotation ? bundle.rotation.scheduled : 0} />
      <RotationChart rotation={bundle.rotation} women={G.key === "women"} playerHref={playerHrefByName} onGo={onGo} />

      {upcoming.length > 0 && <Upcoming upcoming={upcoming} byId={byId} pathFor={pathFor} onGo={onGo} />}

      <GameLog games={games} roster={roster} byId={byId} pathFor={pathFor} onGo={onGo} />

      <Section title="Roster" hint="per game · click a player for their page">
        <RosterTable roster={roster} playerHref={playerHref} onGo={onGo} />
      </Section>

      <ConferenceTable team={team} league={league} byId={byId} pathFor={pathFor} onGo={onGo} />
    </main>
  );
}

// ----- summary sentence -----------------------------------------------------------

function Summary({ team, league, games, roster, of }) {
  const top = roster.slice().sort((a, b) => b.pts - a.pts)[0];
  const best = games.filter((g) => g.w).sort((a, b) => b.pts - b.oppPts - (a.pts - a.oppPts))[0];
  const conf = league.standings.find((c) => c.teams.includes(team.id));
  const confPos = conf ? conf.teams.indexOf(team.id) + 1 : null;
  const style = team.ranks && team.ranks.adjEM
    ? team.ranks.adjO < team.ranks.adjD
      ? "an offense-first team"
      : team.ranks.adjD < team.ranks.adjO
        ? "a defense-first team"
        : "a balanced team"
    : null;
  return (
    <p style={{ fontSize: 16, lineHeight: 1.65, maxWidth: 820, color: C.TXT }}>
      {team.ap ? <>The No. {team.ap} </> : <>The </>}
      {team.name} {team.mascot} are <b>{team.w}-{team.l}</b>
      {team.cw != null && conf ? <> ({team.cw}-{team.cl} {conf.name}, {ordinal(confPos)} in the standings)</> : null}
      {team.ranks && team.ranks.adjEM ? (
        <>
          {" "}and rank <b>{ordinal(team.ranks.adjEM)}</b> of {of} in D1 once schedule is accounted for ({signed(team.adjEM)} per 100 possessions against an average team) — {style}, {ordinal(team.ranks.adjO)} on offense and {ordinal(team.ranks.adjD)} on defense, against the {ordinal(team.ranks.sos)}-toughest schedule so far.
        </>
      ) : "."}
      {top ? (
        <>
          {" "}<b>{top.name}</b> leads them at {top.pts.toFixed(1)} points a game
          {top.ts ? <> on {(top.ts * 100).toFixed(1)}% true shooting</> : null}.
        </>
      ) : null}
      {best ? (
        <>
          {" "}Their biggest win: {best.pts}-{best.oppPts} {best.home ? "over" : "at"} {best.oppName} on {shortDate(best.date)}.
        </>
      ) : null}
    </p>
  );
}

// ----- four factors ---------------------------------------------------------------

function avg(teams, k) {
  const v = teams.map((t) => t[k]).filter((x) => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

function FactorRow({ label, value, rank, of, d1, fmt, better }) {
  const delta = value != null && d1 != null ? value - d1 : null;
  const good = delta == null ? null : better === "high" ? delta > 0 : delta < 0;
  return (
    <tr>
      <td style={{ padding: "8px 0", borderBottom: `1px solid ${C.LINE}`, fontSize: 14 }}>{label}</td>
      <td style={{ padding: "8px 8px", borderBottom: `1px solid ${C.LINE}`, textAlign: "right", fontFamily: FONT_DISPLAY, fontWeight: 600 }}>{fmt(value)}</td>
      <td style={{ padding: "8px 8px", borderBottom: `1px solid ${C.LINE}`, textAlign: "right", fontFamily: FONT_DISPLAY, fontSize: 12, color: C.MUTE }}>{fmt(d1)}</td>
      <td style={{ padding: "8px 0", borderBottom: `1px solid ${C.LINE}`, textAlign: "right", width: 54 }}>
        <RankChip rank={rank} of={of} />
      </td>
      <td style={{ padding: "8px 0 8px 6px", borderBottom: `1px solid ${C.LINE}`, width: 14, color: good == null ? C.MUTE : good ? "#1F8A3B" : C.LOSS_FG, fontSize: 11 }}>
        {good == null ? "" : good ? "▲" : "▼"}
      </td>
    </tr>
  );
}

function FactorTable({ title, rows }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            {[title, "Team", "D1 avg", "Rank", ""].map((h, i) => (
              <th key={i} style={{ fontFamily: FONT_DISPLAY, fontSize: 11, fontWeight: 600, color: i ? C.MUTE : C.TXT, textAlign: i ? "right" : "left", padding: i ? "6px 8px" : "6px 0", borderBottom: `1px solid ${C.SEPARATOR}` }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

function FourFactors({ team, league, of }) {
  const t = league.teams.filter((x) => x.efg != null);
  const r = team.ranks || {};
  const p = (v) => pct(v);
  return (
    <Section title="Four factors" hint="what wins possessions, both ends">
      <FactorTable
        title="Offense"
        rows={
          <>
            <FactorRow label="Effective FG%" value={team.efg} d1={avg(t, "efg")} rank={r.efg} of={of} fmt={p} better="high" />
            <FactorRow label="Turnover rate" value={team.tovPct} d1={avg(t, "tovPct")} rank={r.tovPct} of={of} fmt={p} better="low" />
            <FactorRow label="Off. rebound %" value={team.orbPct} d1={avg(t, "orbPct")} rank={r.orbPct} of={of} fmt={p} better="high" />
            <FactorRow label="Free throw rate" value={team.ftr} d1={avg(t, "ftr")} rank={r.ftr} of={of} fmt={p} better="high" />
          </>
        }
      />
      <FactorTable
        title="Defense"
        rows={
          <>
            <FactorRow label="Opp. effective FG%" value={team.oEfg} d1={avg(t, "oEfg")} rank={r.oEfg} of={of} fmt={p} better="low" />
            <FactorRow label="Forced turnover rate" value={team.oTovPct} d1={avg(t, "oTovPct")} rank={r.oTovPct} of={of} fmt={p} better="high" />
            <FactorRow label="Def. rebound %" value={team.drbPct} d1={avg(t, "drbPct")} rank={r.drbPct} of={of} fmt={p} better="high" />
            <FactorRow label="Opp. free throw rate" value={team.oFtr} d1={avg(t, "oFtr")} rank={r.oFtr} of={of} fmt={p} better="low" />
          </>
        }
      />
    </Section>
  );
}

function Shooting({ team, totals, of }) {
  const r = team.ranks || {};
  const T = totals && totals.tot, O = totals && totals.oppTot;
  if (!T) return null;
  const n = totals.boxGames || 1;
  const rows = [
    ["Field goals", `${(T.fgm / n).toFixed(1)}-${(T.fga / n).toFixed(1)}`, team.fgPct, null, team.oFgPct],
    ["3-pointers", `${(T.fg3m / n).toFixed(1)}-${(T.fg3a / n).toFixed(1)}`, team.fg3Pct, r.fg3Pct, team.oFg3Pct],
    ["Free throws", `${(T.ftm / n).toFixed(1)}-${(T.fta / n).toFixed(1)}`, team.ftPct, r.ftPct, O && O.fta ? O.ftm / O.fta : null],
  ];
  const per = [
    ["Rebounds", team.rpg, r.rpg],
    ["Assists", team.apg, r.apg],
    ["Steals", team.spg, r.spg],
    ["Blocks", team.bpg, r.bpg],
    ["Turnovers", team.tpg, null],
  ];
  return (
    <Section title="Shooting & box" hint="per game">
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 18 }}>
        <thead>
          <tr>
            {["", "Made-Att", "Team", "Rank", "Opp"].map((h, i) => (
              <th key={i} style={{ fontFamily: FONT_DISPLAY, fontSize: 11, fontWeight: 600, color: C.MUTE, textAlign: i ? "right" : "left", padding: "6px 8px 6px 0", borderBottom: `1px solid ${C.SEPARATOR}` }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, ma, p, rank, opp]) => (
            <tr key={label}>
              <td style={{ padding: "8px 0", borderBottom: `1px solid ${C.LINE}`, fontSize: 14 }}>{label}</td>
              <td style={{ padding: "8px 8px 8px 0", borderBottom: `1px solid ${C.LINE}`, textAlign: "right", fontFamily: FONT_DISPLAY, fontSize: 13, color: C.MUTE }}>{ma}</td>
              <td style={{ padding: "8px 8px 8px 0", borderBottom: `1px solid ${C.LINE}`, textAlign: "right", fontFamily: FONT_DISPLAY, fontWeight: 600 }}>{pct(p)}</td>
              <td style={{ padding: "8px 8px 8px 0", borderBottom: `1px solid ${C.LINE}`, textAlign: "right" }}>{rank ? <RankChip rank={rank} of={of} /> : dash}</td>
              <td style={{ padding: "8px 0", borderBottom: `1px solid ${C.LINE}`, textAlign: "right", fontFamily: FONT_DISPLAY, fontSize: 13, color: C.MUTE }}>{pct(opp)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 8 }}>
        {per.map(([label, v, rank]) => (
          <div key={label} style={{ background: C.PANEL_2, borderRadius: 12, padding: "10px 10px" }}>
            <div style={{ fontSize: 10, color: C.MUTE, textTransform: "uppercase", letterSpacing: 1, fontWeight: 600 }}>{label}</div>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 18 }}>{one(v)}</div>
            <div style={{ minHeight: 16 }}>{rank ? <RankChip rank={rank} of={of} /> : null}</div>
          </div>
        ))}
      </div>
      <p style={{ fontSize: 12, color: C.MUTE, marginTop: 10 }}>
        {pct(team.fg3Rate)} of shots are threes (<RankChip rank={r.fg3Rate} of={of} /> in 3-point rate); {pct(team.astPct)} of baskets are assisted.
      </p>
    </Section>
  );
}

// ----- the season, game by game ----------------------------------------------------

function MarginTip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const g = payload[0].payload;
  return (
    <div style={{ background: C.PANEL, border: `1px solid ${C.LINE}`, borderRadius: 12, padding: "8px 12px", fontSize: 12 }}>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
        {g.w ? "W" : "L"} {g.pts}-{g.oppPts} {g.home ? "vs" : "at"} {g.oppName}
      </div>
      <div style={{ color: C.MUTE }}>{shortDate(g.date)}</div>
    </div>
  );
}

function MarginChart({ games, ink }) {
  if (games.length < 2) return null;
  const data = games.map((g, i) => ({ ...g, i: i + 1, margin: g.pts - g.oppPts }));
  return (
    <Section title="Game by game" hint="final margin · hover for the score" boxed>
      <div style={{ width: "100%", height: 220 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={C.LINE} vertical={false} />
            <XAxis dataKey="i" tick={{ fontSize: 10, fill: C.MUTE }} tickLine={false} axisLine={{ stroke: C.LINE }} />
            <YAxis tick={{ fontSize: 10, fill: C.MUTE }} tickLine={false} axisLine={false} />
            <ReferenceLine y={0} stroke={C.SEPARATOR} />
            <Tooltip content={<MarginTip />} cursor={{ fill: C.HOVER_FILL }} />
            <Bar dataKey="margin" radius={[4, 4, 4, 4]}>
              {data.map((g) => (
                <Cell key={g.id} fill={g.w ? ink : C.BAD} fillOpacity={g.w ? 0.9 : 0.55} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}

function OppCell({ g, byId, pathFor, onGo }) {
  const t = byId.get(g.opp);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "var(--font-body)" }}>
      <span style={{ color: C.MUTE, fontSize: 12, width: 16 }}>{g.home ? "vs" : "@"}</span>
      <TeamBadge team={t} size={20} />
      {g.oppRank ? <span style={{ color: C.MUTE, fontSize: 11 }}>{g.oppRank}</span> : null}
      {t ? (
        <Go href={pathFor({ team: t })} onGo={onGo} style={{ fontWeight: 600 }}>
          {g.oppName}
        </Go>
      ) : (
        <span style={{ color: C.MUTE }}>{g.oppName}</span>
      )}
    </span>
  );
}

function GameLog({ games, roster, byId, pathFor, onGo }) {
  // Top scorer per game, from the roster's game logs.
  const topBy = useMemo(() => {
    const m = new Map();
    for (const p of roster)
      for (const l of p.log) {
        const cur = m.get(l.g);
        if (!cur || l.pts > cur.pts) m.set(l.g, { name: p.name, pts: l.pts });
      }
    return m;
  }, [roster]);
  if (!games.length) return null;
  const rows = games.map((g, i) => ({ ...g, idx: i, margin: g.pts - g.oppPts }));
  const columns = [
    { key: "date", label: "Date", align: "left", best: "low", value: (g) => g.date + g.id, cell: (g) => <span style={{ color: C.MUTE }}>{shortDate(g.date)}</span> },
    { key: "opp", label: "Opponent", align: "left", best: "alpha", value: (g) => g.oppName, cell: (g) => <OppCell g={g} byId={byId} pathFor={pathFor} onGo={onGo} /> },
    {
      key: "margin", label: "Result", best: "high",
      cell: (g) => (
        <span>
          <span style={{ display: "inline-block", width: 20, textAlign: "center", borderRadius: 6, fontSize: 11, fontWeight: 700, background: g.w ? C.WIN_BG : C.LOSS_BG, color: g.w ? "#1F8A3B" : C.LOSS_FG, marginRight: 8 }}>
            {g.w ? "W" : "L"}
          </span>
          {g.pts}-{g.oppPts}
        </span>
      ),
    },
    { key: "fg", label: "FG%", best: "high", value: (g) => (g.t ? g.t.fgm / g.t.fga : null), cell: (g) => (g.t ? pct(g.t.fgm / g.t.fga) : dash) },
    { key: "fg3", label: "3PM-A", best: "high", value: (g) => (g.t ? g.t.fg3m : null), cell: (g) => (g.t ? `${g.t.fg3m}-${g.t.fg3a}` : dash) },
    { key: "reb", label: "REB", best: "high", value: (g) => (g.t ? g.t.reb : null), cell: (g) => (g.t ? `${g.t.reb}` : dash) },
    { key: "ast", label: "AST", best: "high", value: (g) => (g.t ? g.t.ast : null), cell: (g) => (g.t ? g.t.ast : dash) },
    { key: "tov", label: "TO", best: "low", value: (g) => (g.t ? g.t.tov : null), cell: (g) => (g.t ? g.t.tov : dash) },
    {
      key: "top", label: "Top scorer", align: "left", sortable: false,
      cell: (g) => {
        const t = topBy.get(g.idx);
        return t ? <span style={{ fontFamily: "var(--font-body)", fontSize: 13 }}>{t.name} <b style={{ fontFamily: FONT_DISPLAY }}>{t.pts}</b></span> : dash;
      },
    },
  ];
  return (
    <Section title="Results" hint={`${games.length} games · sort by any column`}>
      <SortTable columns={columns} rows={rows} initialSort="date" initialDir="desc" rowKey={(g) => g.id} minWidth={820} />
    </Section>
  );
}

function Upcoming({ upcoming, byId, pathFor, onGo }) {
  return (
    <Section title="Up next">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {upcoming.map((g) => {
          const t = byId.get(g.opp);
          const when = g.tip
            ? new Date(g.tip).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
            : shortDate(g.date);
          return (
            <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 10, border: `1px solid ${C.LINE}`, borderRadius: 16, padding: "10px 14px" }}>
              <TeamBadge team={t} size={30} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  {g.home ? "vs " : "at "}
                  {t ? (
                    <Go href={pathFor({ team: t })} onGo={onGo}>
                      {t.ap ? `#${t.ap} ` : ""}
                      {g.oppName}
                    </Go>
                  ) : (
                    g.oppName
                  )}
                </div>
                <div style={{ fontSize: 12, color: C.MUTE }}>
                  {when}
                  {g.network ? ` · ${g.network}` : ""}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ----- roster ------------------------------------------------------------------

export function RosterTable({ roster, playerHref, onGo, selected }) {
  const columns = [
    {
      key: "name", label: "Player", align: "left", sticky: true, best: "alpha",
      cell: (p) => (
        <Go href={playerHref(p)} onGo={onGo} style={{ fontFamily: "var(--font-body)", fontWeight: 600 }}>
          {p.name}
          <span style={{ color: C.MUTE, fontWeight: 400, fontSize: 12 }}>
            {" "}
            {p.num != null ? `#${p.num}` : ""} {p.pos}
          </span>
        </Go>
      ),
    },
    { key: "year", label: "Yr", align: "left", best: "alpha", cell: (p) => <span style={{ fontSize: 12, color: C.MUTE }}>{abbrYear(p.year)}</span> },
    { key: "gp", label: "GP", best: "high" },
    { key: "gs", label: "GS", best: "high" },
    { key: "min", label: "MIN", best: "high", cell: (p) => one(p.min) },
    { key: "pts", label: "PTS", best: "high", cell: (p) => one(p.pts), weight: 600 },
    { key: "reb", label: "REB", best: "high", cell: (p) => one(p.reb) },
    { key: "ast", label: "AST", best: "high", cell: (p) => one(p.ast) },
    { key: "stl", label: "STL", best: "high", cell: (p) => one(p.stl) },
    { key: "blk", label: "BLK", best: "high", cell: (p) => one(p.blk) },
    { key: "tov", label: "TO", best: "low", cell: (p) => one(p.tov) },
    { key: "fgPct", label: "FG%", best: "high", cell: (p) => pct(p.fgPct) },
    { key: "fg3Pct", label: "3P%", best: "high", cell: (p) => (p.fg3Pct == null ? dash : <>{pct(p.fg3Pct)} <span style={{ color: C.MUTE, fontSize: 11 }}>{p.fg3a.toFixed(1)}</span></>) },
    { key: "ftPct", label: "FT%", best: "high", cell: (p) => pct(p.ftPct) },
    { key: "ts", label: "TS%", title: "True shooting: points per shooting possession", best: "high", cell: (p) => pct(p.ts) },
    { key: "usg", label: "USG%", title: "Share of team plays used while on the floor", best: "high", cell: (p) => pct(p.usg) },
  ];
  return (
    <SortTable
      columns={columns}
      rows={roster}
      initialSort="min"
      rowKey={(p) => p.slug}
      minWidth={1000}
      highlight={selected ? (p) => p.slug === selected : undefined}
    />
  );
}

export const abbrYear = (y) =>
  ({ Freshman: "Fr", Sophomore: "So", Junior: "Jr", Senior: "Sr", Graduate: "Gr", "Graduate Student": "Gr", "Redshirt Freshman": "RFr" }[y] || (y ? y.slice(0, 2) : ""));

// ----- conference -----------------------------------------------------------------

function ConferenceTable({ team, league, byId, pathFor, onGo }) {
  const conf = league.standings.find((c) => c.teams.includes(team.id));
  if (!conf) return null;
  const rows = conf.teams.map((id) => byId.get(id)).filter(Boolean);
  const columns = [
    {
      key: "name", label: "Team", align: "left", sortable: false,
      cell: (t) => (
        <Go href={pathFor({ team: t })} onGo={onGo} style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "var(--font-body)", fontWeight: t.id === team.id ? 700 : 500 }}>
          <TeamBadge team={t} size={20} />
          {t.name}
        </Go>
      ),
    },
    { key: "conf", label: "CONF", sortable: false, cell: (t) => (t.cw == null ? dash : `${t.cw}-${t.cl}`), weight: 600 },
    { key: "w", label: "OVR", sortable: false, cell: (t) => `${t.w}-${t.l}` },
    { key: "adjEM", label: "ADJ EM", sortable: false, cell: (t) => signed(t.adjEM), color: (t) => (t.adjEM >= 0 ? "#1F8A3B" : C.LOSS_FG) },
    { key: "rank", label: "D1", sortable: false, cell: (t) => (t.ranks && t.ranks.adjEM ? `#${t.ranks.adjEM}` : dash) },
  ];
  return (
    <Section title={`${conf.name} standings`}>
      <SortTable columns={columns} rows={rows} rowKey={(t) => t.id} highlight={(t) => t.id === team.id} numbered />
    </Section>
  );
}
