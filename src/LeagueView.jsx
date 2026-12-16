import React, { useMemo, useState } from "react";
import {
  ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer,
} from "recharts";
import { C, FONT_DISPLAY } from "./palette";
import TeamBadge, { teamInk, teamWash } from "./TeamBadge.jsx";
import { Section, Go, SortTable, Pills, Picker, dash, one, pct, signed, shortName } from "./ui.jsx";

// ---------------------------------------------------------------------------
// The league page for one side (men's or women's): the slate, the AP Top 25,
// the leaders, every team's offense against its defense, a sortable power
// table of all of D1, and conference standings. All from league.json.
// ---------------------------------------------------------------------------

const ET_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
const todayET = () => ET_DAY.format(new Date());
const dayDate = (iso) => new Date(`${iso}T12:00:00`);
function dayLabel(iso) {
  const today = todayET();
  if (iso === today) return "Today";
  const delta = Math.round((dayDate(iso) - dayDate(today)) / 86400000);
  if (delta === 1) return "Tomorrow";
  if (delta === -1) return "Yesterday";
  return dayDate(iso).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}
function tipTime(tip) {
  if (!tip) return "TBD";
  const d = new Date(tip);
  return Number.isNaN(d.getTime()) ? "TBD" : d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}
const clip = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

export default function LeagueView({ G, league, pathFor, onGo, children }) {
  const byId = useMemo(() => new Map(league.teams.map((t) => [t.id, t])), [league]);
  const teamHref = (t) => (t && byId.has(t.id || t) ? pathFor({ team: byId.get(t.id || t) }) : null);
  const playerHref = (teamId, slug) => (byId.has(teamId) ? pathFor({ team: byId.get(teamId), player: slug }) : null);
  const rated = league.teams.filter((t) => t.adjO != null);

  return (
    <main className="hf-container" style={{ paddingTop: 26 }}>
      <Scoreboard games={league.scoreboard} byId={byId} teamHref={teamHref} onGo={onGo} />
      <TopTwentyFive ap={league.ap} byId={byId} games={league.scoreboard} teamHref={teamHref} onGo={onGo} />
      <div className="split-2" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 28, alignItems: "start" }}>
        <div>
          <Leaders leaders={league.leaders} byId={byId} playerHref={playerHref} onGo={onGo} />
        </div>
        <div>
          <Leaders
            title="Shot profile leaders"
            hint="from play-by-play · per game covered · min. 70% of team games"
            initial="rimM"
            leaders={league.shotLeaders}
            byId={byId}
            playerHref={playerHref}
            onGo={onGo}
          />
        </div>
      </div>
      <RatingsChart teams={rated} onGo={onGo} teamHref={teamHref} G={G} />
      <PowerTable teams={league.teams} shotAvg={league.shotAvg} teamHref={teamHref} onGo={onGo} />
      <Conferences standings={league.standings} byId={byId} teamHref={teamHref} onGo={onGo} />
      {children}
    </main>
  );
}

// ----- scoreboard -------------------------------------------------------------

