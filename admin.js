// Admin dashboard API, behind ADMIN_PASSWORD (username "admin", the browser asks for it). Use only over HTTPS when hosted.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { gstSplit, waLink, link, emailOn, whatsappOn, clipPath, sendClipping, waClip } = require("./notify.js");

// which status the desk may move a booking to; money-related moves go through "pay" and "REFUNDED"
const NEXT = { QUOTE: ["REJECTED"], CREATED: ["REJECTED"], PAID: ["APPROVED", "REJECTED", "REFUNDED"], APPROVED: ["PUBLISHED", "REJECTED", "REFUNDED"], PUBLISHED: ["REFUNDED"], REJECTED: ["PAID", "REFUNDED"], REFUNDED: [] };
const METHODS = ["Cash", "Bank/NEFT/RTGS", "Cheque/DD", "UPI (offline)"];
const fails = new Map(); // ponytail: in-memory lockout; resets on restart

const digest = s => crypto.createHash("sha256").update(String(s)).digest();
function allowed(req, res, ip) {
  const pass = process.env.ADMIN_PASSWORD || "", f = fails.get(ip);
  const deny = (code, text, extra) => { res.writeHead(code, { "content-type": "text/plain", ...extra }); res.end(text); return false; };
  if (pass.length < 10) return deny(503, "Admin is off. Set ADMIN_PASSWORD (10 characters or more) and restart.");
  if (f && f.n >= 10 && Date.now() - f.at < 15 * 60e3) return deny(429, "Too many wrong passwords. Wait 15 minutes.");
  const given = Buffer.from((req.headers.authorization || "").replace(/^Basic /, ""), "base64").toString();
  if (crypto.timingSafeEqual(digest(given), digest("admin:" + pass))) { fails.delete(ip); return true; }
  if (given) fails.set(ip, { n: (f && Date.now() - f.at < 15 * 60e3 ? f.n : 0) + 1, at: Date.now() });
  return deny(401, "Password required.", { "www-authenticate": 'Basic realm="ad2release admin", charset="UTF-8"' });
}

// spreadsheet apps run cells that start with = + - @ as formulas
const cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
function csv(list) {
  const head = ["Booking ID", "Invoice no", "Status", "Booked on", "Paid on", "Name", "Mobile", "Email", "GSTIN", "Category", "Editions", "Publish dates", "Taxable", "CGST", "SGST", "IGST", "Total", "Method", "Payment reference", "Ad text"];
  const rows = list.map(b => { const g = gstSplit(b.amount_paise, b.gstin), r = n => (n / 100).toFixed(2);
    return [b.id, b.invoice_no, b.status, b.created_at, b.paid_at, b.name, b.phone, b.email, b.gstin, [b.cat, b.sub, b.child].filter(Boolean).join(" > "), b.items.map(i => `${i.paper} (${i.city})`).join("; "), b.dates.join("; "),
      r(g.taxable), r(g.cgst), r(g.sgst), r(g.igst), r(b.amount_paise), b.payment_method || (b.paid_at ? "Razorpay" : ""), b.razorpay_payment_id, b.text]; });
  return "﻿" + [head, ...rows].map(r => r.map(cell).join(",")).join("\r\n"); // BOM so Excel reads Gujarati
}

