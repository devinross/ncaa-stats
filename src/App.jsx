import React, { useEffect, useMemo, useState } from "react";
import { C, FONT_DISPLAY } from "./palette";
import { SITE, NAV_LINKS, appStoreLink } from "./config.js";
import { GENDERS, LEAGUE, seasonLabel } from "./league.js";
import { parsePath, buildPath } from "./routes.js";
import { pageMeta, applyHead } from "./pageMeta.js";
import { loadIndex, loadLeague, loadTeam, useAsync } from "./api.js";
import BrandMark from "./BrandMark.jsx";
import TeamBadge from "./TeamBadge.jsx";
import LeagueView from "./LeagueView.jsx";
import TeamView from "./TeamView.jsx";
import PlayerView from "./PlayerView.jsx";
import DraftView from "./DraftView.jsx";
import { PROSPECTS } from "./prospects.js";
import { Picker } from "./ui.jsx";

// ---------------------------------------------------------------------------
// The shell: header, the context strip (league or team), Team / Players tabs,
// and the footer — laid out like the NBA site, with a Men's / Women's switch
// in the header since this site carries two leagues.
// ---------------------------------------------------------------------------

function Center({ children }) {
  return (
    <div style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ maxWidth: 520, textAlign: "center", color: C.TXT }}>{children}</div>
    </div>
  );
}

function ArrowIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14" />
      <path d="M13 6l6 6-6 6" />
    </svg>
  );
}

function MainSiteButton({ style }) {
  return (
    <a href={SITE.parentUrl} className="hf-btn hf-btn--primary" style={{ padding: "7px 20px 7px 16px", gap: 12, textAlign: "left", ...style }}>
      <ArrowIcon />
      <span style={{ display: "grid", gap: 1, lineHeight: 1.15 }}>
        <span style={{ fontSize: 14 }}>Try App</span>
        <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.8 }}>Film + stats</span>
      </span>
    </a>
  );
}

const navItemStyle = { fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: C.TXT };

function Logo({ onGo }) {
  return (
    <a
      href="/"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onGo("/men");
      }}
      style={{ display: "inline-flex", alignItems: "center", gap: 10 }}
      aria-label={`${SITE.name}, powered by ${SITE.parentName}`}
    >
      <BrandMark size={30} />
      <span className="brand-text" style={{ display: "grid", gap: 1 }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 18, letterSpacing: "-0.01em", lineHeight: 1.1 }}>{SITE.name}</span>
        <span
          className="brand-sub"
          style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: C.MUTE, lineHeight: 1.1, whiteSpace: "nowrap" }}
        >
          Powered by {SITE.parentName}
        </span>
      </span>
    </a>
  );
}

/** Men's / Women's segmented switch. Keeps you on the league (or draft) page of the other side. */
function GenderSwitch({ gender, onGo, currentSeason, view }) {
  return (
    <div role="tablist" aria-label="League" style={{ display: "inline-flex", border: `1px solid ${C.LINE}`, borderRadius: 999, padding: 3, gap: 2 }}>
      {Object.values(GENDERS).map((g) => {
        const active = g.key === gender;
        const href = buildPath({ gender: g.key, season: currentSeason, currentSeason, view });
        return (
          <a
            key={g.key}
            role="tab"
            aria-selected={active}
            href={href}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onGo(href);
            }}
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 600,
              fontSize: 13,
              padding: "6px 14px",
              borderRadius: 999,
              background: active ? C.BRAND : "transparent",
              color: active ? C.ON_BRAND : C.TXT,
            }}
          >
            {g.label}
          </a>
        );
      })}
    </div>
  );
}

