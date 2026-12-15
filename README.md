# NCAA Stats — setup guide

The college sibling of `nba-analytics` and `wnba-analytics`: a React dashboard
for **every Division I men's and women's basketball team**, in the same
Highlight Factory look. Each league has:

- **A league page** (`/men`, `/women`): the scoreboard with a day stepper (Top 25
  or all games), the AP Top 25, per-game leaders, an offense-vs-defense chart of
  every team, a sortable/searchable table of all of D1, and conference standings.
- **A team page** (`/men/team/duke`): a scouting-style summary, net/offensive/
  defensive rating and pace with D1 ranks, the four factors on both ends,
  shooting, the season's margins game by game, results, upcoming games, roster
  and conference standings.
- **A player page** (`/men/team/duke/<player>`): season line, game-by-game chart,
  shooting splits and the full game log.

Same idea as the NBA site: the browser never calls an API. `npm run fetch`
downloads the data and writes static JSON under `public/data/`; the site only
reads those.

## Where the data comes from

[ncaa-api](https://github.com/henrygd/ncaa-api), a JSON front end for ncaa.com:

| Endpoint | Used for |
| --- | --- |
| `/standings/<sport>/d1` | the list of D1 schools, conferences, W-L |
| `/rankings/<sport>/d1/associated-press` | AP Top 25 |
| `/scoreboard/<sport>/d1/YYYY/MM/DD/all-conf` | every game, every day of the season |
| `/game/<id>/boxscore` | team and player stats for each finished game |
| `/game/<id>/play-by-play` | shot types, shot zones and the assist network |

Everything else — possessions, offensive/defensive/net rating, pace, the four
factors, true shooting, usage, D1 ranks, leaders — is computed in
`scripts/fetch-data.mjs` from the box scores. Possessions use the college
convention `FGA − ORB + TO + 0.475 × FTA`, averaged across both teams.

### Schedule-adjusted ratings

The headline numbers (Adj O, Adj D, Adj EM, Adj T, SOS) are KenPom-style: each
game's efficiency is scaled by the quality of the opponent's other end, and the
ratings are recomputed until they settle (`adjustRatings` in the fetch script).
Adj EM is the expected margin per 100 possessions against an average D1 team on
a neutral floor. Only D1-vs-D1 games count, home court is worth ~1.4% per side,
and each team starts with 1.5 games of a D1-average prior so early-season
ratings don't swing on a couple of blowouts. Differences from KenPom: no
preseason ratings, no recency weighting, and ncaa.com doesn't mark neutral
sites, so those count as home games for the listed home team. The raw,
unadjusted net rating is still shown alongside.

### Shot profiles and the assist network

These come from play-by-play, parsed in `scripts/pbp.mjs`. ncaa.com describes
every shot in words but gives no court coordinates, so there's no shot chart of
dots: shots are placed in three zones by kind — **at the rim** (layups, dunks,
tip-ins, hooks), **mid-range** (other twos) and **three**.

The feed comes in two formats. Men's games name each shot's value and kind and
the assister ("makes two point layup (X assists)"). Women's games name only the
kind ("Jumper MISSED by …") and no assists, so a women's jumper is split into
two or three using the player's 3PA/3PM from the box score, and there's no
women's assist network. Every team-game is checked against its box score
(attempts, makes, threes, assists within 2) and left out if it doesn't match;
each chart says how many games it covers.

### Rotations and on/off

Who was on the floor is rebuilt from play-by-play: the box score's starters,
then every "Subbing in / Subbing out" row (`readStints` in `scripts/pbp.mjs`).
A team-game counts only if its lineup stays at five and the minutes it implies
are within 5% of the box score's (the typical gap is 0.2%); about 94% of men's
and 99% of women's team-games pass. On/off is points scored and allowed per 100
possessions with a player on the floor vs off it, with possessions estimated
from each game's pace, since the feed doesn't mark them. Lineups come from the
same stints: every five-man unit's minutes and net rating, the team's 20
most-used fives with 5+ minutes kept in its file.

### Prerendering

`npm run build` runs `scripts/prerender.mjs` after Vite: one HTML file per
league, team and player page, each with its own title, description, canonical
and JSON-LD (from `src/pageMeta.js`, which the app also uses on client-side
navigation) and a plain-HTML summary of the page's numbers that React replaces
on mount. Same approach as the NBA site.

### Share images

Every page's `og:image` is its own 1200x630 card (team logo on its color disc,
the name, the key numbers), drawn with the NBA site's renderer
(`scripts/og-cards.mjs`, resvg). Unlike the NBA site, cards aren't written at
build time: at ~10,700 cards and a nightly deploy that's ~570 MB per deploy.
Instead `/og/<page>.png` is rewritten to `api/og.js`, which draws the card on
first request from the deployment's own data, and the CDN caches it. The page's
URL carries `?v=<hash of the card's contents>` (`scripts/og-spec.mjs`, shared
by both), so a card is redrawn only when its numbers change. `public/og.png` is
the site-wide fallback (`npm run og` redraws it).

### Sitemap

`npm run build` runs `scripts/sitemap.mjs` after Vite. `dist/sitemap.xml` is a
sitemap index pointing at `sitemap-pages.xml` (home and league pages) and one
teams file and one players file per league and season
(`sitemap-men-2026-players.xml`), so Search Console reports indexing per group
and no file nears the 50,000-URL limit. It also writes `dist/robots.txt`.

ncaa.com box scores don't carry a player id (the `id` is the jersey number), so
players are identified by team + name.

## Running it

```bash
npm install
npm run fetch          # both leagues, current season
npm run dev            # http://localhost:5175
npm run build          # static site in dist/
```

Options: `npm run fetch -- --gender women`, `--season 2025` (a past season),
`--refresh-days 3` (how many recent days of scoreboards to re-check; default 3).

**First run is slow.** The public API allows 3 requests a second, and a full
season is ~5,500 box scores per league — the script stays under that limit, so
the first fetch of a season takes a while (~15 minutes per league in mid-
December, longer later in the season). Everything that can't change any more —
finished box scores, scoreboards for days that are over — is cached in
`data-cache/`, so every later run only fetches the last few days and takes a
minute or two. To go faster, run your own instance and point the script at it:

```bash
docker run --rm -p 3000:3000 henrygd/ncaa-api
NCAA_API=http://localhost:3000 NCAA_RPS=20 npm run fetch
```

## Season rollover

Bump `currentSeason` in `src/league.js` when a new season tips off in November.

## Files

```
scripts/fetch-data.mjs   API -> public/data/ (all the stats math lives here)
src/league.js            men's/women's config, seasons, mascot emoji
src/routes.js            URL scheme, shared by the app and the fetcher
src/App.jsx              header (Men's / Women's switch), context strip, tabs, footer
src/LeagueView.jsx       league page
src/TeamView.jsx         team page
src/PlayerView.jsx       player page
src/ui.jsx               section, tiles, sortable table, pickers
src/palette.js, index.css, BrandMark.jsx   copied from nba-analytics
```