async function admin(req, res, url, ctx) {
  if (!allowed(req, res, ctx.clientIp(req))) return;
  const { store, send, secret, deliver, paid, uploads, KEY_RE, remoteUrl } = ctx;
  const safe = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY" };
  const list = async () => (await store.all()).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const p = url.pathname;
  if (req.method === "GET" && p === "/admin") { res.writeHead(200, { ...safe, "content-type": "text/html; charset=utf-8" }); return res.end(fs.readFileSync(path.join(__dirname, "admin.html"))); }
  if (req.method === "GET" && p === "/api/admin/bookings")
    return send(res, 200, { next: NEXT, methods: METHODS, email: emailOn(), whatsapp: whatsappOn(),
      bookings: (await list()).map(b => ({ ...b, gst: gstSplit(b.amount_paise, b.gstin), ...(b.paid_at ? { invoice_url: link(b, secret), wa_url: waLink(b, secret) } : {}),
        clippings: (b.clippings || []).map((c, n) => ({ ...c, url: clipPath(b, n, secret), wa_url: waClip(b, n, secret) })) })) });
  if (req.method === "GET" && p === "/api/admin/export.csv") { res.writeHead(200, { ...safe, "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="bookings.csv"' }); return res.end(csv(await list())); }
  if (req.method === "GET" && p === "/api/admin/file") {
    const key = url.searchParams.get("key") || ""; if (!KEY_RE.test(key)) return send(res, 404, { error: "Not found" });
    if (remoteUrl) { const to = await remoteUrl(key); if (!to) return send(res, 404, { error: "File not found" }); res.writeHead(302, { ...safe, location: to }); return res.end(); }
    const file = path.join(uploads, key.slice(8)); if (!fs.existsSync(file)) return send(res, 404, { error: "File not found" });
    res.writeHead(200, { ...safe, "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${path.basename(file)}"` }); return res.end(fs.readFileSync(file));
  }
  // a JSON content type can't be sent cross-site without permission, so other websites can't trigger changes
  if (req.method !== "POST" || !/^application\/json/.test(req.headers["content-type"] || "")) return send(res, 404, { error: "Not found" });
  const raw = await ctx.body(req, 1e4); if (raw === null) return send(res, 413, { error: "Too large" });
  const body = JSON.parse(raw || "{}"), b = await store.get(String(body.id));
  if (!b) return send(res, 404, { error: "Booking not found." });
  const bad = error => send(res, 400, { error });
  const entry = (action, status) => ({ at: new Date().toISOString(), action, status });
  // applies a change to the newest copy of the booking and notes it in the history
  const apply = (action, change) => store.modify(b.id, x => { change(x); x.history = [...(x.history || []), entry(action, x.status)]; });
  if (p === "/api/admin/status") {
    if (!NEXT[b.status]?.includes(body.status) || (body.status === "PAID" && !b.paid_at)) return bad(`Can't change ${b.status} to ${body.status}.`);
    await apply("status", x => { x.status = body.status; });
  } else if (p === "/api/admin/pay") { // cash, bank transfer, or a quote the customer accepted and paid
    const amount = Math.round(+body.amount * 100), ref = String(body.reference || "").trim().slice(0, 80);
    if (b.paid_at || !["CREATED", "QUOTE"].includes(b.status)) return bad("This booking can't take a payment.");
    if (!(amount >= 100) || !METHODS.includes(body.method) || !ref) return bad("Enter the amount, method and reference.");
    await paid(b.id, ref, "admin", { amount_paise: amount, payment_method: body.method });
  } else if (p === "/api/admin/clipping" || p === "/api/admin/clipping/resend") {
    if (!["APPROVED", "PUBLISHED"].includes(b.status)) return bad("Approve the ad before adding its clipping.");
    let n = body.n, current = b;
    if (p === "/api/admin/clipping") {
      if (!b.dates.includes(body.date)) return bad("Choose one of the booked publish dates.");
      const there = KEY_RE.test(body.key || "") && (remoteUrl ? !!(await remoteUrl(body.key)) : fs.existsSync(path.join(uploads, body.key.slice(8))));
      if (!there) return bad("Upload the clipping file again.");
      if ((b.clippings || []).length >= 200) return bad("Too many clippings on this booking.");
      current = await apply("clipping", x => { x.clippings = [...(x.clippings || []), { key: body.key, date: body.date, at: new Date().toISOString() }]; x.status = "PUBLISHED"; n = x.clippings.length - 1; });
    } else if (!Number.isInteger(n) || !b.clippings?.[n]) return bad("Clipping not found.");
    const notify = await sendClipping(current, n, secret);
    await store.modify(b.id, x => { x.clippings[n].notify = notify; });
    return send(res, 200, { ok: true, notify });
  } else if (p === "/api/admin/note") await apply("note", x => { x.note = String(body.note || "").slice(0, 500); });
  else if (p === "/api/admin/resend") {
    if (!b.paid_at) return bad("Invoices exist only for paid bookings.");
    return send(res, 200, { ok: true, notify: await deliver(b.id) });
  } else return send(res, 404, { error: "Not found" });
  return send(res, 200, { ok: true });
}

module.exports = { admin, csv, NEXT };
