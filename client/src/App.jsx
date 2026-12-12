import { useState, useEffect } from "react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const parse = (t) => [...new Set(t.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];

async function api(path, token, opts = {}) {
  const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong."), { status: res.status, data });
  return data;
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
      <form className="panel" onSubmit={submit}>
        <h1>Admin login</h1>
        <label>Email<input type="email" required autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label>Password<input type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        {err && <p className="msg err" role="alert">{err}</p>}
        <button disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      </form>
    </main>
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

  const send = async (e) => {
    e.preventDefault(); setMsg(null);
    if (!subject.trim() || !body.trim()) return setMsg({ t: "err", m: "Add a subject and a message." });
    if (!list.length) return setMsg({ t: "err", m: "Add at least one recipient." });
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
      <form className="panel" onSubmit={send} noValidate>
        <h1>New message</h1>
        <label>Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Monthly update" /></label>
        <label>Message<textarea rows={7} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your email here" /></label>
        <label>Recipients
          <textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Separate addresses with commas, spaces or new lines" />
        </label>
        <p className="hint">{list.length} recipient{list.length !== 1 && "s"}{invalid.length > 0 && <span className="bad"> · {invalid.length} invalid</span>}</p>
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
      <h1 className="pad">Sent emails</h1>
      <div className="grid">
        {items.map((m) => (
          <article className="panel card" key={m._id}>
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
      <header>
        <strong className="logo">Bulk Mail</strong>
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
