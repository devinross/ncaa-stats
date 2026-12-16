import React, { useEffect, useState } from "react";
import { C, FONT_DISPLAY, BOX } from "./palette";
import { loadTeam } from "./api.js";
import { PROSPECTS, findOnRoster } from "./prospects.js";
import TeamBadge from "./TeamBadge.jsx";
import { Section, Go, one, pct, dash } from "./ui.jsx";

// The draft prospects page: the hand-kept watch list from prospects.js, each
// player matched to this season's roster so their line is live and their name
// links to their player page.

const fmtAsOf = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/** { [teamId]: bundle } for every team on the list, filled in as each loads. */
function useBundles(gender, season, ids) {
  const [bundles, setBundles] = useState({});
  const key = ids.join(",");
  useEffect(() => {
    let alive = true;
    setBundles({});
    for (const id of ids) {
      loadTeam(gender, season, id).then(
        (b) => alive && setBundles((m) => ({ ...m, [id]: b })),
        () => alive && setBundles((m) => ({ ...m, [id]: { roster: [] } }))
      );
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gender, season, key]);
  return bundles;
}

function StatCell({ label, children }) {
  return (
    <div style={{ textAlign: "right", minWidth: 44 }}>
      <div style={{ fontSize: 10, color: C.MUTE, letterSpacing: 1.2, textTransform: "uppercase", fontWeight: 600 }}>{label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 16, marginTop: 2 }}>{children}</div>
    </div>
  );
}

function ProspectRow({ rank, prospect, team, player, loading, pathFor, onGo }) {
  const href = team && player && player.slug ? pathFor({ team, player: player.slug }) : null;
  const teamHref = team ? pathFor({ team }) : null;
  const meta = team
    ? [team.name, player && player.pos, player && player.year].filter(Boolean)
    : [prospect.from || "Outside Division I"];
  return (
    <li className="prospect-row" style={{ ...BOX, padding: "14px 18px", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, color: C.BRAND, width: 30, textAlign: "right" }}>{rank}</div>
      <Go href={teamHref} onGo={onGo} title={team ? team.name : undefined}>
        <TeamBadge team={team} size={42} />
      </Go>
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <Go href={href} onGo={onGo} style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 16 }}>
          {prospect.name}
        </Go>
        <div style={{ fontSize: 12, color: C.MUTE, marginTop: 2 }}>{meta.join(" · ")}</div>
        {prospect.note && <div style={{ fontSize: 13, marginTop: 6 }}>{prospect.note}</div>}
      </div>
      {team && (
        <div className="prospect-stats" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          {player ? (
            <>
              <StatCell label="GP">{player.gp ?? dash}</StatCell>
              <StatCell label="PTS">{one(player.pts)}</StatCell>
              <StatCell label="REB">{one(player.reb)}</StatCell>
              <StatCell label="AST">{one(player.ast)}</StatCell>
              <StatCell label="TS%">{pct(player.ts)}</StatCell>
              <StatCell label="3P%">{pct(player.fg3Pct)}</StatCell>
            </>
          ) : (
            <span style={{ fontSize: 12, color: C.MUTE }}>{loading ? "Loading stats…" : "Not on this season's roster"}</span>
          )}
        </div>
      )}
    </li>
  );
}

function Board({ G, league, season, pathFor, onGo }) {
  const board = PROSPECTS[G.key];
  const byId = new Map(league.teams.map((t) => [t.id, t]));
  const ids = [...new Set(board.players.map((p) => p.team).filter((id) => id && byId.has(id)))];
  const bundles = useBundles(G.key, season, ids);
  return (
    <>
      <p style={{ color: C.MUTE, fontSize: 14, maxWidth: 720, margin: "0 0 18px" }}>{board.blurb}</p>
      <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
        {board.players.map((prospect, i) => {
          const team = prospect.team ? byId.get(prospect.team) || null : null;
          const bundle = team ? bundles[team.id] : null;
          const player = bundle ? findOnRoster(prospect, bundle.roster) : null;
          return (
            <ProspectRow
              key={prospect.name}
              rank={i + 1}
              prospect={prospect}
              team={team}
              player={player}
              loading={!!team && !bundle}
              pathFor={pathFor}
              onGo={onGo}
            />
          );
        })}
      </ol>
      <p style={{ fontSize: 12, color: C.MUTE, marginTop: 18 }}>
        Order compiled from{" "}
        {board.sources.map(([label, url], i) => (
          <React.Fragment key={url}>
            {i > 0 && (i === board.sources.length - 1 ? " and " : ", ")}
            <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.BRAND }}>
              {label}
            </a>
          </React.Fragment>
        ))}{" "}
        boards as of {fmtAsOf(board.asOf)}. Stats are this season's per-game averages.
      </p>
    </>
  );
}

export default function DraftView({ G, league, season, pathFor, onGo }) {
  const board = PROSPECTS[G.key];
  if (!board) return null;
  return (
    <div className="hf-container" style={{ paddingTop: 24 }}>
      <Section title="Watch list" hint={`Updated ${fmtAsOf(board.asOf)}`}>
        <Board G={G} league={league} season={season} pathFor={pathFor} onGo={onGo} />
      </Section>
    </div>
  );
}