function GameCard({ game, byId, teamHref, onGo }) {
  const played = game.state !== "pre" && game.home.score != null && game.away.score != null;
  const live = game.state === "live";
  const winner = played && game.state === "final" ? (game.home.score > game.away.score ? "home" : "away") : null;
  const status = live ? `${game.period} ${game.clock}`.trim() || "Live" : played ? "Final" : tipTime(game.tip);

  const side = (key, align) => {
    const s = game[key];
    const t = byId.get(s.seo);
    const lost = winner && winner !== key;
    const name = (
      <div style={{ fontFamily: FONT_DISPLAY, fontSize: 15, lineHeight: 1.25, color: C.MUTE, display: "grid", gap: 2, textAlign: align, minWidth: 0 }}>
        <div style={{ color: C.TXT, whiteSpace: "normal", overflowWrap: "break-word", textWrap: "balance" }}>
          {s.rank ? <span style={{ color: C.MUTE, fontSize: 12 }}>{s.rank} </span> : null}
          {s.short}
        </div>
        <div style={{ ...clip, fontSize: 12 }}>{s.record || (t ? "" : "Non-D1")}</div>
        {played && (
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 34, fontWeight: 500, lineHeight: 1.1, color: lost ? C.MUTE : C.TXT, marginTop: 4 }}>{s.score}</div>
        )}
      </div>
    );
    return t ? (
      <Go href={teamHref(t)} onGo={onGo} style={{ display: "block", minWidth: 0 }}>
        {name}
      </Go>
    ) : (
      name
    );
  };

  return (
    <div style={{ background: C.PANEL, border: `1px solid ${C.LINE}`, borderRadius: 24, padding: "18px 20px 16px", minWidth: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: played ? "end" : "center", gap: 10 }}>
        {side("away", "left")}
        <div style={{ display: "flex", paddingBottom: 2 }}>
          <TeamBadge team={byId.get(game.away.seo)} size={48} style={{ zIndex: 1 }} />
          <TeamBadge team={byId.get(game.home.seo)} size={48} style={{ marginLeft: -12 }} />
        </div>
        {side("home", "right")}
      </div>
      <div style={{ textAlign: "center", marginTop: 12, fontSize: 13, fontWeight: 500, color: C.MUTE }}>
        <div style={{ fontFamily: FONT_DISPLAY, color: live ? C.LOSS_FG : played ? C.MUTE : C.BRAND }}>{status}</div>
        {game.network && <div>{game.network}</div>}
      </div>
    </div>
  );
}

function Scoreboard({ games, byId, teamHref, onGo }) {
  const dates = useMemo(() => [...new Set(games.map((g) => g.date))].sort(), [games]);
  const openAt = useMemo(() => {
    const today = todayET();
    const withGames = dates.findIndex((d) => d >= today);
    return withGames >= 0 ? withGames : dates.length - 1;
  }, [dates]);
  const [i, setI] = useState(openAt);
  const [filter, setFilter] = useState("top");
  if (!dates.length) return null;
  const day = dates[Math.max(0, Math.min(i, dates.length - 1))];
  const all = games.filter((g) => g.date === day);
  const ranked = all.filter((g) => g.home.rank || g.away.rank);
  const shown = (filter === "top" && ranked.length ? ranked : all).slice().sort((a, b) => {
    const r = (g) => Math.min(g.home.rank || 99, g.away.rank || 99);
    return r(a) - r(b) || (a.tip || 0) - (b.tip || 0);
  });

  const arrow = (delta, label) => {
    const at = i + delta;
    const disabled = at < 0 || at > dates.length - 1;
    return (
      <button
        type="button"
        onClick={() => setI(Math.min(dates.length - 1, Math.max(0, at)))}
        disabled={disabled}
        aria-label={label}
        className="pill-toggle"
        style={{
          appearance: "none", cursor: disabled ? "default" : "pointer", width: 30, height: 30, borderRadius: 999, lineHeight: 1,
          border: `1px solid ${C.LINE}`, background: "transparent", color: disabled ? C.LINE : C.TXT, fontSize: 13,
        }}
      >
        {delta < 0 ? "‹" : "›"}
      </button>
    );
  };

  return (
    <Section title={dayLabel(day)} hint={`${all.length} game${all.length === 1 ? "" : "s"} · times in your timezone`}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        {arrow(-1, "Previous day")}
        {arrow(1, "Next day")}
        <span style={{ fontSize: 12, color: C.MUTE, marginRight: 8 }}>
          {dayDate(day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
        </span>
        <Pills
          value={filter}
          onChange={setFilter}
          options={[
            { key: "top", label: `Top 25 (${ranked.length})` },
            { key: "all", label: `All (${all.length})` },
          ]}
        />
      </div>
      {shown.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 330px), 1fr))", gap: 16 }}>
          {shown.map((g) => (
            <GameCard key={g.id} game={g} byId={byId} teamHref={teamHref} onGo={onGo} />
          ))}
        </div>
      ) : (
        <p style={{ color: C.MUTE, fontSize: 13 }}>No games.</p>
      )}
    </Section>
  );
}

// ----- AP Top 25 --------------------------------------------------------------

