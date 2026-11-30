// Match planner: picks the best playing 15 for a team against a chosen opponent
// using (1) the last 5 meetings with that opponent, (2) current form and (3) overall record.
import { computeStats, makeInc, MY_RE, nameKey, teamWon } from "./stats.js";

const FORM_N = 3;               // "current form" = last 3 matches a player appeared in
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const norm = nameKey;

export const isMine = (t) => MY_RE.test(String(t).trim());

// Teams (other than mine) that have played against my team
export function opponents(matches) {
  const set = new Set();
  matches.forEach((m) => {
    const ts = [...new Set(m.innings.map((i) => i.team))];
    if (ts.some(isMine)) ts.filter((t) => !isMine(t)).forEach((t) => set.add(t));
  });
  return [...set];
}

// Latest 5 meetings between my team and the opponent
export function headToHead(matches, opp) {
  return matches
    .filter((m) => m.innings.some((i) => i.team === opp) && m.innings.some((i) => isMine(i.team)))
    .slice(-5);
}

// who got whom out: map[bowlerKey] = { name, b: { batter: count } }  (batters of battingSel's team)
function dismissals(h2h, battingSel) {
  const inc = makeInc(battingSel);
  const map = {};
  h2h.forEach((m) =>
    m.innings.forEach((i) => {
      if (!inc(i.team)) return;
      i.bat.forEach((x) => {
        if (!x[5]) return;
        const mm = (x[6] || "").match(/(?:^|\s)b\s+(.+)$/);
        if (!mm) return;
        const k = norm(mm[1]);
        const o = map[k] || (map[k] = { name: mm[1].trim(), b: {} });
        const bk = nameKey(x[0]);
        o.b[bk] = o.b[bk] || { name: x[0], c: 0 };
        o.b[bk].c++;
      });
    })
  );
  return map;
}

// Batting value and bowling value of every player in one set of matches
function metrics(players) {
  const m = {};
  players.forEach((p) => {
    const saved = 8 * (p.bl / 6) - p.rc; // runs saved against 8 an over
    m[p.name] = {
      bat: p.finI > 0 ? p.fa : null, // avg of runs × strike rate ÷ 100 (+ not-out bonus) per innings
      bowl: p.bl >= 6 ? (25 * p.w + 0.5 * saved + 0.3 * p.dots - 0.5 * p.ex) / p.m : null,
    };
  });
  return m;
}
// weighted average that ignores missing values
const blend = (parts) => {
  let s = 0, w = 0;
  parts.forEach(([v, wt]) => { if (v !== null && v !== undefined) { s += v * wt; w += wt; } });
  return w ? s / w : null;
};

function rateTeam(matches, h2h, sel, exclude) {
  const inc = makeInc(sel);
  const recent = matches.filter((m) => m.innings.some((i) => inc(i.team))).slice(-FORM_N);
  const A = computeStats(matches, sel); // overall
  const R = computeStats(recent, sel); // current form (last 3 matches)
  const H = computeStats(h2h, sel);    // meetings with the opponent
  const mA = metrics(A.players), mR = metrics(R.players), mH = metrics(H.players);

  const rows = A.players.filter((p) => !exclude.has(p.name)).map((p) => {
    const conf = p.m / (p.m + 1); // fewer matches = less trust
    const h = H.byName[p.name];
    const w = h && h.m > 0 ? [0.45, 0.35, 0.2] : [0.6, 0, 0.4]; // form, head-to-head, overall
    const get = (k) => blend([[mR[p.name] && mR[p.name][k], w[0]], [mH[p.name] && mH[p.name][k], w[1]], [mA[p.name] && mA[p.name][k], w[2]]]);
    const bat = get("bat"), bowl = get("bowl");
    return {
      p, name: p.name, h, conf,
      bat: bat === null ? 0 : Math.max(0, bat) * conf,
      bowl: bowl === null || p.bl < 12 ? 0 : Math.max(0, bowl) * conf,
      canBowl: p.bl >= 12,
      form: avg(p.ms.slice(-FORM_N)), nForm: Math.min(p.ms.length, FORM_N),
    };
  });
  const maxBat = Math.max(1, ...rows.map((r) => r.bat)), maxBowl = Math.max(1, ...rows.map((r) => r.bowl));
  rows.forEach((r) => {
    r.bn = (r.bat / maxBat) * 100;
    r.wn = (r.bowl / maxBowl) * 100;
    r.val = Math.max(r.bn, r.wn) + 0.25 * Math.min(r.bn, r.wn); // all-rounders get a bonus
    r.kind = r.bn >= 40 && r.wn >= 40 ? "All-rounder" : r.wn > r.bn ? "Bowler" : "Batter";
  });

  // XI: best 6 batters, then bowlers until at least 5 can bowl, then best remaining
  const xi = [];
  const add = (r) => { if (r && !xi.includes(r) && xi.length < 11) xi.push(r); };
  [...rows].filter((r) => r.bn > 0).sort((a, b) => b.bn - a.bn).slice(0, 6).forEach(add);
  for (const r of [...rows].filter((r) => r.canBowl).sort((a, b) => b.wn - a.wn)) {
    if (xi.filter((x) => x.canBowl).length >= 5 || xi.length >= 11) break;
    add(r);
  }
  [...rows].sort((a, b) => b.val - a.val).forEach(add);

  // 4 reserves: 2 best batters + 2 best bowlers left over
  const rest = rows.filter((r) => !xi.includes(r));
  const reserves = [];
  const addR = (r) => { if (r && !reserves.includes(r) && reserves.length < 4) reserves.push(r); };
  [...rest].sort((a, b) => b.bn - a.bn).slice(0, 2).forEach(addR);
  [...rest].filter((r) => r.canBowl).sort((a, b) => b.wn - a.wn).slice(0, 2).forEach(addR);
  [...rest].sort((a, b) => b.val - a.val).forEach(addR);

  const order = [...xi].sort((a, b) => b.bn - a.bn || b.wn - a.wn); // batting order
  return { order, reserves, pool: A.players.map((p) => p.name).sort() };
}

