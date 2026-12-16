// ---------------------------------------------------------------------------
// Draft prospects: a hand-kept watch list per league, shown at /men/draft and
// /women/draft. No feed publishes mock drafts, so this is edited by hand. Read
// the latest boards (ESPN, CBS, Bleacher Report, SI, The IX), reorder the
// list, and bump `asOf`.
//
//   team    the ncaa.com slug (the team's id here, as in /men/team/<team>).
//           The page finds the player on that team's roster by name and links
//           to their player page with this season's stats. Leave it out for a
//           player who isn't in Division I (`from` names the club).
//   name    exactly as it appears on the roster.
//
// Imported by the browser app and scripts/prerender.mjs, so keep it plain data.
// ---------------------------------------------------------------------------

export const PROSPECTS = {
  men: {
    draft: "2027 NBA Draft",
    asOf: "2026-12-15",
    blurb:
      "An early watch list, not a mock draft. Analysts call 2027 a thin class without a clear No. 1, and it's the first draft under the NBA's new lottery rules.",
    sources: [
      ["ESPN", "https://www.espn.com/nba/story/_/id/49101766/2027-nba-mock-draft-no-1-pick-options-top-players-race-picks"],
      ["CBS Sports", "https://cbssports.com/nba/news/2027-nba-mock-draft-tyran-stokes"],
      ["Bleacher Report", "https://bleacherreport.com/articles/25534075-new-2027-nba-mock-draft-full-2-round-predictions-pro-comps"],
      ["SI", "https://www.si.com/nba/nba-draft/way-too-early-2027-nba-draft-big-board-top-30-prospects"],
    ],
    players: [
      { name: "Tyran Stokes", team: "kansas", note: "Most boards have him at No. 1. Scored 27 against Duke in preseason." },
      { name: "Stefan Joksimovic", from: "Baskonia (Spain)", note: "International prospect and the main challenger for No. 1." },
      { name: "Caleb Holt", team: "arizona", note: "Freshman guard who shows up as a possible No. 1." },
      { name: "Braylon Mullins", team: "uconn", note: "Returning sophomore shooter." },
      { name: "Jordan Smith Jr.", team: "arkansas", note: "Freshman guard in most first-round mocks." },
      { name: "Motiejus Krivas", team: "arizona", note: "Returning senior center." },
      { name: "Thomas Haugh", team: "florida", note: "Returning senior forward." },
      { name: "Patrick Ngongba", team: "duke", note: "Junior center in Duke's frontcourt." },
      { name: "Bruce Branch III", team: "byu", note: "Freshman forward who shows up as a possible No. 1." },
    ],
  },
  women: {
    draft: "2027 WNBA Draft",
    asOf: "2026-12-15",
    blurb:
      "An early watch list, not a mock draft. The NCAA's eligibility change means some of these players may stay in school, so this board is less settled than usual.",
    sources: [
      ["Bleacher Report", "https://bleacherreport.com/articles/25536405-new-wnba-mock-draft-2027-drops-top-experts-amid-juju-watkins-hannah-hidalgo-speculation"],
      ["The IX", "https://www.theixsports.com/features/the-ix-basketballs-2027-wnba-draft-board-v1-0/"],
      ["CBS Sports", "https://mauth.cbssports.com/womens-college-basketball/news/2027-wnba-mock-draft-juju-watkins-first-round-projections/"],
    ],
    players: [
      { name: "JuJu Watkins", team: "southern-california", note: "Still the projected No. 1, if she declares this year." },
      { name: "Madison Booker", team: "texas", note: "One mock has her going No. 1 to the Toronto Tempo." },
      { name: "Mikaylah Williams", team: "lsu", note: "Guard projected near the top of the first round." },
      { name: "Hannah Hidalgo", team: "notre-dame", note: "Analysts see her as one of the hardest evaluations at the top." },
      { name: "Clara Strack", team: "kentucky", note: "Senior center, and one of the best shot-blockers in the country." },
      { name: "Chloe Kitts", team: "south-carolina", note: "Forward on South Carolina's frontcourt." },
      { name: "Daniele Paunksnyte", from: "International", note: "Early international prospect." },
    ],
  },
};

/** The roster entry for a prospect, or null when they aren't on that roster. */
export function findOnRoster(prospect, roster = []) {
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  return roster.find((p) => norm(p.name) === norm(prospect.name)) || null;
}