// One row per ranked team: the poll (points, first-place votes, movement), then
// how the team actually rates (adjusted ratings with D1 ranks, schedule), its
// form and its next game on the scoreboard. Sortable, so the poll can be
// re-ordered by what the numbers say.
function TopTwentyFive({ ap, byId, games, teamHref, onGo }) {
  const next = useMemo(() => {
    const out = new Map();
    const upcoming = (games || []).filter((g) => g.state === "pre").sort((a, b) => (a.tip || Infinity) - (b.tip || Infinity));
    for (const g of upcoming) {
      for (const [me, opp, home] of [[g.home, g.away, true], [g.away, g.home, false]]) {
        if (!out.has(me.seo)) out.set(me.seo, { opp, home, date: g.date });
      }
    }
    return out;
  }, [games]);
  const rows = (ap || [])
    .map((r) => {
      const t = r.id && byId.get(r.id);
      return t ? { ...t, poll: r, move: Number(r.prev) ? Number(r.prev) - r.rank : null } : null;
    })
    .filter(Boolean);
  if (!rows.length) return null;
  const rk = (t, k) => (t.ranks && t.ranks[k] ? <span style={{ color: C.MUTE, fontSize: 11, marginLeft: 5 }}>#{t.ranks[k]}</span> : null);
  const columns = [
    {
      key: "rank", label: "AP", align: "left", best: "low", value: (t) => t.poll.rank, weight: 700,
      cell: (t) => (
        <span style={{ fontFamily: FONT_DISPLAY, whiteSpace: "nowrap" }}>
          {t.poll.rank}
          {t.move ? <span style={{ fontSize: 11, fontWeight: 400, color: t.move > 0 ? "#1F8A3B" : C.LOSS_FG, marginLeft: 6 }}>{t.move > 0 ? `▲${t.move}` : `▼${-t.move}`}</span> : null}
          {!Number(t.poll.prev) ? <span style={{ fontSize: 11, fontWeight: 400, color: C.BRAND, marginLeft: 6 }}>new</span> : null}
        </span>
      ),
    },
    {
      key: "name", label: "Team", align: "left", sticky: true, best: "alpha", value: (t) => t.name,
      cell: (t) => (
        <Go href={teamHref(t)} onGo={onGo} style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600, whiteSpace: "nowrap" }}>
          <TeamBadge team={t} size={22} />
          {t.name}
          {t.poll.firstPlace ? <span style={{ color: C.MUTE, fontWeight: 400, fontSize: 11 }}>({t.poll.firstPlace})</span> : null}
        </Go>
      ),
    },
    { key: "pts", label: "PTS", title: "Poll points (first-place votes in brackets by the team)", best: "high", value: (t) => t.poll.points, cell: (t) => (t.poll.points != null ? t.poll.points.toLocaleString() : dash) },
    { key: "conf", label: "Conf", align: "left", best: "alpha", value: (t) => t.conf, cell: (t) => <span style={{ fontSize: 12, color: C.MUTE, whiteSpace: "nowrap" }}>{t.conf}</span> },
    { key: "w", label: "W-L", best: "high", value: (t) => (t.w + t.l ? t.w / (t.w + t.l) : 0), cell: (t) => `${t.w}-${t.l}`, weight: 600 },
    { key: "cw", label: "CONF", best: "high", value: (t) => (t.cw + t.cl ? t.cw / (t.cw + t.cl) : null), cell: (t) => (t.cw == null ? dash : `${t.cw}-${t.cl}`) },
    { key: "adjEM", label: "ADJ EM", title: "Adjusted efficiency margin, with its D1 rank", best: "high", weight: 600, cell: (t) => <span style={{ whiteSpace: "nowrap" }}><span style={{ color: t.adjEM >= 0 ? "#1F8A3B" : C.LOSS_FG }}>{signed(t.adjEM)}</span>{rk(t, "adjEM")}</span> },
    { key: "adjO", label: "ADJ O", title: "Adjusted offense, points per 100 possessions, with its D1 rank", best: "high", cell: (t) => <span style={{ whiteSpace: "nowrap" }}>{one(t.adjO)}{rk(t, "adjO")}</span> },
    { key: "adjD", label: "ADJ D", title: "Adjusted defense, points allowed per 100 possessions, with its D1 rank", best: "low", cell: (t) => <span style={{ whiteSpace: "nowrap" }}>{one(t.adjD)}{rk(t, "adjD")}</span> },
    { key: "adjT", label: "TEMPO", title: "Adjusted possessions per 40 minutes", best: "high", cell: (t) => one(t.adjT) },
    { key: "sos", label: "SOS", title: "Strength of schedule, with its D1 rank", best: "high", cell: (t) => <span style={{ whiteSpace: "nowrap" }}>{signed(t.sos)}{rk(t, "sos")}</span> },
    { key: "l10", label: "L10", best: "high", value: (t) => t.l10w, cell: (t) => `${t.l10w}-${t.l10l}` },
    { key: "streak", label: "STRK", best: "high", cell: (t) => (!t.streak ? dash : `${t.streak > 0 ? "W" : "L"}${Math.abs(t.streak)}`), color: (t) => (t.streak > 0 ? "#1F8A3B" : t.streak < 0 ? C.LOSS_FG : C.MUTE) },
    {
      key: "next", label: "Next", align: "left", sortable: false,
      cell: (t) => {
        const n = next.get(t.id);
        if (!n) return dash;
        const o = byId.get(n.opp.seo);
        return (
          <span style={{ whiteSpace: "nowrap", fontSize: 12 }}>
            <span style={{ color: C.MUTE }}>{["Today", "Tomorrow"].includes(dayLabel(n.date)) ? dayLabel(n.date) : dayDate(n.date).toLocaleDateString(undefined, { weekday: "short" })} {n.home ? "vs" : "@"} </span>
            {n.opp.rank ? <span style={{ color: C.MUTE, fontSize: 11 }}>{n.opp.rank} </span> : null}
            <Go href={o ? teamHref(o) : null} onGo={onGo} style={{ fontWeight: 600 }}>{o ? o.name : n.opp.short}</Go>
          </span>
        );
      },
    },
  ];
  return (
    <Section title="AP Top 25" hint="sort by any column · D1 ranks beside the adjusted ratings · next game on the scoreboard">
      <SortTable columns={columns} rows={rows} initialSort="rank" initialDir="asc" rowKey={(t) => t.id} minWidth={1040} />
    </Section>
  );
}