function explain(row, oppLabel, dm) {
  const { p, h } = row;
  const parts = [];
  if (p.b > 0) parts.push(`Bat ${p.r} (${p.b}) SR ${p.sr.toFixed(0)}`);
  if (p.bl > 0) parts.push(`Bowl ${p.w}/${p.rc} in ${p.ov} ov, eco ${p.eco.toFixed(1)}`);
  if (p.fd > 0) parts.push(`${p.fd} fielding dismissal${p.fd > 1 ? "s" : ""}`);
  if (row.nForm > 0) parts.push(`recent form ${row.form.toFixed(0)} impact`);
  if (h && (h.b > 0 || h.bl > 0)) {
    const t = [h.b > 0 ? `${h.r} (${h.b})` : "", h.bl > 0 ? `${h.w}/${h.rc}` : ""].filter(Boolean).join(" & ");
    parts.push(`vs ${oppLabel}: ${t}`);
  }
  const d = dm[norm(p.name)];
  if (d) parts.push("has dismissed " + Object.values(d.b).map((e) => e.name + (e.c > 1 ? " ×" + e.c : "")).join(", "));
  if (p.m < 2) parts.push(`⚠ only ${p.m} match`);
  return parts.join(" · ");
}

// view: "mine" = my playing 15, "opp" = opponent's likely playing 15
export function planMatch(matches, opp, view, opts = {}) {
  const h2h = headToHead(matches, opp);
  const mineSel = "", oppSel = opp;
  const sel = view === "mine" ? mineSel : oppSel;
  const otherSel = view === "mine" ? oppSel : mineSel;
  const myName = (() => {
    for (const m of h2h) for (const i of m.innings) if (isMine(i.team)) return i.team;
    return "Your team";
  })();
  const teamLabel = view === "mine" ? myName : opp;
  const otherLabel = view === "mine" ? opp : myName;

  // overs per innings: from the latest meeting unless the user changed it
  const lastOvers = (() => {
    const last = h2h[h2h.length - 1];
    const m = last && last.innings[0] && /\(([\d.]+)\)/.exec(last.innings[0].score || "");
    return m ? Math.round(parseFloat(m[1])) : 14;
  })();
  const overs = opts.overs || lastOvers;
  const cap = opts.cap || 4;

  const exclude = opts.exclude || new Set();
  const { order, reserves, pool } = rateTeam(matches, h2h, sel, exclude);
  const dm = dismissals(h2h, otherSel); // bowlers of the viewed team vs batters of the other team
  const decorate = (r) => ({ ...r, why: explain(r, otherLabel, dm) });
  const xi = order.map(decorate);
  const res = reserves.map(decorate);

  // bowling plan: 5 bowlers when possible, best bowlers get the most overs (up to the cap)
  const bowlers = xi.filter((r) => r.canBowl).sort((a, b) => b.wn - a.wn);
  const used = bowlers.slice(0, Math.min(bowlers.length, Math.max(5, Math.ceil(overs / cap))));
  const alloc = used.map((r) => ({ row: r, overs: Math.min(2, cap) }));
  let left = overs - alloc.reduce((a, x) => a + x.overs, 0);
  for (const x of alloc) {
    const add = Math.min(cap - x.overs, Math.max(0, left));
    x.overs += add;
    left -= add;
  }
  if (left < 0) { for (let i = alloc.length - 1; i >= 0 && left < 0; i--) { const cut = Math.min(alloc[i].overs, -left); alloc[i].overs -= cut; left += cut; } }
  const plan = alloc.filter((x) => x.overs > 0);
  const backups = bowlers.filter((b) => !plan.some((x) => x.row === b));
  const pending = Math.max(0, left);

  // threats = the other team's top 3 run scorers in the meetings
  const other = computeStats(h2h, otherSel);
  const threats = [...other.players].filter((p) => p.b > 0).sort((a, b) => b.r - a.r).slice(0, 3).map((p) => ({
    name: p.name, r: p.r, b: p.b, sr: p.sr, out: p.out,
    by: Object.values(dm).filter((d) => d.b[nameKey(p.name)]).map((d) => `${d.name}${d.b[nameKey(p.name)].c > 1 ? " ×" + d.b[nameKey(p.name)].c : ""}`),
  }));

  const meetings = h2h.map((m) => {
    const mine = m.innings.find((i) => isMine(i.team));
    return { id: m.id, date: m.date, title: m.title, result: m.result, won: !!(mine && teamWon(m, mine.team)) };
  });
  const wins = meetings.filter((x) => x.won).length;

  return {
    teamLabel, otherLabel, overs, cap, xi, reserves: res, plan, backups, left: pending, pool, threats, meetings,
    record: { w: wins, l: meetings.length - wins, n: meetings.length },
  };
}
