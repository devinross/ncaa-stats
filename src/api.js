// ---------------------------------------------------------------------------
// Data layer: static snapshots written by `npm run fetch`.
//
//   /data/index.json                              which seasons exist per league
//   /data/<gender>/<season>/league.json           teams, standings, AP, leaders, scoreboard
//   /data/<gender>/<season>/teams/<seo>.json      games, roster, player game logs
//
// Everything fetched is kept in memory for the session; the promise is cached
// so two components asking at once share one request.
// ---------------------------------------------------------------------------
import { useEffect, useState } from "react";

const cache = new Map();

function loadJson(path) {
  const hit = cache.get(path);
  if (hit) return hit;
  const request = fetch(path, { cache: "no-cache" }).then((res) => {
    if (!res.ok) throw new Error(`Couldn't load ${path} (HTTP ${res.status}). Run \`npm run fetch\` to create it.`);
    return res.json();
  });
  cache.set(path, request);
  request.catch(() => cache.delete(path));
  return request;
}

export const loadIndex = () => loadJson("/data/index.json");
export const loadLeague = (gender, season) => loadJson(`/data/${gender}/${season}/league.json`);
export const loadTeam = (gender, season, id) => loadJson(`/data/${gender}/${season}/teams/${id}.json`);

/** { loading, error, data } for a loader; keeps the last data while the next loads. */
export function useAsync(run, deps, enabled = true) {
  const [state, setState] = useState({ loading: enabled, error: null, data: null });
  useEffect(() => {
    if (!enabled) {
      setState({ loading: false, error: null, data: null });
      return;
    }
    let alive = true;
    setState((s) => ({ loading: true, error: null, data: s.data }));
    run().then(
      (data) => alive && setState({ loading: false, error: null, data }),
      (error) => alive && setState({ loading: false, error, data: null })
    );
    return () => {
      alive = false;
    };
    // `enabled` is a dependency too: a load that was waiting on something
    // else (the season index) has to start once it's allowed to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);
  return state;
}
