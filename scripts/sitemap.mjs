// Writes the sitemaps and robots.txt into dist/ from the built data files.
//
// dist/sitemap.xml is a sitemap index pointing at smaller files, so Search
// Console reports indexing per group and no file nears the 50,000-URL limit
// as seasons pile up:
//
//   sitemap-pages.xml                 home + each league page, every season
//   sitemap-<gender>-<season>-teams.xml
//   sitemap-<gender>-<season>-players.xml   players who have appeared in a game
//
// Runs after `vite build`, so the nightly refresh regenerates it: new players
// get listed, departed ones drop.

import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE } from "../src/config.js";
import { buildPath } from "../src/routes.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(root, "public/data");
const distDir = resolve(root, "dist");
const read = (p) => JSON.parse(readFileSync(resolve(dataDir, p), "utf8"));
const MAX_URLS = 50000;

const index = read("index.json");
const currentSeason = index.currentSeason;
const today = (index.generatedAt || new Date().toISOString()).slice(0, 10);

const files = []; // { name, urls: [[path, lastmod, changefreq, priority]] }
const pages = { name: "sitemap-pages.xml", urls: [["/", today, "daily", "1.0"]] };
files.push(pages);

for (const [gender, { seasons }] of Object.entries(index.genders)) {
  for (const { season } of [...seasons].sort((a, b) => b.season - a.season)) {
    const dir = `${gender}/${season}`;
    if (!existsSync(resolve(dataDir, dir, "league.json"))) continue;
    const live = Number(season) === Number(currentSeason);
    // A finished season won't change again.
    const freq = live ? "daily" : "yearly";
    const league = read(`${dir}/league.json`);
    const lastmod = (league.meta?.generatedAt || index.generatedAt || today).slice(0, 10);
    // The live men's league page is "/" (its canonical), already listed.
    const leagueUrl = buildPath({ gender, season, currentSeason });
    if (!(live && leagueUrl === "/men")) pages.urls.push([leagueUrl, lastmod, freq, live ? "0.9" : "0.6"]);
    if (live) pages.urls.push([buildPath({ gender, view: "draft" }), lastmod, "weekly", "0.7"]);

    const teams = { name: `sitemap-${gender}-${season}-teams.xml`, urls: [] };
    const players = { name: `sitemap-${gender}-${season}-players.xml`, urls: [] };
    for (const team of league.teams) {
      teams.urls.push([buildPath({ gender, season, currentSeason, team }), lastmod, freq, live ? "0.8" : "0.5"]);
      const file = resolve(dataDir, dir, "teams", `${team.id}.json`);
      if (!existsSync(file)) continue;
      const { roster = [] } = JSON.parse(readFileSync(file, "utf8"));
      for (const p of roster) {
        if (!p.slug || !(p.gp > 0)) continue;
        players.urls.push([buildPath({ gender, season, currentSeason, team, player: p.slug }), lastmod, freq, live ? "0.6" : "0.4"]);
      }
    }
    for (const f of [teams, players]) if (f.urls.length) files.push(f);
  }
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const urlset = (urls) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(([p, lastmod, freq, pri]) => `  <url><loc>${esc(SITE.url + p)}</loc><lastmod>${lastmod}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority></url>`)
  .join("\n")}
</urlset>
`;

// Clear sitemaps from an earlier build so a dropped season doesn't linger.
for (const f of readdirSync(distDir)) if (/^sitemap.*\.xml$/.test(f)) unlinkSync(resolve(distDir, f));

for (const f of files) {
  if (f.urls.length > MAX_URLS) {
    console.error(`sitemap: ${f.name} has ${f.urls.length} URLs, over the ${MAX_URLS} limit for one file.`);
    process.exit(1);
  }
  writeFileSync(resolve(distDir, f.name), urlset(f.urls));
}

const newest = (f) => f.urls.reduce((a, u) => (u[1] > a ? u[1] : a), "");
writeFileSync(
  resolve(distDir, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${files.map((f) => `  <sitemap><loc>${SITE.url}/${f.name}</loc><lastmod>${newest(f)}</lastmod></sitemap>`).join("\n")}
</sitemapindex>
`
);
writeFileSync(resolve(distDir, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`);

const total = files.reduce((a, f) => a + f.urls.length, 0);
console.log(`sitemap: index of ${files.length} files, ${total} URLs — ${files.map((f) => `${f.name.replace(/^sitemap-|\.xml$/g, "")} ${f.urls.length}`).join(", ")}`);
