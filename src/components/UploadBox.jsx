import { useState } from "react";
import { parseFile } from "../lib/parser";

export function downloadJson(data, name) {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// File chooser for scorecard PDFs / JSON. onAdd(match) must return "ok" | "dup" | "bad".
export default function UploadBox({ onAdd }) {
  const [log, setLog] = useState([]);

  async function upload(files) {
    const rows = [];
    for (const f of files) {
      const row = { t: "⏳ " + f.name };
      rows.push(row);
      setLog([...rows]);
      try {
        for (const m of await parseFile(f)) {
          const s = onAdd(m);
          row.t = s === "dup" ? `↩︎ ${f.name}: already added` : s === "bad" ? `❌ ${f.name}: unreadable match` : `✅ ${f.name}: ${m.title}`;
        }
      } catch (e) {
        row.t = `❌ ${f.name}: couldn’t read this file (${e.message})`;
      }
      setLog([...rows]);
    }
  }

  return (
    <>
      <label className="drop">
        <b>Tap to choose files</b>PDF scorecards (or JSON)
        <input type="file" accept=".pdf,.json" multiple hidden onChange={(e) => { upload([...e.target.files]); e.target.value = ""; }} />
      </label>
      <div style={{ fontSize: 13 }}>{log.map((r, i) => <div key={i}>{r.t}</div>)}</div>
    </>
  );
}
