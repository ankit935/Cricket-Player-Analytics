import CaptainGate from "./CaptainGate.jsx";
import UploadBox, { downloadJson } from "./UploadBox.jsx";

export default function Upload({ matches, onAdd, onDelete }) {
  return (
    <CaptainGate title="Captains only" text="Enter the password to upload match scorecards.">
      {(lock) => (
        <div className="c">
          <div className="ch">
            <div className="ic">⬆️</div>
            <div>
              <h3>Upload matches</h3>
              <small>Select one or many CricHeroes scorecard PDFs at once</small>
            </div>
          </div>
          <UploadBox onAdd={onAdd} />
          <h3 style={{ margin: "16px 0 4px", fontSize: 20 }}>Matches in the tracker</h3>
          {matches.map((m) => (
            <div className="mr" key={m.id}>
              <span>{m.title}<br /><small style={{ color: "var(--mu)" }}>{m.date || ""}</small></span>
              <button className="btn o" style={{ padding: "6px 14px", fontSize: 15 }}
                onClick={() => window.confirm("Delete this match?") && onDelete(m.id)}>Delete</button>
            </div>
          ))}
          <p style={{ marginTop: 14 }}>
            <button className="btn o" onClick={() => downloadJson(matches, "matches.json")}>⬇ Download matches.json</button>{" "}
            <button className="btn o" onClick={lock}>Lock again</button>
          </p>
        </div>
      )}
    </CaptainGate>
  );
}
