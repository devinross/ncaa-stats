// ---------------------------------------------------------------------------
// Everything that differs between this site and its NBA / WNBA siblings
// (`nba-analytics`, `wnba-analytics`), in one module — plus the one thing they
// don't have: two leagues in a single site. Men's and women's Division I share
// every page; GENDERS is the only place they differ.
//
// Imported by the browser app AND `scripts/fetch-data.mjs`, so it must stay
// free of browser globals and run in plain Node.
//
// ## Seasons
//
// A college season straddles two calendar years, like the NBA's. A season is
// its **start year as an integer** everywhere internally — 2026 means the
// 2026-27 season — and is spelled out through `seasonLabel` wherever a person
// sees it. On disk it's the integer: public/data/men/2026/.
// ---------------------------------------------------------------------------

export const LEAGUE = {
  name: "NCAA",
  /** The ncaa-api instance the fetch script calls (https://github.com/henrygd/ncaa-api). */
  apiHost: "https://ncaa-api.henrygd.me",
  webHost: "https://www.ncaa.com",
  /** The season in progress. Bump it when a new season tips off in November. */
  currentSeason: 2026,
  /** Regulation: two 20-minute halves (men) or four 10-minute quarters (women) — 40 either way. */
  regulationMinutes: 40,
  /**
   * Share of a team's games a player must appear in for a per-game average to
   * count as a leader. Same rule as the NBA site.
   */
  leaderMinShare: 0.7,
};

export const GENDERS = {
  men: {
    key: "men",
    sport: "basketball-men",
    label: "Men's",
    long: "Men's Basketball",
    short: "MBB",
  },
  women: {
    key: "women",
    sport: "basketball-women",
    label: "Women's",
    long: "Women's Basketball",
    short: "WBB",
  },
};
export const GENDER_KEYS = Object.keys(GENDERS);

/** 2026 -> "2026-27". */
export function seasonLabel(startYear) {
  const y = Number(startYear);
  if (!Number.isFinite(y)) return String(startYear);
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

/** "2026-27" -> 2026, or null for anything that isn't a season label. */
export function parseSeasonLabel(text) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(text || "").trim());
  if (!m) return null;
  const start = Number(m[1]);
  return Number(m[2]) === (start + 1) % 100 ? start : null;
}

/** First and last day the fetcher looks for games in a season (ISO dates). */
export function seasonWindow(startYear) {
  const y = Number(startYear);
  return { first: `${y}-11-01`, last: `${y + 1}-04-12` };
}

/**
 * Emoji "logo" per team, matched on the mascot ("Blue Devils", "Wildcats") —
 * the site shows one wherever a logo would go, since schools' marks aren't ours
 * to serve. Ordered so a more specific keyword is tested before a general one
 * it contains ("Blue Devils" before "Devils", "Yellow Jackets" before "Jackets").
 * Anything that doesn't match falls back to a basketball.
 */
export const MASCOT_EMOJI = [
  [/blue devil|sun devil|demon deacon|devil|demon/i, "😈"],
  [/yellow jacket|hornet|bee\b|bees\b|stinger/i, "🐝"],
  [/wildcat|bobcat|lynx|cougar|panther|puma|catamount|jaguar|bearcat|lion|tiger|leopard|cats\b/i, "🐯"],
  [/bulldog|terrier|husk|dawg|greyhound|hound|dog/i, "🐶"],
  [/bear|bruin|grizzl|kodiak/i, "🐻"],
  [/wolf|wolves|wolfpack|lobo|coyote|fox/i, "🐺"],
  [/eagle|hawk|falcon|osprey|owl|raven|cardinal|jay|blackbird|bird|phoenix|griffin|gryphon|warhawk|seahawk|thunderbird/i, "🦅"],
  [/duck|penguin|pelican|gamecock|rooster|chick/i, "🐤"],
  [/tar heel|wolverine|badger|beaver|terrapin|turtle|gator|crocodile|alligator|razorback|hog|boar/i, "🐾"],
  [/longhorn|bull\b|bulls\b|bison|buffalo|ram\b|rams\b|mustang|bronco|colt|stallion|horse|maverick|steer|cowboy|cowgirl|rancher/i, "🐂"],
  [/spartan|trojan|warrior|knight|crusader|titan|gladiator|paladin|patriot|minutem|minute|musketeer|cavalier|commodore/i, "🛡️"],
  [/pirate|buccaneer|corsair|privateer|seawolves|mariner|sailor|anchor|shipbuilder/i, "🏴‍☠️"],
  [/aztec|seminole|ute\b|utes\b|chief|warrior/i, "🪶"],
  [/shark|dolphin|gator|seahawk|marlin|wave|tide|tritons|tritons|surf/i, "🌊"],
  [/flame|fire|blaze|sun\b|suns\b/i, "🔥"],
  [/thunder|lightning|storm|hurricane|cyclone|tornado|wind/i, "⚡"],
  [/mountaineer|highlander|peak|summit|climber|hiker/i, "⛰️"],
  [/miner|digger|prospector|forty|49er|golden/i, "⛏️"],
  [/rebel|raider|ranger|pioneer|explorer|settler|frontier|pilgrim|hoya/i, "🤠"],
  [/hoosier|boilermaker|engineer|tech/i, "⚙️"],
  [/irish|leprechaun|shamrock/i, "☘️"],
  [/gael|celt|viking|norse|dane|scot|highland/i, "⚔️"],
  [/saint|friar|monk|bishop|angel|preacher|crusader|quaker|deacon|cardinal/i, "⛪"],
  [/orange|citrus/i, "🍊"],
  [/rattler|snake|viper|cobra|serpent|anteater|camel|hawk|lizard/i, "🐍"],
  [/rocket|jet|flyer|aviator|pilot|zip|racer/i, "🚀"],
  [/hatter|beacon|sycamore|tree|oak|ironwood|acorn|leaf|bonnie/i, "🌲"],
  [/ram|goat|mule|billiken/i, "🐐"],
  [/fighting|tribe|hawkeye|jayhawk|shocker|wave|spider|herd|thundering/i, "💥"],
];

export function emojiFor(mascot) {
  const hit = MASCOT_EMOJI.find(([re]) => re.test(String(mascot || "")));
  return hit ? hit[1] : "🏀";
}
