import { useState, useEffect } from "react";
import * as XLSX from "xlsx";

const API = import.meta.env.VITE_API_URL || "";
const MAX = 100;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIND_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const parse = (t) => [...new Set(t.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];

async function api(path, token, opts = {}) {
  const res = await fetch(`${API}/api${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong."), { status: res.status, data });
  return data;
}

// Scan every cell of every sheet and pull out anything that looks like an email
async function extractEmails(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const found = [];
  wb.SheetNames.forEach((name) => {
    XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" }).forEach((row) =>
      row.forEach((cell) => {
        const m = String(cell).match(FIND_RE);
        if (m) found.push(...m);
      })
    );
  });
  return found.map((e) => e.toLowerCase());
}

function Backdrop() {
  useEffect(() => {
    const move = (e) => {
      const s = document.documentElement.style;
      s.setProperty("--mx", e.clientX + "px");
      s.setProperty("--my", e.clientY + "px");
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return <div className="bg" aria-hidden="true"><i /><i /><i /><b /></div>;
}

function Login({ onLogin }) {
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { onLogin((await api("/login", null, { method: "POST", body: JSON.stringify(f) })).token); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <main className="narrow">
      <form className="panel rise" onSubmit={submit}>
        <p className="eyebrow">Welcome back</p>
        <h1>Admin login</h1>
        <label>Email<input type="email" required autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label>Password<input type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        {err && <p className="msg err" role="alert">{err}</p>}
        <button disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      </form>
    </main>
  );
}

function Drop({ onEmails }) {
  const [drag, setDrag] = useState(false);
  const [note, setNote] = useState(null);
  const handle = async (file) => {
    if (!file) return;
    setNote({ t: "info", m: "Reading file…" });
    try {
      const found = await extractEmails(file);
      if (!found.length) return setNote({ t: "warn", m: `No email addresses found in ${file.name}.` });
      const { added } = onEmails(found);
      const skipped = found.length - added;
      setNote({ t: "ok", m: `${added} new address${added !== 1 ? "es" : ""} added from ${file.name}${skipped ? ` · ${skipped} duplicate${skipped !== 1 ? "s" : ""} skipped` : ""}.` });
    } catch {
      setNote({ t: "err", m: "Could not read that file. Use .xlsx, .xls or .csv." });
    }
  };
  return (
    <>
      <label
        className={`drop${drag ? " drag" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
      >
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => { handle(e.target.files[0]); e.target.value = ""; }} />
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
        <strong>Upload Excel or CSV</strong>
        <span>Drop a file or click to browse. Emails are detected automatically from any column.</span>
      </label>
      {note && <p className={`msg ${note.t}`} role="status">{note.m}</p>}
    </>
  );
}

function Compose({ token, onExpired }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [raw, setRaw] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = parse(raw);
  const invalid = list.filter((e) => !EMAIL_RE.test(e));

  const importEmails = (found) => {
    const have = new Set(list);
    const fresh = [...new Set(found)].filter((e) => !have.has(e));
    setRaw([...list, ...fresh].join("\n"));
    return { added: fresh.length };
  };

  const send = async (e) => {
    e.preventDefault(); setMsg(null);
    if (!subject.trim() || !body.trim()) return setMsg({ t: "err", m: "Add a subject and a message." });
    if (!list.length) return setMsg({ t: "err", m: "Add at least one recipient." });
    if (list.length > MAX) return setMsg({ t: "err", m: `Maximum ${MAX} recipients per send. Remove ${list.length - MAX}.` });
    if (invalid.length) return setMsg({ t: "err", m: `Fix these addresses: ${invalid.join(", ")}` });
    setBusy(true);
    try {
      const r = await api("/mail/send", token, { method: "POST", body: JSON.stringify({ subject, body, recipients: list }) });
      setMsg({ t: r.status === "sent" ? "ok" : "warn", m: `Sent to ${r.sent} of ${r.total} recipients.` });
      if (r.status === "sent") { setSubject(""); setBody(""); setRaw(""); }
    } catch (x) {
      if (x.status === 401) return onExpired();
      setMsg({ t: "err", m: x.message });
    } finally { setBusy(false); }
  };

  return (
    <main className="narrow">
      <form className="panel rise" onSubmit={send} noValidate>
        <p className="eyebrow">Campaign</p>
        <h1>New message</h1>
        <label>Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Monthly update" /></label>
        <label>Message<textarea rows={7} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your email here" /></label>
        <div className="field">
          <span className="lbl">Recipients</span>
          <Drop onEmails={importEmails} />
          <textarea aria-label="Recipients" rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Or type addresses separated by commas, spaces or new lines" />
          <div className="meta">
            <p className="hint">
              {list.length} recipient{list.length !== 1 && "s"}
              {invalid.length > 0 && <span className="bad"> · {invalid.length} invalid</span>}
              {list.length > MAX && <span className="bad"> · over the {MAX} limit</span>}
            </p>
            {list.length > 0 && <button type="button" className="mini" onClick={() => setRaw("")}>Clear all</button>}
          </div>
        </div>
        {msg && <p className={`msg ${msg.t}`} role="status">{msg.m}</p>}
        <button disabled={busy}>{busy ? "Sending…" : `Send to ${list.length || ""} ${list.length === 1 ? "recipient" : "recipients"}`}</button>
      </form>
    </main>
  );
}

function History({ token, onExpired }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api("/mail/history", token).then(setItems).catch((x) => (x.status === 401 ? onExpired() : setErr(x.message)));
  }, []);
  if (err) return <main><p className="msg err">{err}</p></main>;
  if (!items) return <main><p className="hint">Loading history…</p></main>;
  if (!items.length) return <main><p className="hint">No emails sent yet. Send your first one from the Compose tab.</p></main>;
  return (
    <main>
      <p className="eyebrow">Archive</p>
      <h1 className="pad">Sent emails</h1>
      <div className="grid">
        {items.map((m, i) => (
          <article className="panel card rise" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }} key={m._id}>
            <div className="row"><h2>{m.subject}</h2><span className={`badge ${m.status}`}>{m.status}</span></div>
            <p className="hint">{new Date(m.createdAt).toLocaleString()} · {m.recipients.length} recipient{m.recipients.length !== 1 && "s"}</p>
            <p className="preview">{m.body}</p>
            <details><summary>Recipients</summary>
              <ul>{m.results.map((r) => <li key={r.email} className={r.ok ? "" : "bad"}>{r.email}{!r.ok && ` — ${r.error}`}</li>)}</ul>
            </details>
          </article>
        ))}
      </div>
    </main>
  );
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [tab, setTab] = useState("compose");
  const login = (t) => { localStorage.setItem("token", t); setToken(t); };
  const logout = () => { localStorage.removeItem("token"); setToken(null); };
  return (
    <>
      <Backdrop />
      <header>
        <strong className="logo"><span className="mark">B</span>Bulk Mail</strong>
        {token && (
          <nav>
            <button className={tab === "compose" ? "on" : ""} onClick={() => setTab("compose")}>Compose</button>
            <button className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>History</button>
            <button className="ghost" onClick={logout}>Log out</button>
          </nav>
        )}
      </header>
      {!token ? <Login onLogin={login} /> : tab === "compose" ? <Compose token={token} onExpired={logout} /> : <History token={token} onExpired={logout} />}
    </>
  );
}