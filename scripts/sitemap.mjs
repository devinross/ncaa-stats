// Writes dist/sitemap.xml and dist/robots.txt from the built data files.
//
// Lists both league pages, every team page and every player who has played,
// for every season in public/data/index.json. Runs after `vite build`, so the
// nightly refresh regenerates it: new players get listed, departed ones drop.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE } from "../src/config.js";
import { buildPath } from "../src/routes.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(root, "public/data");
const distDir = resolve(root, "dist");
const read = (p) => JSON.parse(readFileSync(resolve(dataDir, p), "utf8"));

const index = read("index.json");
const currentSeason = index.currentSeason;
const today = (index.generatedAt || new Date().toISOString()).slice(0, 10);

const urls = []; // [path, lastmod, changefreq, priority]
urls.push(["/", today, "daily", "1.0"]);
for (const [gender, { seasons }] of Object.entries(index.genders)) {
  for (const { season } of [...seasons].sort((a, b) => b.season - a.season)) {
    const live = Number(season) === Number(currentSeason);
    const freq = live ? "daily" : "yearly";
    const dir = `${gender}/${season}`;
    if (!existsSync(resolve(dataDir, dir, "league.json"))) continue;
    const league = read(`${dir}/league.json`);
    const lastmod = (league.meta?.generatedAt || index.generatedAt || today).slice(0, 10);
    urls.push([buildPath({ gender, season, currentSeason }), lastmod, freq, live ? "0.9" : "0.6"]);
    for (const team of league.teams) {
      urls.push([buildPath({ gender, season, currentSeason, team }), lastmod, freq, live ? "0.8" : "0.5"]);
      const file = resolve(dataDir, dir, "teams", `${team.id}.json`);
      if (!existsSync(file)) continue;
      const { roster = [] } = JSON.parse(readFileSync(file, "utf8"));
      for (const p of roster) {
        if (!p.slug || !(p.gp > 0)) continue;
        urls.push([buildPath({ gender, season, currentSeason, team, player: p.slug }), lastmod, freq, live ? "0.6" : "0.4"]);
      }
    }
  }
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(([p, lastmod, freq, pri]) => `  <url><loc>${esc(SITE.url + p)}</loc><lastmod>${lastmod}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority></url>`)
  .join("\n")}
</urlset>
`;
if (urls.length > 50000) {
  console.error(`sitemap: ${urls.length} URLs is over the 50,000 limit for one file.`);
  process.exit(1);
}
writeFileSync(resolve(distDir, "sitemap.xml"), xml);
writeFileSync(resolve(distDir, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`);
console.log(`sitemap: ${urls.length} URLs + robots.txt`);
