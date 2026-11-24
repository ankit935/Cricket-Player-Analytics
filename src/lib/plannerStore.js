// Scoreboards used ONLY by the Match planner. Separate from the main matches data.
//  - public/teamPlanner.json  : shared with everyone (commit it to the repo)
//  - browser storage          : scoreboards uploaded on this device
import { useEffect, useMemo, useRef, useState } from "react";

const KEY = "cat_planner";
const valid = (m) =>
  m && Array.isArray(m.innings) && m.innings.every((i) => i && Array.isArray(i.bat) && Array.isArray(i.bowl));
const loadLocal = () => {
  try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter(valid); } catch { return []; }
};
const saveLocal = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ } };

export function usePlannerMatches() {
  const [repo, setRepo] = useState([]);
  const [local, setLocal] = useState(loadLocal);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}teamPlanner.json`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => Array.isArray(j) && setRepo(j.filter(valid)))
      .catch(() => {});
  }, []);

  const matches = useMemo(() => {
    const seen = new Set();
    return [...repo, ...local]
      .filter((m) => (seen.has(m.id) ? false : seen.add(m.id)))
      .sort((a, b) => (Date.parse(a.date) || 0) - (Date.parse(b.date) || 0)); // oldest first
  }, [repo, local]);

  const ref = useRef([]);
  ref.current = matches;

  const add = (m) => {
    if (!valid(m)) return "bad";
    if (ref.current.some((x) => x.id === m.id)) return "dup";
    ref.current = [...ref.current, m];
    setLocal((prev) => { const next = [...prev, m]; saveLocal(next); return next; });
    return "ok";
  };
  const del = (id) => {
    setLocal((prev) => { const next = prev.filter((m) => m.id !== id); saveLocal(next); return next; });
    setRepo((prev) => prev.filter((m) => m.id !== id));
  };
  return { matches, add, del };
}
