// ---------- Team filter ----------
// "My team" = Titans A, Titans B, Tatva Titans (and spelling variants).
export const MY_TEAM_LABEL = "My team (Titans A, B & Tatva Titans)";
export const MY_RE = /^(tatva\s+)?titans(\s*[-–]?\s*[ab])?$/i;

// sel: "" = my team, "*" = everyone, otherwise an exact team name
export const makeInc = (sel) => (t) =>
  sel === "*" || (sel === "" ? MY_RE.test(String(t).trim()) : t === sel);

export const balls = (o) => {
  const [a, b = "0"] = String(o).split(".");
  return +a * 6 + +b;
};

// Same player written differently ("MER GOPAL NITINBHAI" / "Mer Gopal Nitinbhai") = one key
export const nameKey = (n) => String(n || "").replace(/\s+/g, " ").trim().toLowerCase();

// Did this team win the match? Works with clean and with older, messy result text.
export function teamWon(m, team) {
  let r = String(m.result || "");
  const i = r.lastIndexOf("Result ");
  if (i >= 0) r = r.slice(i + 7);
  r = r.replace(/^Tatva\s+/i, "").trim();
  return r.startsWith(team + " won");
}

// Rows for one match, filtered to my team.
// bat   = batting rows of my team's innings
// bowl  = bowling rows when my team was fielding
// field = "how out" text of opposition batters (to credit my fielders)
export function sides(m, inc) {
  const teams = [...new Set(m.innings.map((i) => i.team))];
  const bat = [], bowl = [], field = [];
  m.innings.forEach((i) => {
    const fieldingTeam = teams.find((t) => t !== i.team) || "";
    if (inc(i.team)) bat.push(...i.bat);
    if (inc(fieldingTeam)) {
      bowl.push(...i.bowl);
      i.bat.forEach((x) => field.push(x[6] || ""));
    }
  });
  return { bat, bowl, field };
}

// "c Name b Bowler" -> catch, "st Name b Bowler" -> stumping, "run out A / B" -> run-out
export function fld(st) {
  st = String(st || "").trim();
  let m;
  if ((m = st.match(/^c\s*&\s*b\s+(.+)$/))) return [{ n: m[1].trim(), k: "ct" }];
  if ((m = st.match(/^c\s+(.+?)\s+b\s+.+$/))) return [{ n: m[1].trim(), k: "ct" }];
  if ((m = st.match(/^st\s+(.+?)\s+b\s+.+$/))) return [{ n: m[1].trim(), k: "stp" }];
  if ((m = st.match(/^run out\s*\(?(.+?)\)?$/)))
    return m[1].split("/").map((n) => ({ n: n.replace(/†/g, "").trim(), k: "ro" })).filter((q) => q.n);
  return [];
}

const IMPACT = (p) => p.r + 25 * p.w + 0.3 * p.dots - 0.5 * p.ex + 10 * p.fd;

// Impact of every player in a single match, keyed by nameKey()
export function matchImpact(m, inc) {
  const o = {};
  const z = (name) => ({ name, r: 0, b: 0, w: 0, rc: 0, bl: 0, dots: 0, ex: 0, bat: 0, bow: 0, fd: 0 });
  const g = (n) => o[nameKey(n)] || (o[nameKey(n)] = z(n));
  const sd = sides(m, inc);
  sd.bat.forEach((x) => { const p = g(x[0]); p.r += x[1]; p.b += x[2]; p.bat = 1; });
  sd.bowl.forEach((x) => {
    const p = g(x[0]);
    p.w += x[3]; p.rc += x[2]; p.bl += balls(x[1]); p.dots += x[4]; p.ex += x[5] + x[6]; p.bow = 1;
  });
  sd.field.forEach((st) => fld(st).forEach((q) => { g(q.n).fd++; }));
  Object.values(o).forEach((p) => (p.imp = IMPACT(p)));
  return o;
}

