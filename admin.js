// Admin dashboard: sign-in page (user "admin", password ADMIN_PASSWORD), then a signed session cookie. Use only over HTTPS when hosted.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { releaseOrder, gstSplit, waLink, link, emailOn, whatsappOn, clipPath, sendClipping, waClip } = require("./notify.js");

// which status the desk may move a booking to; money-related moves go through "pay" and "REFUNDED"
const NEXT = { QUOTE: ["REJECTED"], CREATED: ["REJECTED"], PAID: ["APPROVED", "REJECTED", "REFUNDED"], APPROVED: ["PUBLISHED", "REJECTED", "REFUNDED"], PUBLISHED: ["REFUNDED"], REJECTED: ["PAID", "REFUNDED"], REFUNDED: [] };
const METHODS = ["Cash", "Bank/NEFT/RTGS", "Cheque/DD", "UPI (offline)"];
const fails = new Map(); // ponytail: in-memory lockout; resets on restart

/* ---------- sign in ---------- */
const COOKIE = "a2r_admin", HOURS = 8;
const digest = s => crypto.createHash("sha256").update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
// "expiry.signature": nothing to store, and changing the password signs everyone out
const sign = (expiry, secret, pass) => crypto.createHmac("sha256", secret + "\0" + pass).update("admin-session:" + expiry).digest("hex");
const session = (secret, pass, now = Date.now()) => { const expiry = now + HOURS * 3600e3; return expiry + "." + sign(expiry, secret, pass); };
function validSession(value, secret, pass, now = Date.now()) {
  const [expiry, sig] = String(value || "").split(".");
  return pass.length >= 10 && +expiry > now && !!sig && same(sig, sign(+expiry, secret, pass));
}
const readCookie = req => (req.headers.cookie || "").split(/;\s*/).find(c => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
// Secure when the visitor arrived over HTTPS (the proxy says so); plain http only happens on your own computer
const setCookie = (req, value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""}`;

async function login(req, res, ctx, safe) {
  const reply = (code, body, headers) => { res.writeHead(code, { ...safe, "content-type": "application/json", ...headers }); res.end(JSON.stringify(body)); };
  const pass = process.env.ADMIN_PASSWORD || "", ip = ctx.clientIp(req), f = fails.get(ip), recent = f && Date.now() - f.at < 15 * 60e3;
  if (pass.length < 10) return reply(503, { error: "Admin sign-in is off. Set a password of 10 characters or more on the server." });
  if (recent && f.n >= 10) return reply(429, { error: "Too many wrong passwords. Wait 15 minutes." });
  const raw = await ctx.body(req, 2000); let given = {}; try { given = JSON.parse(raw || "{}") || {}; } catch {}
  // both are always compared, so the reply doesn't reveal which one was wrong
  const user = same(String(given.username || "").trim().toLowerCase(), "admin"), word = same(String(given.password || ""), pass);
  if (!(user && word)) { fails.set(ip, { n: (recent ? f.n : 0) + 1, at: Date.now() }); return reply(401, { error: "Wrong user name or password." }); }
  fails.delete(ip);
  return reply(200, { ok: true }, { "set-cookie": setCookie(req, session(ctx.secret, pass), HOURS * 3600) });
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
  const { store, send, secret, deliver, paid, uploads, KEY_RE, remoteUrl } = ctx;
  const safe = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY" };
  const list = async () => (await store.all()).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const p = url.pathname, json = /^application\/json/.test(req.headers["content-type"] || "");
  const signedIn = validSession(readCookie(req), secret, process.env.ADMIN_PASSWORD || "");
  if (req.method === "GET" && p === "/admin") { res.writeHead(200, { ...safe, "content-type": "text/html; charset=utf-8" }); return res.end(fs.readFileSync(path.join(__dirname, signedIn ? "admin.html" : "admin-login.html"))); }
  if (req.method === "POST" && p === "/api/admin/login" && json) return login(req, res, ctx, safe);
  if (req.method === "POST" && p === "/api/admin/logout" && json) { res.writeHead(200, { ...safe, "content-type": "application/json", "set-cookie": setCookie(req, "", 0) }); return res.end('{"ok":true}'); }
  if (!signedIn) return send(res, 401, { error: "Please sign in again." });
  if (req.method === "GET" && p === "/api/admin/bookings")
    return send(res, 200, { next: NEXT, methods: METHODS, email: emailOn(), whatsapp: whatsappOn(),
      bookings: (await list()).map(b => ({ ...b, gst: gstSplit(b.amount_paise, b.gstin), ...(b.paid_at ? { invoice_url: link(b, secret), wa_url: waLink(b, secret) } : {}), ...(["PAID", "APPROVED", "PUBLISHED"].includes(b.status) ? { release: releaseOrder(b) } : {}),
        clippings: (b.clippings || []).map((c, n) => ({ ...c, url: clipPath(b, n, secret), wa_url: waClip(b, n, secret) })) })) });
  if (req.method === "GET" && p === "/api/admin/export.csv") { res.writeHead(200, { ...safe, "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="bookings.csv"' }); return res.end(csv(await list())); }
  if (req.method === "GET" && p === "/api/admin/file") {
    const key = url.searchParams.get("key") || ""; if (!KEY_RE.test(key)) return send(res, 404, { error: "Not found" });
    if (remoteUrl) { const to = await remoteUrl(key); if (!to) return send(res, 404, { error: "File not found" }); res.writeHead(302, { ...safe, location: to }); return res.end(); }
    const file = path.join(uploads, key.slice(8)); if (!fs.existsSync(file)) return send(res, 404, { error: "File not found" });
    res.writeHead(200, { ...safe, "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${path.basename(file)}"` }); return res.end(fs.readFileSync(file));
  }
  // a JSON content type can't be sent cross-site without permission, so other websites can't trigger changes
  if (req.method !== "POST" || !json) return send(res, 404, { error: "Not found" });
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

module.exports = { admin, csv, NEXT, session, validSession };
