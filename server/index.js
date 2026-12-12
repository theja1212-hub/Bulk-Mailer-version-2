import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || true }));
app.use(express.json({ limit: "1mb" }));

// ---- Model: one record per bulk send ----
const Mail = mongoose.model("Mail", new mongoose.Schema({
  subject: String,
  body: String,
  recipients: [String],
  results: [{ email: String, ok: Boolean, error: String }],
  status: { type: String, enum: ["sent", "partial", "failed"] },
}, { timestamps: true }));

const transporter = nodemailer.createTransport({
  service: process.env.SMTP_SERVICE || "gmail",
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const auth = (req, res, next) => {
  try {
    jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Session expired. Please log in again." });
  }
};

async function sendOne(to, subject, text) {
  if (process.env.BREVO_API_KEY) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { email: process.env.BREVO_SENDER }, to: [{ email: to }], subject, textContent: text }),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || `Brevo error ${r.status}`);
    return;
  }
  await transporter.sendMail({ from: process.env.SMTP_USER, to, subject, text });
}

// ---- Admin login ----
app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};
  if (email !== process.env.ADMIN_EMAIL || password !== process.env.ADMIN_PASSWORD) {
    console.warn("Failed login attempt for", email);
    return res.status(401).json({ message: "Wrong email or password." });
  }
  res.json({ token: jwt.sign({ role: "admin" }, process.env.JWT_SECRET, { expiresIn: "8h" }) });
});

// ---- Send bulk mail ----
app.post("/api/mail/send", auth, async (req, res) => {
  try {
    const { subject = "", body = "" } = req.body || {};
    const recipients = [...new Set((req.body?.recipients || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
    if (!subject.trim() || !body.trim()) return res.status(400).json({ message: "Subject and message are required." });
    if (!recipients.length) return res.status(400).json({ message: "Add at least one recipient." });
    if (recipients.length > 100) return res.status(400).json({ message: "Maximum 100 recipients per send." });
    const invalid = recipients.filter((e) => !EMAIL_RE.test(e));
    if (invalid.length) return res.status(400).json({ message: `Invalid email: ${invalid.join(", ")}` });

    const settled = await Promise.allSettled(
      recipients.map((to) => sendOne(to, subject, body))
    );
    const results = settled.map((r, i) => ({
        email: recipients[i], ok: r.status === "fulfilled", error: r.status === "rejected" ? r.reason.message : undefined,
      }));
    const okCount = results.filter((r) => r.ok).length;
    const status = okCount === results.length ? "sent" : okCount === 0 ? "failed" : "partial";
    const mail = await Mail.create({ subject, body, recipients, results, status });
    results.filter((r) => !r.ok).forEach((r) => console.error("Send failed:", r.email, r.error));
    console.log(`Mail ${mail._id}: ${okCount}/${results.length} sent`);
    res.status(status === "failed" ? 502 : 200).json({ status, sent: okCount, total: results.length, mail });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error while sending." });
  }
});

// ---- History ----
app.get("/api/mail/history", auth, async (_req, res) => {
  res.json(await Mail.find().sort({ createdAt: -1 }).limit(100));
});

mongoose.connect(process.env.MONGO_URI)
  .then(() => app.listen(process.env.PORT || 5000, () => console.log("API running on port", process.env.PORT || 5000)))
  .catch((e) => { console.error("MongoDB connection failed:", e.message); process.exit(1); });