// ---------- Leaderboard categories ----------
// ctx.minM = minimum matches for the consistency table (2 with little data, 3 once 4+ matches exist)
const CATEGORIES = [
  { k: "Highest Run Scorer", i: "🔥", d: "Most total runs · ties: higher strike rate", f: (p) => p.b > 0, s: (a, b) => b.r - a.r || b.sr - a.sr, v: (p) => p.r + " runs" + (p.bavg === null ? "" : " · avg " + p.bavg.toFixed(1)) },
  { k: "Top Wicket Taker", i: "🎯", d: "Most wickets · ties: better economy", f: (p) => p.w > 0, s: (a, b) => b.w - a.w || a.eco - b.eco, v: (p) => p.w + (p.w === 1 ? " wkt" : " wkts") + " · eco " + p.eco.toFixed(1) },
  { k: "Defensive Batsman", i: "🛡️", d: "Lowest strike rate · min 20 balls faced", f: (p) => p.b >= 20, s: (a, b) => a.sr - b.sr, v: (p) => p.sr.toFixed(1) + " SR · " + p.b + " balls" },
  { k: "Hard Hitter", i: "💥", d: "Most runs from 4s and 6s · min 10 balls", f: (p) => p.bnd > 0 && p.b >= 10, s: (a, b) => b.bnd - a.bnd, v: (p) => p.bnd + " runs · " + p.f + "×4 " + p.s + "×6" },
  { k: "All-round Performer", i: "⭐", d: "Bat + bowl · runs + 20 × wickets · min 10 balls and 2 overs", f: (p) => p.b >= 10 && p.bl >= 12, s: (a, b) => b.r + 20 * b.w - (a.r + 20 * a.w), v: (p) => p.r + "r " + p.w + "w · " + (p.r + 20 * p.w) + " pts" },
  { k: "Strike Rotator", i: "🔄", d: "Runs per non-boundary ball · min 15 balls faced", f: (p) => p.b >= 15, s: (a, b) => b.rot - a.rot, v: (p) => p.rot.toFixed(2) + " /ball" },
  { k: "Most Economical Bowler", i: "💎", d: "Lowest economy · min 4 overs", f: (p) => p.bl >= 24, s: (a, b) => a.eco - b.eco, v: (p) => p.eco.toFixed(2) + " eco · " + p.ov + " ov" },
  {
    k: "Best Fielder", i: "🧤", d: "Catches + stumpings + run-outs",
    f: (p) => p.fd > 0, s: (a, b) => b.fd - a.fd || b.ct - a.ct,
    v: (p) => p.fd + " (" + p.ct + "c" + (p.stp ? " " + p.stp + "st" : "") + (p.ro ? " " + p.ro + "ro" : "") + ")",
  },
  {
    k: "Most Consistent Player", i: "📈", d: "High average impact with small match-to-match swings · min 2–3 matches",
    f: (p, c) => p.ms.length >= c.minM && p.ma > 0, s: (a, b) => b.cons - a.cons,
    v: (p) => p.ma.toFixed(0) + " avg ±" + p.sd.toFixed(0) + " · " + p.ms.length + " m",
  },
  {
    k: "Match Finisher", i: "🏁", d: "Fast, high-impact batting and not-out finishes · any batting position · min 15 balls",
    f: (p) => p.finB >= 15, s: (a, b) => b.fa - a.fa,
    v: (p) => p.fa.toFixed(0) + " pts/inn · SR " + p.sr.toFixed(0) + (p.finN ? " · " + p.finN + " chase finish" : ""),
  },
];

