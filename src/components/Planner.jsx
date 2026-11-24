import { useMemo, useState } from "react";
import { opponents, planMatch } from "../lib/planner";
import { usePlannerMatches } from "../lib/plannerStore";
import CaptainGate from "./CaptainGate.jsx";
import UploadBox, { downloadJson } from "./UploadBox.jsx";

const num = { width: 64, padding: "8px 10px", borderRadius: 10, border: "1px solid var(--bd)", background: "var(--soft)", color: "var(--tx)", font: "inherit" };

// Captain-only section. It uses its own scoreboards (teamPlanner.json), not the Matches data.
export default function Planner() {
  return (
    <CaptainGate title="Captains only" text="Enter the captain password to open the match planner.">
      {(lock) => <PlannerBody lock={lock} />}
    </CaptainGate>
  );
}

function PlannerBody({ lock }) {
  const { matches, add, del } = usePlannerMatches();
  const opps = useMemo(() => opponents(matches), [matches]);
  const [opp, setOpp] = useState("");
  const [view, setView] = useState("mine"); // "mine" = my playing 15, "opp" = opponent's playing 15
  const [overs, setOvers] = useState(0);    // 0 = take from the last meeting
  const [cap, setCap] = useState(4);
  const [out, setOut] = useState({ mine: [], opp: [] }); // players marked unavailable
  const [showOut, setShowOut] = useState(false);

  const oppName = opps.includes(opp) ? opp : opps[0] || "";
  const exclude = useMemo(() => new Set(out[view]), [out, view]);
  const plan = useMemo(
    () => (oppName ? planMatch(matches, oppName, view, { overs, cap, exclude }) : null),
    [matches, oppName, view, overs, cap, exclude]
  );

  const dataCard = (
    <div className="c" style={{ marginTop: 12 }}>
      <div className="pt">Planner scoreboards<small>Used only by the planner · separate from the Matches data</small></div>
      <UploadBox onAdd={add} />
      {matches.map((m) => (
        <div className="mr" key={m.id}>
          <span>{m.title}<br /><small style={{ color: "var(--mu)" }}>{m.date || ""} · {m.result || ""}</small></span>
          <button className="btn o" style={{ padding: "6px 14px", fontSize: 15 }} onClick={() => window.confirm("Delete this scoreboard?") && del(m.id)}>Delete</button>
        </div>
      ))}
      <p style={{ marginTop: 14 }}>
        <button className="btn o" onClick={() => downloadJson(matches, "teamPlanner.json")}>⬇ Download teamPlanner.json</button>{" "}
        <button className="btn o" onClick={lock}>Lock again</button>
      </p>
      <small style={{ color: "var(--mu)" }}>To share with everyone, replace public/teamPlanner.json in your repo with the downloaded file and commit.</small>
    </div>
  );

  if (!plan)
    return (
      <>
        <div className="c lock">
          <div style={{ fontSize: 42 }}>🧠</div>
          <h2 style={{ fontSize: 30, margin: "4px 0" }}>No opponent yet</h2>
          <p style={{ color: "var(--mu)" }}>Upload up to 5 past scoreboards against the team you are about to play, below.</p>
        </div>
        {dataCard}
      </>
    );

  const toggle = (n) =>
    setOut((o) => ({ ...o, [view]: o[view].includes(n) ? o[view].filter((x) => x !== n) : [...o[view], n] }));
  const seg = (k, label) => (
    <button className={"btn" + (view === k ? "" : " o")} style={{ padding: "6px 16px", fontSize: 16 }} onClick={() => setView(k)}>{label}</button>
  );

  return (
    <>
      <div className="c" style={{ marginBottom: 12 }}>
        <div className="ch">
          <div className="ic">🧠</div>
          <div>
            <h3>Match planner</h3>
            <small>Best playing 15 from the last 5 meetings + current form + overall record</small>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ fontSize: 13, color: "var(--mu)" }}>Opponent{" "}
            <select value={oppName} onChange={(e) => { setOpp(e.target.value); }} style={{ ...num, width: "auto" }}>
              {opps.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          {seg("mine", "My team")}
          {seg("opp", oppName)}
          <label style={{ fontSize: 13, color: "var(--mu)" }}>Overs{" "}
            <input type="number" min="1" max="20" style={num} value={overs || plan.overs} onChange={(e) => setOvers(Number(e.target.value) || 0)} />
          </label>
          <label style={{ fontSize: 13, color: "var(--mu)" }}>Max per bowler{" "}
            <input type="number" min="1" max="10" style={num} value={cap} onChange={(e) => setCap(Number(e.target.value) || 4)} />
          </label>
        </div>
      </div>

      <div className="c" style={{ marginBottom: 12 }}>
        <div className="pt">Last meetings with {oppName}
          <small>{plan.record.n} used (max 5) · {plan.record.w} won · {plan.record.l} lost</small>
        </div>
        {plan.meetings.map((m) => (
          <div className="chip" key={m.id}>
            <span>{m.date} · {m.title}</span>
            <b style={{ color: m.won ? "#14a86b" : "#e5484d" }}>{m.won ? "Won" : "Lost"} · {m.result}</b>
          </div>
        ))}
        {plan.record.n < 5 && (
          <small style={{ color: "var(--mu)" }}>Upload more past scoreboards against {oppName} (up to 5) for a sharper plan.</small>
        )}
      </div>

      <div className="c" style={{ marginBottom: 12 }}>
        <div className="pt">{plan.teamLabel} · playing 15 (batting order)
          <small>XI in batting order + 4 reserves</small>
        </div>
        {plan.xi.map((r, i) => (
          <div className="sq in" key={r.name} style={{ cursor: "default" }}>
            <div>
              <b>No. {i + 1} · {r.name}</b> <span className="tag">{r.kind}</span><br />
              <small>{r.why}</small>
            </div>
            <span className="pill">XI</span>
          </div>
        ))}
        {plan.reserves.map((r) => (
          <div className="sq" key={r.name} style={{ cursor: "default" }}>
            <div>
              <b>{r.name}</b> <span className="tag">{r.kind}</span><br />
              <small>{r.why}</small>
            </div>
            <span className="pill">RESERVE</span>
          </div>
        ))}
        <p style={{ margin: "10px 0 6px" }}>
          <button className="btn o" style={{ padding: "6px 16px", fontSize: 15 }} onClick={() => setShowOut(!showOut)}>
            {showOut ? "Hide" : "Mark unavailable players"}{out[view].length ? ` (${out[view].length})` : ""}
          </button>
        </p>
        {showOut && (
          <div>
            <small style={{ color: "var(--mu)", display: "block", marginBottom: 6 }}>Tap a name to leave that player out of the plan.</small>
            {plan.pool.concat(out[view].filter((n) => !plan.pool.includes(n))).map((n) => (
              <span key={n} className={"tag" + (exclude.has(n) ? " b" : "")} style={{ cursor: "pointer", textDecoration: exclude.has(n) ? "line-through" : "none" }} onClick={() => toggle(n)}>{n}</span>
            ))}
          </div>
        )}
      </div>

      <div className="g">
        <div className="c">
          <div className="pt">Bowling plan<small>{plan.overs} overs · max {plan.cap} each</small></div>
          {plan.plan.map((x) => (
            <div className="sq" key={x.row.name} style={{ cursor: "default" }}>
              <div><b>{x.row.name}</b><br /><small>{x.row.why}</small></div>
              <span className="pill">{x.overs} ov</span>
            </div>
          ))}
          {plan.left > 0 && <small style={{ color: "#e5484d" }}>Only {plan.overs - plan.left} overs covered. Add more bowlers or raise the limit.</small>}
          {plan.backups.length > 0 && <small style={{ color: "var(--mu)", display: "block", marginTop: 6 }}>Backup bowlers: {plan.backups.map((b) => b.name).join(", ")}</small>}
        </div>

        <div className="c">
          <div className="pt">Threats from {plan.otherLabel}<small>Top run scorers in the meetings</small></div>
          {plan.threats.map((t) => (
            <div className="sq" key={t.name} style={{ cursor: "default" }}>
              <div>
                <b>{t.name}</b><br />
                <small>{t.out} dismissals{t.by.length ? " · got out by: " + t.by.join(", ") : ""}</small>
              </div>
              <span className="pill">{t.r} ({t.b}) · SR {t.sr.toFixed(0)}</span>
            </div>
          ))}
          {!plan.threats.length && <small style={{ color: "var(--mu)" }}>No data yet</small>}
        </div>
      </div>
      {dataCard}
    </>
  );
}
