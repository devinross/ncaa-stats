import React, { useEffect, useMemo, useRef, useState } from "react";
import { C, FONT_DISPLAY } from "./palette";
import { loadTeam } from "./api.js";
import { PROSPECTS, findOnRoster, boardRows } from "./prospects.js";
import TeamBadge from "./TeamBadge.jsx";
import { Section, Go, SortTable, Pills, one, pct, dash } from "./ui.jsx";

// The draft board: the hand-kept mock from prospects.js, one round at a time.
// Each college player is matched to this season's roster, so their line is
// live and their name links to their player page.

const fmtAsOf = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/** True once `ref` has come within a screen of the viewport (and stays true). */
function useNearView(ref) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") return setNear(true);
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "100% 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near, ref]);
  return near;
}

/** { [teamId]: bundle } for the given teams, filled in as each loads. Loads are cached in api.js. */
function useBundles(gender, season, ids, enabled) {
  const [bundles, setBundles] = useState({});
  const key = ids.join(",");
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    for (const id of ids) {
      loadTeam(gender, season, id).then(
        (b) => alive && setBundles((m) => (m[id] ? m : { ...m, [id]: b })),
        () => alive && setBundles((m) => ({ ...m, [id]: { roster: [] } }))
      );
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gender, season, key, enabled]);
  return bundles;
}

const stat = (key, label, fmt, title) => ({
  key,
  label,
  title,
  best: "high",
  value: (r) => (r.player ? r.player[key] : null),
  cell: (r) => (r.player ? fmt(r.player[key]) : dash),
});

function Board({ G, league, season, pathFor, onGo }) {
  const board = PROSPECTS[G.key];
  const ref = useRef(null);
  const near = useNearView(ref);
  const byId = useMemo(() => new Map(league.teams.map((t) => [t.id, t])), [league]);
  const all = useMemo(() => boardRows(board), [board]);

  const tabs = useMemo(() => {
    const rounds = [...new Set(all.map((r) => r.round))];
    return rounds.map((r) => ({ key: String(r), label: r === "watch" ? "Also watching" : `Round ${r}` }));
  }, [all]);
  const [tab, setTab] = useState(tabs[0].key);

  const shown = all.filter((r) => String(r.round) === tab);
  const ids = [...new Set(shown.map((r) => r.team).filter((id) => id && byId.has(id)))];
  const bundles = useBundles(G.key, season, ids, near);

  const rows = shown.map((r) => {
    const team = r.team ? byId.get(r.team) || null : null;
    const bundle = team ? bundles[team.id] : null;
    return { ...r, teamObj: team, player: bundle ? findOnRoster(r, bundle.roster) : null, loading: !!team && !bundle };
  });
  const isWatch = tab === "watch";
  const hasTo = rows.some((r) => r.to);

  const columns = [
    ...(isWatch
      ? []
      : [{ key: "pick", label: "PICK", align: "left", best: "low", weight: 700, cell: (r) => <span style={{ fontFamily: FONT_DISPLAY, color: C.BRAND }}>{r.pick}</span> }]),
    {
      key: "name",
      label: "Player",
      align: "left",
      sticky: true,
      best: "alpha",
      value: (r) => r.name,
      cell: (r) => {
        const href = r.teamObj && r.player && r.player.slug ? pathFor({ team: r.teamObj, player: r.player.slug }) : null;
        const sub = r.teamObj
          ? [r.teamObj.name, r.player && r.player.pos, r.player && r.player.year].filter(Boolean).join(" · ")
          : r.from || "Outside Division I";
        return (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <TeamBadge team={r.teamObj} size={26} />
            <span style={{ display: "grid", gap: 1, textAlign: "left" }}>
              <Go href={href} onGo={onGo} style={{ fontWeight: 600 }}>
                {r.name}
              </Go>
              <span style={{ fontSize: 11, color: C.MUTE, fontFamily: "inherit" }}>{sub}</span>
            </span>
          </span>
        );
      },
    },
    ...(hasTo && !isWatch
      ? [{ key: "to", label: "MOCK TEAM", align: "left", best: "alpha", value: (r) => r.to || null, cell: (r) => <span style={{ fontSize: 12 }}>{r.to || dash}</span> }]
      : []),
    ...(isWatch
      ? [{ key: "note", label: "Why", align: "left", sortable: false, cell: (r) => <span style={{ fontSize: 12, whiteSpace: "normal" }}>{r.note}</span> }]
      : []),
    stat("gp", "GP", (v) => v ?? dash, "Games played"),
    stat("pts", "PTS", one, "Points per game"),
    stat("reb", "REB", one, "Rebounds per game"),
    stat("ast", "AST", one, "Assists per game"),
    stat("ts", "TS%", (v) => pct(v), "True shooting percentage"),
    stat("fg3Pct", "3P%", (v) => pct(v), "Three-point percentage"),
  ];

  return (
    <div ref={ref}>
      <p style={{ color: C.MUTE, fontSize: 14, maxWidth: 760, margin: "0 0 14px" }}>{board.blurb}</p>
      <div style={{ marginBottom: 12 }}>
        <Pills options={tabs} value={tab} onChange={setTab} />
      </div>
      <SortTable
        key={tab}
        columns={columns}
        rows={rows}
        initialSort={isWatch ? null : "pick"}
        initialDir="asc"
        rowKey={(r) => r.name}
        minWidth={isWatch ? 900 : 820}
      />
      <p style={{ fontSize: 12, color: C.MUTE, marginTop: 14, maxWidth: 760 }}>
        {board.sourceNote} Sources:{" "}
        {board.sources.map(([label, url], i) => (
          <React.Fragment key={url}>
            {i > 0 && ", "}
            <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.BRAND }}>
              {label}
            </a>
          </React.Fragment>
        ))}
        . Stats are this season's per-game averages. Players outside Division I have no stats here.
      </p>
    </div>
  );
}

/** The board as a section at the foot of a league homepage. */
export function DraftSection({ G, league, season, pathFor, onGo }) {
  const board = PROSPECTS[G.key];
  if (!board) return null;
  return (
    <Section id="draft-prospects" title={`${board.draft} prospects`} hint={`mock draft · updated ${fmtAsOf(board.asOf)}`}>
      <Board G={G} league={league} season={season} pathFor={pathFor} onGo={onGo} />
    </Section>
  );
}

export default function DraftView({ G, league, season, pathFor, onGo }) {
  const board = PROSPECTS[G.key];
  if (!board) return null;
  return (
    <div className="hf-container" style={{ paddingTop: 24 }}>
      <Section title="Mock draft" hint={`Updated ${fmtAsOf(board.asOf)}`}>
        <Board G={G} league={league} season={season} pathFor={pathFor} onGo={onGo} />
      </Section>
    </div>
  );
}