function SiteHeader({ gender, onGo, currentSeason, view }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        backdropFilter: "saturate(140%) blur(10px)",
        WebkitBackdropFilter: "saturate(140%) blur(10px)",
        background: "color-mix(in srgb, var(--ink) 78%, transparent)",
        borderBottom: `1px solid ${scrolled || open ? C.LINE : "transparent"}`,
        transition: "border-color .2s",
      }}
    >
      <div className="hf-container" style={{ height: 64, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div className="header-left" style={{ display: "flex", alignItems: "center", gap: 22, minWidth: 0 }}>
          <Logo onGo={onGo} />
          <GenderSwitch gender={gender} onGo={onGo} currentSeason={currentSeason} view={view} />
        </div>
        <nav style={{ display: "flex", alignItems: "center", gap: 26 }} className="hf-nav-desktop">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} style={navItemStyle}>
              {l.label}
            </a>
          ))}
          <MainSiteButton />
        </nav>
        <button
          type="button"
          aria-label="Menu"
          aria-expanded={open}
          className="hf-nav-mobile"
          onClick={() => setOpen((v) => !v)}
          style={{
            display: "none", alignItems: "center", justifyContent: "center", width: 38, height: 38, padding: 0,
            borderRadius: 10, background: "transparent", border: `1px solid ${C.LINE}`, color: C.TXT, cursor: "pointer",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>
      {open && (
        <div className="hf-container" style={{ paddingBottom: 16 }}>
          <nav style={{ display: "grid", gap: 4 }}>
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} style={{ ...navItemStyle, padding: "12px 4px" }}>
                {l.label}
              </a>
            ))}
            <MainSiteButton style={{ marginTop: 12, justifyContent: "flex-start" }} />
          </nav>
        </div>
      )}
    </header>
  );
}

function Stat({ label, children }) {
  return (
    <div style={{ textAlign: "right" }}>
      <div style={{ fontSize: 11, color: C.MUTE, letterSpacing: 1.5, textTransform: "uppercase", fontWeight: 600 }}>{label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22 }}>{children}</div>
    </div>
  );
}

function SeasonPicker({ season, seasons, onPick }) {
  if (!seasons || seasons.length < 2) return null;
  return (
    <Picker label="Season" display={seasonLabel(season)} value={season} onChange={(v) => onPick(Number(v))}>
      {seasons.map((s) => (
        <option key={s} value={s}>
          {seasonLabel(s)}
        </option>
      ))}
    </Picker>
  );
}

function LeagueBar({ G, league, season, seasons, onPickSeason, draftHref, onGo }) {
  const games = league.meta.games;
  return (
    <div className="hf-container" style={{ paddingTop: 22, paddingBottom: 18, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
      <div>
        <div className="hf-eyebrow" style={{ fontSize: 10, marginBottom: 2 }}>
          {LEAGUE.name} Division I · {G.long}
        </div>
        <h1 style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 22, letterSpacing: "-0.02em", lineHeight: 1.1, margin: 0 }}>
          {seasonLabel(season)} {G.label} College Basketball Stats
        </h1>
        <div style={{ fontSize: 12, color: C.MUTE, marginTop: 2 }}>
          Every D1 team, one page{league.meta.generatedAt ? ` · updated ${fmtUpdated(league.meta.generatedAt)}` : ""}
        </div>
      </div>
      <div style={{ display: "flex", gap: 22, alignItems: "center", flexWrap: "wrap" }}>
        <SeasonPicker season={season} seasons={seasons} onPick={onPickSeason} />
        {draftHref && (
          <TabButton href={draftHref} onGo={onGo}>
            Draft prospects
          </TabButton>
        )}
        <div style={{ display: "flex", gap: 22 }}>
          <Stat label="Teams">{league.teams.length}</Stat>
          <Stat label="Games">{games ? games.toLocaleString() : "—"}</Stat>
        </div>
      </div>
    </div>
  );
}

