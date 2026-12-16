// ---------------------------------------------------------------------------
// Draft prospects: a hand-kept two-round board per league, shown at the foot
// of each league homepage and at /men/draft and /women/draft. No feed
// publishes mock drafts, so this file is edited by hand. Copy the order from
// the latest mock, then bump `asOf` and `sources`.
//
//   picks   in draft order. Pick n is in round ceil(n / picksPerRound).
//     name  exactly as it appears on the roster (Jr. / II / III may differ)
//     team  the ncaa.com slug (the team's id here, as in /men/team/<team>).
//           The page finds the player on that roster by name, so it can show
//           this season's stats and link to the player page. Leave it out for
//           anyone not in Division I, and set `from` to the club or country.
//     to    the team the mock sends them to, if the source names one
//   watch   players the mocks leave out (not yet eligible, or likely to stay
//           in school), shown after the last round
//
// Imported by the browser app and scripts/prerender.mjs, so keep it plain data.
// ---------------------------------------------------------------------------

export const PROSPECTS = {
  men: {
    draft: "2027 NBA Draft",
    asOf: "2026-12-15",
    picksPerRound: 30,
    blurb:
      "A two-round mock, not a final order. Analysts call 2027 a thin class without a clear No. 1, and it's the first draft under the NBA's new lottery rules.",
    sourceNote:
      "Picks 1–45 follow Jonathan Wasserman's two-round mock for Bleacher Report (Nov 17). Picks 46–60 are the next-best players on Jeremy Woo's ESPN top-100 board (Nov 5), in board order, without team fit.",
    sources: [
      ["Bleacher Report", "https://bleacherreport.com/articles/25534075-new-2027-nba-mock-draft-full-2-round-predictions-pro-comps"],
      ["ESPN", "https://abc7.com/post/2027-nba-draft-big-board-rankings-top-100-prospects/20017483/"],
    ],
    picks: [
      { name: "Tyran Stokes", team: "kansas", to: "Pelicans" },
      { name: "Caleb Holt", team: "arizona", to: "Kings" },
      { name: "Quentin Coleman", team: "illinois", to: "Bulls" },
      { name: "Bruce Branch III", team: "byu", to: "Rockets" },
      { name: "Jordan Smith Jr.", team: "arkansas", to: "Wizards" },
      { name: "Stefan Joksimovic", from: "Baskonia (Spain)", to: "Grizzlies" },
      { name: "Alijah Arenas", team: "southern-california", to: "Hawks" },
      { name: "Patrick Ngongba II", team: "duke", to: "Hornets" },
      { name: "Braylon Mullins", team: "uconn", to: "Thunder" },
      { name: "Ivan Kharchenkov", team: "arizona", to: "Rockets" },
      { name: "Davis Fogle", team: "gonzaga", to: "Pacers" },
      { name: "Amari Allen", team: "alabama", to: "Clippers" },
      { name: "Thomas Haugh", team: "florida", to: "Hornets" },
      { name: "Obinna Ekezie Jr.", team: "louisville", to: "Warriors" },
      { name: "Colben Landrew", team: "uconn", to: "Magic" },
      { name: "Abdou Toure", team: "arkansas", to: "Thunder" },
      { name: "Motiejus Krivas", team: "arizona", to: "Jazz" },
      { name: "Na'jai Hines", team: "uconn", to: "Nets" },
      { name: "Miikka Muurinen", team: "arkansas", to: "Hornets" },
      { name: "JJ Andrews", team: "arkansas", to: "Spurs" },
      { name: "Miles Sadler", team: "west-virginia", to: "Raptors" },
      { name: "Brandon McCoy Jr.", from: "Michigan", to: "Pistons" },
      { name: "Hugo Yimga-Moukouri", from: "Nanterre 92 (France)", to: "Suns" },
      { name: "Cheickh Niang", from: "Trento (Italy)", to: "Grizzlies" },
      { name: "Caleb Gaskins", team: "miami-fl", to: "Trail Blazers" },
      { name: "Jason Crowe Jr.", team: "missouri", to: "76ers" },
      { name: "David Mirkovic", team: "illinois", to: "Nets" },
      { name: "Jordan Scott", team: "michigan-st", to: "Celtics" },
      { name: "Stefan Vaaks", team: "illinois", to: "Grizzlies" },
      { name: "Tounde Yessoufou", team: "st-johns-ny", to: "Thunder" },
      { name: "Dash Daniels", from: "SE Melbourne (Australia)", to: "Jazz" },
      { name: "Billy Richmond III", team: "arkansas", to: "Jazz" },
      { name: "Malachi Moreno", team: "kentucky", to: "76ers" },
      { name: "Luigi Suigo", team: "villanova", to: "Wizards" },
      { name: "Amare Bynum", team: "ohio-st", to: "Raptors" },
      { name: "Sam Lewis", team: "virginia", to: "Wizards" },
      { name: "Matas Vokietaitis", team: "texas", to: "Wizards" },
      { name: "Kayden Mingo", team: "baylor", to: "Jazz" },
      { name: "Trey McKenney", team: "michigan", to: "Kings" },
      { name: "Paulius Murauskas", team: "arizona-st", to: "Hornets" },
      { name: "Pryce Sandfort", team: "nebraska", to: "Knicks" },
      { name: "Alvaro Folgueiras", team: "louisville", to: "Thunder" },
      { name: "Milan Momcilovic", team: "kentucky", to: "Bucks" },
      { name: "Rueben Chinyelu", team: "florida", to: "Kings" },
      { name: "Alex Condon", team: "florida", to: "Bucks" },
      { name: "Christian Collins", team: "southern-california" },
      { name: "Tyler Tanner", team: "vanderbilt" },
      { name: "Cameron Williams", team: "duke" },
      { name: "Baba Oladotun", team: "maryland" },
      { name: "Matt Able", team: "north-carolina" },
      { name: "Juke Harris", team: "tennessee" },
      { name: "Jeremy Fears Jr.", team: "michigan-st" },
      { name: "Shelton Henderson", team: "miami-fl" },
      { name: "Nik Khamenia", team: "uconn" },
      { name: "Miles Byrd", team: "providence" },
      { name: "Joseph Tugler", team: "houston" },
      { name: "Moustapha Thiam", team: "michigan" },
      { name: "Michael Ruzic", team: "lsu" },
      { name: "Andrej Stojakovic", team: "illinois" },
      { name: "Paul McNeil Jr.", team: "north-carolina-st" },
    ],
    watch: [],
  },
  women: {
    draft: "2027 WNBA Draft",
    asOf: "2026-12-15",
    picksPerRound: 15,
    blurb:
      "A first-round mock plus the players it leaves out. Nobody has published a second round yet. The NCAA's eligibility change means some top players may stay in school, so this board is less settled than usual.",
    sourceNote:
      "Round 1 follows The Athletic's mock (Sabreena Merchant, Chantel Jennings and Annie Costabile) as reprinted by Bleacher Report on Nov 22. It treats JuJu Watkins, Hannah Hidalgo and Addy Brown as ineligible for 2027. The rest of the list comes from Jack Bonin's Bleacher Report mock (Nov 15) and The IX's draft board (Oct 13).",
    sources: [
      ["Bleacher Report / The Athletic", "https://bleacherreport.com/articles/25536405-new-wnba-mock-draft-2027-drops-top-experts-amid-juju-watkins-hannah-hidalgo-speculation"],
      ["Bleacher Report", "https://bleacherreport.com/articles/25533124-2027-wnba-mock-draft-predictions-after-toronto-tempo-wins-juju-watkins-lottery"],
      ["The IX", "https://www.theixsports.com/features/the-ix-basketballs-2027-wnba-draft-board-v1-0/"],
    ],
    picks: [
      { name: "Madison Booker", team: "texas", to: "Tempo" },
      { name: "Mikaylah Williams", team: "lsu", to: "Comets" },
      { name: "Tessa Johnson", team: "south-carolina", to: "Mystics" },
      { name: "Kymora Johnson", team: "virginia", to: "Storm" },
      { name: "Clara Strack", team: "kentucky", to: "Fire" },
      { name: "Chloe Kitts", team: "south-carolina", to: "Sparks" },
      { name: "Sarah Cissé", from: "France", to: "Sparks" },
      { name: "Aïnhoa Risacher", from: "France", to: "Liberty" },
      { name: "Oluchi Okananwa", team: "maryland", to: "Wings" },
      { name: "Talaysia Cooper", team: "ole-miss", to: "Fever" },
      { name: "KK Arnold", team: "uconn", to: "Sky" },
      { name: "S'Mya Nichols", team: "kansas", to: "Sky" },
      { name: "Zhang Ziyu", from: "China", to: "Wings" },
      { name: "Emma Giacchetti", from: "Campobasso (Italy)", to: "Valkyries" },
      { name: "Kaylene Smikle", team: "tennessee", to: "Lynx" },
    ],
    watch: [
      { name: "JuJu Watkins", team: "southern-california", note: "No. 1 on other boards if she's eligible" },
      { name: "Hannah Hidalgo", team: "notre-dame", note: "Top five on other boards if she's eligible" },
      { name: "MiLaysia Fulwiley", team: "lsu", note: "No. 7 in Bleacher Report's Nov 15 mock" },
      { name: "Ashlyn Watkins", team: "south-carolina", note: "No. 12 in Bleacher Report's Nov 15 mock" },
      { name: "Addy Brown", team: "ucla", note: "On The IX's watch list" },
      { name: "Avery Koenen", team: "north-dakota-st", note: "On The IX's watch list" },
    ],
  },
};

const SUFFIX = /\b(jr|sr|ii|iii|iv)\b\.?/g;
const norm = (s) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(SUFFIX, "").replace(/[^a-z]/g, "");

/** The roster entry for a prospect, or null when they aren't on that roster. */
export function findOnRoster(prospect, roster = []) {
  const key = norm(prospect.name);
  return roster.find((p) => norm(p.name) === key) || null;
}

/** The board as rows: { ...prospect, pick, round } for picks, round "watch" for the rest. */
export function boardRows(board) {
  const picks = board.picks.map((p, i) => ({ ...p, pick: i + 1, round: Math.ceil((i + 1) / board.picksPerRound) }));
  return [...picks, ...(board.watch || []).map((p) => ({ ...p, pick: null, round: "watch" }))];
}