// ---------- Main calculation ----------
export function computeStats(matches, sel) {
  const inc = makeInc(sel);
  const P = {}; // keyed by nameKey()
  const G = (n) => {
    const k = nameKey(n);
    const p = P[k] || (P[k] = {
      name: n, key: k, r: 0, b: 0, f: 0, s: 0, out: 0, bl: 0, rc: 0, w: 0, dots: 0, ex: 0, hs: 0, m: 0,
      bat: 0, bow: 0, ct: 0, stp: 0, ro: 0, fin: 0, finN: 0, finR: 0, finI: 0, finB: 0, top: 0, mid: 0, low: 0, ms: [],
    });
    // prefer a nicely written name over ALL CAPS / all lower case
    const messy = (x) => x === x.toUpperCase() || x === x.toLowerCase();
    if (messy(p.name) && !messy(n)) p.name = n;
    return p;
  };

  matches.forEach((m) => {
    const seen = new Set();
    const sd = sides(m, inc);
    sd.bat.forEach((x) => {
      const p = G(x[0]);
      p.r += x[1]; p.b += x[2]; p.f += x[3]; p.s += x[4]; p.out += x[5];
      p.hs = Math.max(p.hs, x[1]); p.bat = 1; seen.add(nameKey(x[0]));
    });
    sd.bowl.forEach((x) => {
      const p = G(x[0]);
      p.bl += balls(x[1]); p.rc += x[2]; p.w += x[3]; p.dots += x[4]; p.ex += x[5] + x[6];
      p.bow = 1; seen.add(nameKey(x[0]));
    });
    sd.field.forEach((st) => fld(st).forEach((q) => { G(q.n)[q.k]++; seen.add(nameKey(q.n)); }));
    seen.forEach((k) => P[k].m++);
  });

  // impact of each match (for consistency + chart)
  matches.forEach((m) => {
    const o = matchImpact(m, inc);
    Object.keys(o).forEach((k) => { if (P[k]) P[k].ms.push(o[k].imp); });
  });

  // finisher + batting-order slots: every innings counts, whatever the batting position
  matches.forEach((m) =>
    m.innings.forEach((i, k) => {
      if (!inc(i.team)) return;
      const won = teamWon(m, i.team);
      i.bat.forEach((x, ix) => {
        const p = G(x[0]);
        if (ix < 4) p.top++; else if (ix < 7) p.mid++; else p.low++; // top order = 1-4, middle = 5-7, lower = 8+
        if (x[2] < 1) return;
        const notOut = !x[5] && !/retired/i.test(x[6] || "");
        const chaseWin = notOut && k === 1 && won; // 2nd innings, not out, team won
        p.finI++; p.finR += x[1]; p.finB += x[2];
        p.fin += x[1] * (x[1] / x[2]) + (chaseWin ? 15 : notOut ? 5 : 0);
        if (chaseWin) p.finN++;
      });
    })
  );

  const players = Object.values(P);
  players.forEach((p) => {
    p.sr = p.b ? (p.r / p.b) * 100 : 0;                         // runs per 100 balls (total runs / total balls)
    p.bnd = p.f * 4 + p.s * 6;                                    // runs from boundaries
    p.rot = p.b - p.f - p.s > 0 ? (p.r - p.bnd) / (p.b - p.f - p.s) : 0; // running runs per non-boundary ball
    p.eco = p.bl ? p.rc / (p.bl / 6) : 0;                         // runs per over (total runs / total overs)
    p.ov = Math.floor(p.bl / 6) + (p.bl % 6 ? "." + (p.bl % 6) : "");
    p.bavg = p.out > 0 ? p.r / p.out : null;                      // batting average = runs / dismissals
    p.wavg = p.w > 0 ? p.rc / p.w : null;                         // bowling average = runs conceded / wickets
    p.fd = p.ct + p.stp + p.ro;
    p.fa = p.finI ? p.fin / p.finI : 0;
    p.ma = p.ms.length ? p.ms.reduce((a, b) => a + b, 0) / p.ms.length : 0;               // average impact per match
    p.sd = Math.sqrt(p.ms.reduce((a, b) => a + (b - p.ma) ** 2, 0) / (p.ms.length || 1)); // swing between matches
    p.cons = p.ma > 0 ? p.ma * (1 - Math.min(1, p.sd / p.ma)) : 0;
    p.imp = IMPACT(p);                                             // total impact (all matches)
    p.rate = p.ma * (p.m / (p.m + 1));                             // rating = avg impact, trusted less with few matches
    p.role = p.bat && p.bow ? "All-rounder" : p.bow ? "Bowler" : p.bat ? "Batter" : p.fd ? "Fielder" : "No data yet";
  });

  const teamMatches = matches.filter((m) => m.innings.some((i) => inc(i.team))).length;
  const ctx = { minM: teamMatches >= 4 ? 3 : 2 };
  const cats = CATEGORIES.map((c) => ({ ...c, top: players.filter((p) => c.f(p, ctx)).sort(c.s) }));
  players.forEach((p) => {
    p.badges = cats.filter((c) => c.top[0] && c.top[0].key === p.key).map((c) => c.i + " " + c.k);
  });
  const byName = {};
  players.forEach((p) => { byName[p.name] = p; });
  return { players, byName, cats };
}

// ---------- Batting-order planner ----------
// Suggests the next top 4 so every player gets a turn in the top order.
//  fair = fewest top-4 innings first (pending players go first)
//  form = best batting form only
//  mix  = 2 best-form batters + 2 players still waiting for a top-order chance
export function suggestTop4(pool, mode) {
  const byForm = [...pool].sort((a, b) => b.fa - a.fa || b.imp - a.imp);
  const byFair = [...pool].sort((a, b) => a.top - b.top || b.fa - a.fa || b.imp - a.imp);
  let pick;
  if (mode === "form") pick = byForm.filter((p) => p.finI > 0).slice(0, 4);
  else if (mode === "fair") pick = byFair.slice(0, 4);
  else {
    const best = byForm.filter((p) => p.finI > 0).slice(0, 2);
    pick = [...best, ...byFair.filter((p) => !best.includes(p)).slice(0, 4 - best.length)];
  }
  for (const p of byForm) {
    if (pick.length >= 4) break;
    if (!pick.includes(p)) pick.push(p);
  }
  return pick.sort((a, b) => b.fa - a.fa);
}
