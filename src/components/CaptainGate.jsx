import { useState } from "react";

// SHA-256 of the captain password (the password itself is not stored in the code).
// NOTE: this only hides the section. A public website cannot truly protect a password.
const HASH = "7a19ed377df87c3fe90bce639be73342a6e963ff918ea614256961e696402c22";
const KEY = "cat_ok"; // shared by Upload and Planner: unlock once, both open

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// children = (lock) => JSX, rendered only after the captain password was entered
export default function CaptainGate({ title = "Captains only", text = "Enter the captain password to continue.", children }) {
  const [ok, setOk] = useState(() => {
    try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
  });
  const [asking, setAsking] = useState(false);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");

  async function unlock() {
    if ((await sha256(pw)) === HASH) {
      try { sessionStorage.setItem(KEY, "1"); } catch { /* ignore */ }
      setOk(true);
    } else {
      setErr("Wrong password");
      setPw("");
    }
  }

  function lock() {
    try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    setOk(false); setAsking(false); setPw(""); setErr("");
  }

  if (ok) return children(lock);

  return (
    <div className="c lock">
      <div style={{ fontSize: 42 }}>🔒</div>
      <h2 style={{ fontSize: 30, margin: "4px 0" }}>{title}</h2>
      <p style={{ color: "var(--mu)" }}>{text}</p>
      {!asking ? (
        <button className="btn" onClick={() => setAsking(true)}>🔑 Captain access</button>
      ) : (
        <>
          <input
            type="password" placeholder="Password" value={pw} autoFocus
            onChange={(e) => setPw(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && unlock()}
          />
          <div className="err">{err}</div>
          <button className="btn" onClick={unlock}>Unlock</button>
        </>
      )}
    </div>
  );
}