function DraftBar({ G, leagueHref, onGo }) {
  const board = PROSPECTS[G.key];
  return (
    <div className="hf-container" style={{ paddingTop: 22, paddingBottom: 18, borderBottom: `1px solid ${C.LINE}` }}>
      <a
        className="hf-eyebrow"
        href={leagueHref}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          onGo(leagueHref);
        }}
        style={{ fontSize: 10, marginBottom: 8, display: "inline-block" }}
      >
        ‹ {G.long}
      </a>
      <h1 style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 22, letterSpacing: "-0.02em", lineHeight: 1.1, margin: 0 }}>
        {board.draft} Prospects
      </h1>
      <div style={{ fontSize: 12, color: C.MUTE, marginTop: 2 }}>The top {G.label.toLowerCase()} college players to watch, with this season's stats</div>
    </div>
  );
}

const fmtUpdated = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/** A <select> of every team, grouped by conference. */
function TeamPicker({ team, teams, onPick }) {
  const groups = useMemo(() => {
    const m = new Map();
    for (const t of teams) {
      const k = t.conf || "Other";
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(t);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [teams]);
  return (
    <div className="team-picker" style={{ position: "relative", display: "inline-flex", alignItems: "center", gap: 8 }}>
      <h1 style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 22, letterSpacing: "-0.02em", lineHeight: 1.1, whiteSpace: "nowrap", margin: 0 }}>
        {team.ap ? <span style={{ color: C.MUTE, fontWeight: 500, fontSize: 16 }}>#{team.ap} </span> : null}
        {team.name}
        <span className="sr-only"> {team.mascot} — team and player stats</span>
      </h1>
      <span aria-hidden="true" style={{ color: C.BRAND, fontSize: 13, lineHeight: 1 }}>▾</span>
      <select
        value={team.id}
        onChange={(e) => onPick(e.target.value)}
        aria-label="Select team"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, appearance: "none", WebkitAppearance: "none", border: "none", background: "transparent", cursor: "pointer" }}
      >
        {groups.map(([conf, list]) => (
          <optgroup key={conf} label={conf}>
            {list.map((t) => (
              <option key={t.id} value={t.id}>
                {t.emoji} {t.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

function TeamBar({ G, team, teams, league, onPick, leagueHref, onGo, season, seasons, onPickSeason }) {
  return (
    <div className="hf-container" style={{ paddingTop: 22, paddingBottom: 18, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
      <div>
        <a
          className="hf-eyebrow"
          href={leagueHref}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            onGo(leagueHref);
          }}
          style={{ fontSize: 10, marginBottom: 8, display: "inline-block" }}
        >
          ‹ {seasonLabel(season)} {G.long}
        </a>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <TeamBadge team={team} size={50} />
          <div>
            <TeamPicker team={team} teams={teams} onPick={onPick} />
            <div style={{ fontSize: 12, color: C.MUTE, marginTop: 2 }}>
              {[team.mascot, team.conf].filter(Boolean).join(" · ")}
              {league.meta.generatedAt ? ` · updated ${fmtUpdated(league.meta.generatedAt)}` : ""}
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 22, alignItems: "center", flexWrap: "wrap" }}>
        <SeasonPicker season={season} seasons={seasons} onPick={onPickSeason} />
        <Stat label="Record">
          {team.w}
          <span style={{ color: C.MUTE }}>–</span>
          {team.l}
        </Stat>
        {team.cw != null && (
          <Stat label="Conf">
            {team.cw}
            <span style={{ color: C.MUTE }}>–</span>
            {team.cl}
          </Stat>
        )}
        {team.ranks && team.ranks.adjEM && (
          <Stat label="D1 rank">
            {team.ranks.adjEM}
            <span style={{ color: C.MUTE, fontSize: 13, fontWeight: 500 }}>/{teams.filter((t) => t.adjEM != null).length}</span>
          </Stat>
        )}
      </div>
    </div>
  );
}

function TabButton({ active, href, onGo, children }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onGo(href);
      }}
      className={`hf-btn ${active ? "hf-btn--primary" : "hf-btn--ghost"}`}
      style={{ padding: "9px 20px", fontSize: 14 }}
    >
      {children}
    </a>
  );
}

function FooterCol({ title, links }) {
  return (
    <div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, letterSpacing: "0.08em", textTransform: "uppercase", color: C.MUTE, marginBottom: 12 }}>{title}</div>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 9 }}>
        {links.map(([label, href]) => (
          <li key={label}>
            <a href={href} style={{ color: C.TXT, fontSize: 15 }}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SiteFooter({ updated }) {
  return (
    <footer style={{ borderTop: `1px solid ${C.LINE}`, marginTop: 40, background: C.PANEL }}>
      <div className="hf-container" style={{ padding: "44px 24px", display: "flex", flexWrap: "wrap", gap: 24, justifyContent: "space-between" }}>
        <div style={{ maxWidth: 340 }}>
          <a href={SITE.parentUrl} style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <BrandMark size={30} />
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 18, letterSpacing: "-0.01em" }}>{SITE.parentName}</span>
          </a>
          <p style={{ color: C.MUTE, marginTop: 12, fontSize: 15 }}>{SITE.tagline}</p>
        </div>
        <div style={{ display: "flex", gap: 56, flexWrap: "wrap" }}>
          <FooterCol
            title={SITE.parentName}
            links={[
              ["Home", SITE.parentUrl],
              ["NBA Stats", SITE.nbaUrl],
              ["WNBA Stats", SITE.wnbaUrl],
              ["Blog", `${SITE.parentUrl}/blog`],
            ]}
          />
          <FooterCol
            title="This site"
            links={[
              ["Men's basketball", "/men"],
              ["Women's basketball", "/women"],
              ["NBA draft prospects", "/men/draft"],
              ["WNBA draft prospects", "/women/draft"],
              ["Get the app", appStoreLink("footer")],
              ["Contact", `mailto:${SITE.contactEmail}`],
            ]}
          />
        </div>
      </div>
      <div className="hf-container" style={{ padding: "18px 24px", borderTop: `1px solid ${C.LINE}`, color: C.MUTE, fontSize: 13 }}>
        © 2026 {SITE.parentName}. Stats from ncaa.com via ncaa-api{updated ? `, updated ${updated}` : ""}. Not affiliated with the NCAA.
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------------------

export default function App() {
  const index = useAsync(() => loadIndex(), []);
  const [pathname, setPathname] = useState(() => window.location.pathname);
  useEffect(() => {
    const read = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const navigate = (href) => {
    if (href !== window.location.pathname) window.history.pushState({}, "", href);
    setPathname(href);
    window.scrollTo({ top: 0 });
  };

  const currentSeason = index.data ? index.data.currentSeason : LEAGUE.currentSeason;
  const seasonsFor = (g) => ((index.data && index.data.genders[g] && index.data.genders[g].seasons) || []).map((s) => s.season);
  const route = useMemo(() => parsePath(pathname, { seasonsFor, currentSeason }), [pathname, index.data]);
  const G = GENDERS[route.gender];

  const leagueState = useAsync(() => loadLeague(route.gender, route.season), [route.gender, route.season], !!index.data);
  const league = leagueState.data && leagueState.data.meta.gender === route.gender ? leagueState.data : null;
  const team = league && route.teamSlug ? league.teams.find((t) => t.id === route.teamSlug) || null : null;
  const teamState = useAsync(() => loadTeam(route.gender, route.season, team.id), [route.gender, route.season, team && team.id], !!team);

  const updated = league && league.meta.generatedAt ? fmtUpdated(league.meta.generatedAt) : null;

  // Same title, description and canonical the prerendered page was built with.
  useEffect(() => {
    const roster = (team && teamState.data && teamState.data.roster) || [];
    const player = route.playerSlug ? roster.find((x) => x.slug === route.playerSlug) || null : null;
    applyHead(pageMeta({
      gender: route.gender,
      season: route.season,
      archive: Number(route.season) !== Number(currentSeason),
      team,
      player,
      view: route.view,
      path: pathname,
    }));
  }, [team, route.playerSlug, route.view, route.gender, route.season, currentSeason, pathname, teamState.data]);

  const pathFor = (over = {}) => buildPath({ gender: route.gender, season: route.season, currentSeason, ...over });
  const seasons = seasonsFor(route.gender);

  let body;
  const err = index.error || leagueState.error;
  if (err) {
    body = (
      <Center>
        <div className="hf-panel" style={{ padding: "26px 28px", textAlign: "left" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 18, marginBottom: 10 }}>Couldn't load data</div>
          <code style={{ color: C.LOSS_FG, fontSize: 13 }}>{String(err.message)}</code>
          <p style={{ marginTop: 12, color: C.MUTE, fontSize: 14 }}>
            The site reads saved data under <code>public/data/</code>. Generate it with <code>npm run fetch</code>.
          </p>
        </div>
      </Center>
    );
  } else if (!league) {
    body = (
      <Center>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 20, color: C.BRAND }}>Loading {G.long}…</div>
      </Center>
    );
  } else if (route.view === "draft" && PROSPECTS[route.gender]) {
    body = (
      <>
        <DraftBar G={G} leagueHref={pathFor()} onGo={navigate} />
        <DraftView key={route.gender} G={G} league={league} season={route.season} pathFor={pathFor} onGo={navigate} />
      </>
    );
  } else if (!team) {
    body = (
      <>
        <LeagueBar
          G={G}
          league={league}
          season={route.season}
          seasons={seasons}
          onPickSeason={(s) => navigate(buildPath({ gender: route.gender, season: s, currentSeason }))}
          draftHref={PROSPECTS[route.gender] && Number(route.season) === Number(currentSeason) ? buildPath({ gender: route.gender, view: "draft" }) : null}
          onGo={navigate}
        />
        <LeagueView key={`${route.gender}:${route.season}`} G={G} league={league} pathFor={pathFor} onGo={navigate} />
      </>
    );
  } else {
    const bundle = teamState.data;
    const tab = route.playerSlug ? "players" : "team";
    const firstPlayer = bundle && bundle.roster[0] ? bundle.roster[0].slug : null;
    body = (
      <>
        <TeamBar
          G={G}
          team={team}
          teams={league.teams}
          league={league}
          onPick={(id) => navigate(pathFor({ team: { id } }))}
          leagueHref={pathFor()}
          onGo={navigate}
          season={route.season}
          seasons={seasons}
          onPickSeason={(s) => navigate(buildPath({ gender: route.gender, season: s, currentSeason, team }))}
        />
        <nav className="hf-container" style={{ display: "flex", alignItems: "center", gap: 10, paddingBottom: 18, borderBottom: `1px solid ${C.LINE}` }}>
          <TabButton active={tab === "team"} href={pathFor({ team })} onGo={navigate}>
            Team
          </TabButton>
          <TabButton active={tab === "players"} href={pathFor({ team, player: route.playerSlug || firstPlayer })} onGo={navigate}>
            Players
          </TabButton>
        </nav>
        {teamState.error ? (
          <Center>
            <code style={{ color: C.LOSS_FG }}>{String(teamState.error.message)}</code>
          </Center>
        ) : !bundle || teamState.loading ? (
          <Center>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 16, color: C.BRAND }}>Loading {team.name}…</div>
          </Center>
        ) : tab === "team" ? (
          <TeamView key={team.id} G={G} team={team} league={league} bundle={bundle} pathFor={pathFor} onGo={navigate} />
        ) : (
          <PlayerView
            key={team.id}
            G={G}
            team={team}
            league={league}
            bundle={bundle}
            slug={route.playerSlug}
            pathFor={pathFor}
            onGo={navigate}
          />
        )}
      </>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: C.INK, color: C.TXT }}>
      <SiteHeader gender={route.gender} onGo={navigate} currentSeason={currentSeason} view={route.view} />
      {body}
      <SiteFooter updated={updated} />
    </div>
  );
}