// ----- leaders ----------------------------------------------------------------

// Each board's rows hold the top 10 of D1, of every conference and of the AP
// Top 25 (see fetch-data), so narrowing to one of those still leaves ten.
function Leaders({ leaders, byId, playerHref, onGo, title = "Leaders", hint = "per game · min. 70% of team games", initial = "pts" }) {
  const [cat, setCat] = useState(initial);
  const [scope, setScope] = useState("");
  const confs = useMemo(() => [...new Set([...byId.values()].map((t) => t.conf).filter(Boolean))].sort(), [byId]);
  if (!leaders || !leaders.length) return null;
  const active = leaders.find((l) => l.key === cat) || leaders[0];
  const isPct = active.pct || active.key === "ts";
  const inScope = (r) => {
    if (!scope) return true;
    const t = byId.get(r.team);
    return !!t && (scope === "ap" ? !!t.ap : t.conf === scope);
  };
  const rows = active.rows.filter(inScope).slice(0, 10);
  const max = Math.max(...rows.map((r) => r.value), 0.0001);
  return (
    <Section title={title} hint={hint}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
        <Picker label="Show" display={scope === "ap" ? "AP Top 25" : scope || "All D1"} value={scope} onChange={setScope}>
          <option value="">All D1</option>
          <option value="ap">AP Top 25</option>
          {confs.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Picker>
        <Pills value={cat} onChange={setCat} options={leaders.map((l) => ({ key: l.key, label: l.label.replace("3-pointers made", "3PM").replace("True shooting %", "TS%") }))} />
      </div>
      <div style={{ display: "grid" }}>
        {!rows.length && <div style={{ fontSize: 13, color: C.MUTE, padding: "6px 0" }}>No qualifying players.</div>}
        {rows.map((r, i) => {
          const t = byId.get(r.team);
          return (
            <div key={r.team + r.slug} style={{ display: "grid", gridTemplateColumns: "22px 26px minmax(0,1fr) minmax(60px, 0.8fr) 50px", alignItems: "center", gap: 10, padding: "6px 0", borderBottom: `1px solid ${C.LINE}` }}>
              <span style={{ fontFamily: FONT_DISPLAY, fontSize: 12, color: C.MUTE }}>{i + 1}</span>
              <TeamBadge team={t} size={24} />
              <div style={{ minWidth: 0 }}>
                <Go href={playerHref(r.team, r.slug)} onGo={onGo} style={{ ...clip, display: "block", fontSize: 14, fontWeight: 600 }}>
                  {r.name}
                </Go>
                <div style={{ ...clip, fontSize: 11, color: C.MUTE }}>
                  {t ? t.name : r.team}
                  {r.detail ? ` · ${r.detail}` : ""}
                </div>
              </div>
              <div style={{ height: 8, background: C.PANEL_2, borderRadius: 99, overflow: "hidden" }}>
                <div style={{ width: `${(r.value / max) * 100}%`, height: "100%", background: t ? teamInk(t) : C.BRAND, borderRadius: 99 }} />
              </div>
              <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, textAlign: "right" }}>
                {isPct ? (r.value * 100).toFixed(1) : r.value.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ----- offense vs defense -------------------------------------------------------

function RatingsTip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const t = payload[0].payload;
  return (
    <div style={{ background: C.PANEL, border: `1px solid ${C.LINE}`, borderRadius: 12, padding: "8px 12px", fontSize: 12 }}>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
        {t.ap ? `#${t.ap} ` : ""}
        {t.name} <span style={{ color: C.MUTE, fontWeight: 400 }}>{t.w}-{t.l}</span>
      </div>
      <div style={{ color: C.MUTE }}>{t.conf}</div>
      <div style={{ marginTop: 4 }}>
        Adj O {t.adjO} · Adj D {t.adjD} · Adj EM {signed(t.adjEM)} · #{t.ranks.adjEM}
      </div>
    </div>
  );
}

// A highlighted team on the scatter: its color disc with the school logo on it
// (mascot emoji when there's no logo or it fails to load), like TeamBadge.
const LOGO_R = 13;

function LogoDot({ cx, cy, payload: t }) {
  const [broken, setBroken] = useState(false);
  if (cx == null || cy == null || !t) return null;
  const logo = t.logo && !broken;
  const s = LOGO_R * 2 * 0.64;
  const [top, bottom] = teamWash(t);
  const grad = `logo-dot-${t.id}`;
  return (
    <g style={{ cursor: "pointer" }}>
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      {/* white under the translucent wash, as the badge sits on a white page */}
      <circle cx={cx} cy={cy} r={LOGO_R} fill="#fff" stroke="#fff" strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={LOGO_R} fill={`url(#${grad})`} />
      {logo ? (
        <image
          href={`/logos/${t.id}.svg`}
          x={cx - s / 2}
          y={cy - s / 2}
          width={s}
          height={s}
          preserveAspectRatio="xMidYMid meet"
          onError={() => setBroken(true)}
          style={{ filter: "drop-shadow(0 0 0.6px #fff) drop-shadow(0 0 0.6px #fff)", pointerEvents: "none" }}
        />
      ) : (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={LOGO_R * 1.1} style={{ pointerEvents: "none" }}>
          {t.emoji || "🏀"}
        </text>
      )}
    </g>
  );
}

function RatingsChart({ teams, teamHref, onGo, G }) {
  const [conf, setConf] = useState("");
  const confs = useMemo(() => [...new Set(teams.map((t) => t.conf).filter(Boolean))].sort(), [teams]);
  if (teams.length < 5) return null;
  const avgO = teams.reduce((a, t) => a + t.adjO, 0) / teams.length;
  const avgD = teams.reduce((a, t) => a + t.adjD, 0) / teams.length;
  const focus = (t) => (conf ? t.conf === conf : !!t.ap);
  const back = teams.filter((t) => !focus(t));
  const front = teams.filter(focus);
  const ext = (k) => {
    const v = teams.map((t) => t[k]);
    return [Math.floor(Math.min(...v) - 2), Math.ceil(Math.max(...v) + 2)];
  };
  return (
    <Section
      title="Offense vs defense"
      hint="schedule-adjusted points per 100 possessions · up and right is better"
      boxed
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
        <Picker label="Highlight" display={conf || "AP Top 25"} value={conf} onChange={setConf}>
          <option value="">AP Top 25</option>
          {confs.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Picker>
        <span style={{ fontSize: 12, color: C.MUTE }}>
          {teams.length} {G.label.toLowerCase()} teams · click a dot to open the team
        </span>
      </div>
      <div style={{ width: "100%", height: 460 }}>
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 10, right: 16, bottom: 26, left: 4 }}>
            <CartesianGrid stroke={C.LINE} />
            <XAxis type="number" dataKey="adjO" domain={ext("adjO")} tick={{ fontSize: 11, fill: C.MUTE }} label={{ value: "Adjusted offense", position: "insideBottom", offset: -14, fontSize: 11, fill: C.MUTE }} />
            <YAxis type="number" dataKey="adjD" domain={ext("adjD")} reversed tick={{ fontSize: 11, fill: C.MUTE }} width={40} label={{ value: "Adjusted defense", angle: -90, position: "insideLeft", offset: 10, fontSize: 11, fill: C.MUTE }} />
            <ZAxis range={[36, 36]} />
            <ReferenceLine x={avgO} stroke={C.SEPARATOR} strokeDasharray="4 4" />
            <ReferenceLine y={avgD} stroke={C.SEPARATOR} strokeDasharray="4 4" />
            <Tooltip content={<RatingsTip />} cursor={false} />
            <Scatter data={back} fill={C.CHART_BASELINE} fillOpacity={0.55} onClick={(d) => onGo(teamHref(d.payload || d))} style={{ cursor: "pointer" }} />
            <Scatter data={front} shape={(p) => <LogoDot {...p} />} onClick={(d) => onGo(teamHref(d.payload || d))} style={{ cursor: "pointer" }} isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", fontSize: 12, marginTop: 6 }}>
        {front
          .slice()
          .sort((a, b) => b.adjEM - a.adjEM)
          .map((t) => (
            <Go key={t.id} href={teamHref(t)} onGo={onGo} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <TeamBadge team={t} size={18} />
              {t.name}
            </Go>
          ))}
      </div>
    </Section>
  );
}

// ----- every team ---------------------------------------------------------------

function TeamCell({ t, teamHref, onGo }) {
  return (
    <Go href={teamHref(t)} onGo={onGo} style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "var(--font-body)", fontWeight: 600 }}>
      <TeamBadge team={t} size={22} />
      {t.ap ? <span style={{ color: C.MUTE, fontWeight: 400, fontSize: 11 }}>{t.ap}</span> : null}
      {t.name}
    </Go>
  );
}

// Green when a percentage beats the D1 average by a point or more, red when it
// trails by as much.
const vsAvg = (a, b) => (a == null || b == null ? undefined : a - b >= 0.01 ? "#1F8A3B" : b - a >= 0.01 ? C.LOSS_FG : undefined);

function PowerTable({ teams, shotAvg, teamHref, onGo }) {
  const [view, setView] = useState("ratings");
  const zonePct = (k) => (shotAvg && shotAvg[k] && shotAvg[k][1] ? shotAvg[k][0] / shotAvg[k][1] : null);
  const avgRim = zonePct("rim"), avgMid = zonePct("mid"), avgThree = zonePct("three");
  const [query, setQuery] = useState("");
  const [conf, setConf] = useState("");
  const confs = useMemo(() => [...new Set(teams.map((t) => t.conf).filter(Boolean))].sort(), [teams]);
  const rows = teams.filter(
    (t) => (!conf || t.conf === conf) && (!query || `${t.name} ${t.mascot} ${t.full}`.toLowerCase().includes(query.toLowerCase()))
  );
  const lead = [
    { key: "name", label: "Team", align: "left", sticky: true, best: "alpha", value: (t) => t.name, cell: (t) => <TeamCell t={t} teamHref={teamHref} onGo={onGo} /> },
    { key: "conf", label: "Conf", align: "left", best: "alpha", value: (t) => t.conf, cell: (t) => <span style={{ fontSize: 12, color: C.MUTE }}>{t.conf}</span> },
    { key: "w", label: "W-L", best: "high", value: (t) => (t.w + t.l ? t.w / (t.w + t.l) : 0), cell: (t) => `${t.w}-${t.l}`, weight: 600 },
    { key: "adjEM", label: "ADJ EM", title: "Adjusted efficiency margin: expected point margin per 100 possessions vs an average D1 team on a neutral floor", best: "high", cell: (t) => signed(t.adjEM), color: (t) => (t.adjEM == null ? C.MUTE : t.adjEM >= 0 ? "#1F8A3B" : C.LOSS_FG), weight: 600 },
  ];
  // Shot profile, from play-by-play: where a team's shots come from (shares of
  // field goal attempts, summing to 100%) and how well it finishes there, then
  // the same for what its defense allows.
  const shotColumns = [
    { key: "rimShare", label: "RIM %FGA", title: "Share of field goal attempts at the rim: layups, dunks, tip-ins, hooks", best: "high", cell: (t) => pct(t.rimShare) },
    { key: "rimPct", label: "RIM FG%", title: "Field goal % at the rim", best: "high", cell: (t) => pct(t.rimPct), color: (t) => vsAvg(t.rimPct, avgRim) },
    { key: "midShare", label: "MID %FGA", title: "Share of field goal attempts that are two-point jumpers", best: "high", cell: (t) => pct(t.midShare) },
    { key: "midPct", label: "MID FG%", title: "Field goal % on two-point jumpers", best: "high", cell: (t) => pct(t.midPct), color: (t) => vsAvg(t.midPct, avgMid) },
    { key: "threeShare", label: "3PT %FGA", title: "Share of field goal attempts that are threes", best: "high", cell: (t) => pct(t.threeShare) },
    { key: "fg3Pct", label: "3P%", best: "high", cell: (t) => pct(t.fg3Pct), color: (t) => vsAvg(t.fg3Pct, avgThree) },
    { key: "oRimShare", label: "OPP RIM %FGA", title: "Share of opponents' attempts at the rim (lower is better)", best: "low", cell: (t) => pct(t.oRimShare) },
    { key: "oRimPct", label: "OPP RIM FG%", title: "Opponents' field goal % at the rim (lower is better)", best: "low", cell: (t) => pct(t.oRimPct), color: (t) => vsAvg(avgRim, t.oRimPct) },
    { key: "oThreeShare", label: "OPP 3PT %FGA", title: "Share of opponents' attempts that are threes", best: "low", cell: (t) => pct(t.oThreeShare) },
  ];
  const columns = view === "shots" ? [...lead, ...shotColumns] : [
    ...lead,
    { key: "adjO", label: "ADJ O", title: "Adjusted offense: points per 100 possessions vs an average D1 defense", best: "high", cell: (t) => one(t.adjO) },
    { key: "adjD", label: "ADJ D", title: "Adjusted defense: points allowed per 100 possessions vs an average D1 offense", best: "low", cell: (t) => one(t.adjD) },
    { key: "adjT", label: "ADJ T", title: "Adjusted tempo: possessions per 40 minutes vs an average D1 opponent", best: "high", cell: (t) => one(t.adjT) },
    { key: "sos", label: "SOS", title: "Strength of schedule: average Adj EM of D1 opponents played", best: "high", cell: (t) => signed(t.sos) },
    { key: "net", label: "RAW NET", title: "Unadjusted net rating: point margin per 100 possessions, every game", best: "high", cell: (t) => signed(t.net) },
    { key: "ppg", label: "PPG", best: "high", cell: (t) => one(t.ppg) },
    { key: "oppg", label: "OPP", best: "low", cell: (t) => one(t.oppg) },
    { key: "efg", label: "eFG%", best: "high", cell: (t) => pct(t.efg) },
    { key: "oEfg", label: "OPP eFG%", best: "low", cell: (t) => pct(t.oEfg) },
    { key: "fg3Pct", label: "3P%", best: "high", cell: (t) => pct(t.fg3Pct) },
    { key: "streak", label: "STRK", best: "high", cell: (t) => (!t.streak ? dash : `${t.streak > 0 ? "W" : "L"}${Math.abs(t.streak)}`), color: (t) => (t.streak > 0 ? "#1F8A3B" : t.streak < 0 ? C.LOSS_FG : C.MUTE) },
  ];
  return (
    <Section
      title="Every team"
      hint={view === "shots" ? "sort by any column · shot profile from play-by-play, shares of field goal attempts" : "sort by any column · ratings per 100 possessions, adjusted for opponent and venue"}
    >
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        {shotAvg && (
          <Pills options={[{ key: "ratings", label: "Ratings" }, { key: "shots", label: "Shot profile" }]} value={view} onChange={setView} />
        )}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a team…"
          aria-label="Find a team"
          style={{ fontFamily: "inherit", fontSize: 14, padding: "8px 14px", borderRadius: 999, border: `1px solid ${C.LINE}`, minWidth: 200, outline: "none" }}
        />
        <Picker label="Conference" display={conf || "All"} value={conf} onChange={setConf}>
          <option value="">All conferences</option>
          {confs.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Picker>
      </div>
      <SortTable key={view} columns={columns} rows={rows} initialSort="adjEM" rowKey={(t) => t.id} limit={query || conf ? null : 25} minWidth={980} numbered />
    </Section>
  );
}

// ----- conference standings -------------------------------------------------------

function Conferences({ standings, byId, teamHref, onGo }) {
  const list = (standings || []).filter((c) => c.teams.length);
  const [name, setName] = useState(() => {
    const power = ["SEC", "Big Ten", "Big 12", "ACC", "Big East"];
    return (list.find((c) => power.includes(c.name)) || list[0] || {}).name;
  });
  if (!list.length) return null;
  const conf = list.find((c) => c.name === name) || list[0];
  const rows = conf.teams.map((id) => byId.get(id)).filter(Boolean);
  const columns = [
    { key: "name", label: "Team", align: "left", sortable: false, cell: (t) => <TeamCell t={t} teamHref={teamHref} onGo={onGo} /> },
    { key: "conf", label: "CONF", sortable: false, cell: (t) => (t.cw == null ? dash : `${t.cw}-${t.cl}`), weight: 600 },
    { key: "w", label: "OVR", sortable: false, cell: (t) => `${t.w}-${t.l}` },
    { key: "adjEM", label: "ADJ EM", sortable: false, cell: (t) => signed(t.adjEM), color: (t) => (t.adjEM >= 0 ? "#1F8A3B" : C.LOSS_FG) },
    { key: "rank", label: "D1 RANK", sortable: false, cell: (t) => (t.ranks && t.ranks.adjEM ? `#${t.ranks.adjEM}` : dash) },
    { key: "adjO", label: "ADJ O", sortable: false, cell: (t) => one(t.adjO) },
    { key: "adjD", label: "ADJ D", sortable: false, cell: (t) => one(t.adjD) },
    { key: "l10", label: "L10", sortable: false, cell: (t) => `${t.l10w}-${t.l10l}` },
    { key: "streak", label: "STRK", sortable: false, cell: (t) => (!t.streak ? dash : `${t.streak > 0 ? "W" : "L"}${Math.abs(t.streak)}`), color: (t) => (t.streak > 0 ? "#1F8A3B" : C.LOSS_FG) },
  ];
  return (
    <Section title="Conference standings" hint="ncaa.com standings order">
      <div style={{ marginBottom: 12 }}>
        <Picker label="Conference" display={conf.name} value={conf.name} onChange={setName}>
          {list.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </Picker>
      </div>
      <SortTable columns={columns} rows={rows} rowKey={(t) => t.id} minWidth={720} numbered />
    </Section>
  );
}

