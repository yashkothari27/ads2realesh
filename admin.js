// Admin dashboard: sign-in page (user "admin", password ADMIN_PASSWORD), then a signed session cookie. Use only over HTTPS when hosted.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { releaseOrder, sendRelease, gstSplit, waLink, link, sendRejected, sendRefunded, sendCategory, emailOn, whatsappOn, clipPath, sendClipping, waClip, sellerName, letterhead } = require("./notify.js");
const ops = require("./ops.js");
const { P, CATS, SUBCATS, CHILDCATS, REQUIRED_DOCS, adRules, areasFor, rateFields, rateName, applyRates } = require("./site/pricing.js");

// which status the desk may move a booking to; money-related moves go through "pay" and "REFUNDED"
const NEXT = { EXTRA: ["REFUNDED"], QUOTE: ["REJECTED"], CREATED: ["REJECTED"], EXPIRED: ["REJECTED"], PAID: ["APPROVED", "REJECTED", "REFUNDED"], APPROVED: ["PUBLISHED", "REJECTED", "REFUNDED"], PUBLISHED: ["REFUNDED"], REJECTED: ["PAID", "REFUNDED"], REFUNDED: [] };
const waiting = b => b.status === "CREATED" && !!b.payment_link;
// the second bill for a price difference carries the booking's details, so its invoice reads the same
const difference = (b, amount, reason) => ({ parent: b.id, parent_invoice: b.invoice_no, reason, type: b.type, cat: b.cat, sub: b.sub, child: b.child, area: b.area, items: b.items, dates: [], text: "", enh: [], w: b.w, h: b.h,
  name: b.name, phone: b.phone, whatsapp: b.whatsapp, email: b.email, gstin: b.gstin, amount_paise: amount, status: "CREATED", created_at: new Date().toISOString() });
const METHODS = ["Cash", "Bank/NEFT/RTGS", "Cheque/DD", "UPI (offline)", ops.CREDIT];
const SENDABLE = ["APPROVED", "PUBLISHED"];
const fails = new Map(); // ponytail: in-memory lockout; resets on restart

/* ---------- sign in ---------- */
const COOKIE = "a2r_admin", HOURS = 8;
const digest = s => crypto.createHash("sha256").update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
// "expiry~user~signature": nothing to store, and changing that person's password signs them out
const sign = (expiry, user, secret, credential) => crypto.createHmac("sha256", secret + "\0" + credential).update("admin-session:" + expiry + ":" + user).digest("hex");
const session = (secret, user, credential, now = Date.now()) => { const expiry = now + HOURS * 3600e3; return [expiry, user, sign(expiry, user, secret, credential)].join("~"); };
const sessionUser = value => String(value || "").split("~")[1] || "";
function validSession(value, secret, credential, now = Date.now()) {
  const [expiry, user, sig] = String(value || "").split("~");
  return !!credential && credential.length >= 10 && +expiry > now && !!sig && same(sig, sign(+expiry, user, secret, credential));
}
const staffList = async store => (await store.getSetting("staff")) || [];
// who is signed in: the owner ("admin", password in the server settings) or an active staff account
async function whoIs(req, ctx) {
  const value = readCookie(req), user = sessionUser(value); if (!user) return null;
  if (user === "admin") return validSession(value, ctx.secret, process.env.ADMIN_PASSWORD || "") ? { user, name: "Owner", owner: true } : null;
  const u = (await staffList(ctx.store)).find(x => x.user === user && x.active);
  return u && validSession(value, ctx.secret, u.hash) ? { user, name: u.name, owner: false } : null;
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
  // the same reply for a wrong name and a wrong password, so neither is revealed
  const name = String(given.username || "").trim().toLowerCase(), word = String(given.password || "").slice(0, 200);
  let credential = null;
  if (name === "admin") { if (same(word, pass)) credential = pass; }
  else { const u = (await staffList(ctx.store)).find(x => x.user === name);
    // an unknown name costs the same time as a wrong password
    const match = ops.passwordMatches(word, u || { salt: "0", hash: "0".repeat(64) }); if (u?.active && match) credential = u.hash; }
  if (!credential) { fails.set(ip, { n: (recent ? f.n : 0) + 1, at: Date.now() }); return reply(401, { error: "Wrong user name or password." }); }
  fails.delete(ip);
  return reply(200, { ok: true }, { "set-cookie": setCookie(req, session(ctx.secret, name, credential), HOURS * 3600) });
}

// spreadsheet apps run cells that start with = + - @ as formulas
const cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
function csv(list, owner = false) {
  const head = ["Booking ID", "Invoice no", "Status", "Booked on", "Paid on", "Name", "Mobile", "Email", "GSTIN", "Category", "Editions", "Publish dates", "Taxable", "CGST", "SGST", "IGST", "Total", "Method", "Payment reference", "Ad text", ...(owner ? ["Publisher cost", "Margin before GST"] : [])];
  const rows = list.map(b => { const g = gstSplit(b.amount_paise, b.gstin), r = n => (n / 100).toFixed(2);
    return [b.id, b.invoice_no, b.status, b.created_at, b.paid_at, b.name, b.phone, b.email, b.gstin, [b.cat, b.sub, b.child, b.area].filter(Boolean).join(" > "), b.items.map(i => `${i.paper} (${i.city})`).join("; "), b.dates.join("; "),
      r(g.taxable), r(g.cgst), r(g.sgst), r(g.igst), r(b.amount_paise), b.payment_method || (b.paid_at ? "Razorpay" : ""), b.razorpay_payment_id, b.text,
      ...(owner ? [b.cost_paise == null ? "" : r(b.cost_paise), b.cost_paise == null || !b.paid_at ? "" : r(g.taxable - b.cost_paise)] : [])]; });
  return table([head, ...rows]);
}
const table = rows => "﻿" + rows.map(r => r.map(cell).join(",")).join("\r\n"); // BOM so Excel reads Gujarati

async function admin(req, res, url, ctx) {
  const { store, send, secret, deliver, paid, uploads, KEY_RE, remoteUrl } = ctx;
  const safe = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY" };
  const list = async () => (await store.all()).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const p = url.pathname, json = /^application\/json/.test(req.headers["content-type"] || "");
  const me = await whoIs(req, ctx), signedIn = !!me;
  if (req.method === "GET" && p === "/admin") { res.writeHead(200, { ...safe, "content-type": "text/html; charset=utf-8" }); return res.end(fs.readFileSync(path.join(__dirname, signedIn ? "admin.html" : "admin-login.html"))); }
  if (req.method === "POST" && p === "/api/admin/login" && json) return login(req, res, ctx, safe);
  if (req.method === "POST" && p === "/api/admin/logout" && json) { res.writeHead(200, { ...safe, "content-type": "application/json", "set-cookie": setCookie(req, "", 0) }); return res.end('{"ok":true}'); }
  if (!signedIn) return send(res, 401, { error: "Please sign in again." });
  const settings = async key => (await store.getSetting(key)) || (["staff", "agencies", "campaigns", "coupons", "blocked", "history"].includes(key) ? [] : {});
  const page = (type, name, content) => { res.writeHead(200, { ...safe, "content-type": type, ...(name ? { "content-disposition": `attachment; filename="${name}"` } : {}) }); res.end(content); };
  const ownerOnly = ["/api/admin/settings", "/api/admin/rates", "/api/admin/campaign", "/api/admin/coupon", "/api/admin/block", "/api/admin/note", "/api/admin/options", "/api/admin/undo", "/api/admin/report", "/api/admin/backup", "/api/admin/papers", "/api/admin/staff", "/api/admin/agency", "/api/admin/agency-payment", "/api/admin/statement", "/api/admin/gst", "/api/admin/cost"];
  if (ownerOnly.includes(p) && !me.owner) return send(res, 403, { error: "Only the owner can do this." });
  if (req.method === "GET" && p === "/api/admin/bookings") {
    let all = await list(); const papers = await settings("papers"), agencies = await settings("agencies"), options = await settings("options");
    // an unpaid checkout nobody finished is closed after a set time (set under Reminders); paying it later still works
    const stale = ops.expirable(all, options.expire_hours ?? 48);
    if (stale.length) { await Promise.all(stale.map(id => store.modify(id, x => { if (x.status === "CREATED" && !x.paid_at) { x.status = "EXPIRED"; x.expired_at = new Date().toISOString(); } }))); all = await list(); }
    return send(res, 200, { cats: CATS, subcats: SUBCATS, childcats: CHILDCATS, next: NEXT, methods: METHODS, email: emailOn(), whatsapp: whatsappOn(), me, today: ops.istDay(), alerts: ops.alerts(all, papers), reminders: ops.reminders(all), expire_hours: options.expire_hours ?? 48,
      publishers: Object.fromEntries(P.map(x => [x.name, ops.paperSettings(papers, x.name).email])),
      agencies: agencies.map(a => ({ id: a.id, name: a.name, phone: a.phone, discount: a.discount, limit: a.limit, outstanding: ops.outstanding(all, a) })),
      bookings: all.map(({ cost_paise, ...b }) => ({ ...b, ...(me.owner && cost_paise != null ? { cost_paise } : {}), gst: gstSplit(b.amount_paise, b.gstin), card_paise: ops.cardPrice(b), areas: areasFor("Property", b.items),
        ...(b.paid_at ? { invoice_url: link(b, secret), wa_url: waLink(b, secret) } : {}), ...(["PAID", "APPROVED", "PUBLISHED"].includes(b.status) ? { release: releaseOrder(b) } : {}),
        clippings: (b.clippings || []).map((c, n) => ({ ...c, url: clipPath(b, n, secret), wa_url: waClip(b, n, secret) })) })) });
  }
  if (req.method === "GET" && p === "/api/admin/export.csv") return page("text/csv; charset=utf-8", "bookings.csv", csv(await list(), me.owner));
  if (req.method === "GET" && p === "/api/admin/settings") {
    const all = await list(), changes = await settings("rates"), papers = await settings("papers");
    const all2 = all, coupons = (await settings("coupons")).map(c => ({ ...c, used: ops.couponUses(all2, c.code).length }));
    return send(res, 200, { campaigns: await settings("campaigns"), coupons, blocked: await settings("blocked"), history: await settings("history"), customers: ops.customers(all, await settings("notes")), staff: ops.publicStaff(await settings("staff")), agencies: (await settings("agencies")).map(a => ({ ...a, outstanding: ops.outstanding(all, a) })),
      papers: P.map(x => ({ name: x.name, from: x.from, ...ops.paperSettings(papers, x.name),
        rates: rateFields(x).map(([path, value]) => ({ key: x.name + "|" + path, label: rateName(path), value, changed: Object.hasOwn(changes, x.name + "|" + path) })) })) });
  }
  if (req.method === "GET" && p === "/api/admin/report") return send(res, 200, ops.salesReport(await list()));
  if (req.method === "GET" && p === "/api/admin/backup") { // everything needed to rebuild: bookings, customers and settings (staff passwords are left out)
    const all = await list(), notes = await settings("notes"), staff = ops.publicStaff(await settings("staff"));
    const file = { saved_at: new Date().toISOString(), bookings: all, customers: ops.customers(all, notes), staff, settings: Object.fromEntries(await Promise.all(["rates", "campaigns", "coupons", "blocked", "papers", "agencies", "notes", "options", "history"].map(async k => [k, await settings(k)]))) };
    return page("application/json", `ads2am-backup-${ops.istDay()}.json`, JSON.stringify(file, null, 1));
  }
  if (req.method === "GET" && p === "/api/admin/gst") {
    let report; try { report = ops.gstReport(await list(), url.searchParams.get("month") || ""); } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    if (url.searchParams.get("format") !== "csv") return send(res, 200, report);
    const r = n => (n / 100).toFixed(2), line = x => [r(x.taxable), r(x.cgst), r(x.sgst), r(x.igst), r(x.total)];
    return page("text/csv; charset=utf-8", `gst-${report.month}.csv`, table([["Invoice no", "Date", "Booking ID", "Customer", "GSTIN", "Type", "Refunded", "Taxable", "CGST", "SGST", "IGST", "Total"],
      ...report.rows.map(x => [x.invoice, x.date, x.id, x.name, x.gstin, x.kind, x.refunded ? "Yes" : "", ...line(x)]),
      ["", "", "", "Totals without refunds", "", "", "", ...line(report.totals)]]));
  }
  if (req.method === "GET" && p === "/api/admin/statement") {
    const agency = (await settings("agencies")).find(a => a.id === url.searchParams.get("agency")), month = url.searchParams.get("month") || "";
    if (!agency || !/^\d{4}-\d{2}$/.test(month)) return send(res, 404, { error: "Choose an agency and a month." });
    return page("text/html; charset=utf-8", null, statementHTML(agency, ops.statement(await list(), agency, month)));
  }
  if (req.method === "GET" && p === "/api/admin/file") {
    const key = url.searchParams.get("key") || ""; if (!KEY_RE.test(key)) return send(res, 404, { error: "Not found" });
    if (remoteUrl) { const to = await remoteUrl(key); if (!to) return send(res, 404, { error: "File not found" }); res.writeHead(302, { ...safe, location: to }); return res.end(); }
    const file = path.join(uploads, key.slice(8)); if (!fs.existsSync(file)) return send(res, 404, { error: "File not found" });
    res.writeHead(200, { ...safe, "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${path.basename(file)}"` }); return res.end(fs.readFileSync(file));
  }
  // a JSON content type can't be sent cross-site without permission, so other websites can't trigger changes
  if (req.method !== "POST" || !json) return send(res, 404, { error: "Not found" });
  const raw = await ctx.body(req, 1e5); if (raw === null) return send(res, 413, { error: "Too large" });
  let body; try { body = JSON.parse(raw || "{}") || {}; } catch { return send(res, 400, { error: "That request could not be read." }); }
  const bad = error => send(res, 400, { error });
  try {
  /* settings (owner) */
  if (p === "/api/admin/rates") {
    const changes = { ...(await settings("rates")) }, known = new Set(P.flatMap(x => rateFields(x).map(([path]) => x.name + "|" + path)));
    const effective = Object.fromEntries(P.flatMap(x => rateFields(x).map(([path, v]) => [x.name + "|" + path, v]))), before = { ...changes }, notes = [];
    for (const [key, value] of Object.entries(body.changes || {})) {
      if (!known.has(key)) return bad("That rate is not on the card.");
      if (value === null) delete changes[key];
      else if (typeof value === "number" && value >= 0 && value <= 1e6) changes[key] = value; else return bad("Rates must be numbers from 0 to 10,00,000.");
    }
    applyRates(changes); const now = Object.fromEntries(P.flatMap(x => rateFields(x).map(([path, v]) => [x.name + "|" + path, v])));
    for (const key of Object.keys(body.changes || {})) if (now[key] !== effective[key]) notes.push({ kind: "rate", key, was: Object.hasOwn(before, key) ? before[key] : null, text: `${key.split("|")[0]}: ${rateName(key.split("|")[1])} ₹${effective[key]} to ₹${now[key]}` });
    let history = await settings("history"); for (const n of notes) history = ops.logEntry(history, { who: me.name, ...n });
    if (notes.length) await store.putSetting("history", history);
    await store.putSetting("rates", changes); ctx.rates.changes = changes; await ctx.reload(true);
    return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/campaign") {
    await store.putSetting("campaigns", ops.changeCampaigns(await settings("campaigns"), body, P.map(x => x.name)));
    await store.putSetting("history", ops.logEntry(await settings("history"), { who: me.name, kind: "offer", text: body.remove ? "Deleted an offer" : `Saved offer "${body.name}" ${body.pct}% off` }));
    await ctx.reload(true); return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/undo") { // put one rate back the way it was
    const history = await settings("history"), entry = history.find(h => h.id === body.id);
    if (!entry || entry.kind !== "rate" || entry.undone) return bad("That change can't be undone.");
    const changes = { ...(await settings("rates")) }; if (entry.was === null) delete changes[entry.key]; else changes[entry.key] = entry.was;
    applyRates(changes); ctx.rates.changes = changes; await store.putSetting("rates", changes);
    await store.putSetting("history", ops.logEntry(history.map(h => h === entry ? { ...h, undone: true } : h), { who: me.name, kind: "undo", text: `Undid: ${entry.text}` }));
    await ctx.reload(true); return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/coupon") {
    const next = ops.changeCoupons(await settings("coupons"), body); await store.putSetting("coupons", next);
    await store.putSetting("history", ops.logEntry(await settings("history"), { who: me.name, kind: "coupon", text: body.remove ? "Deleted a coupon" : `Saved coupon ${String(body.code || "").toUpperCase()}` }));
    return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/block") {
    await store.putSetting("blocked", ops.changeBlocked(await settings("blocked"), body, P.map(x => x.name)));
    await store.putSetting("history", ops.logEntry(await settings("history"), { who: me.name, kind: "block", text: body.remove ? "Removed a blocked date" : `Blocked ${body.paper || "every paper"} on ${body.from}${body.to && body.to !== body.from ? " to " + body.to : ""}` }));
    await ctx.reload(true); return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/note") {
    const phone = String(body.phone || ""); if (!/^[6-9]\d{9}$/.test(phone)) return bad("Unknown customer.");
    const notes = { ...(await settings("notes")) }; const text = String(body.note || "").trim().slice(0, 500); if (text) notes[phone] = text; else delete notes[phone];
    await store.putSetting("notes", notes); return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/options") {
    const hours = Number(body.expire_hours); if (!(hours >= 0 && hours <= 720)) return bad("Hours must be 0 to 720 (0 turns it off).");
    await store.putSetting("options", { ...(await settings("options")), expire_hours: Math.round(hours) }); return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/papers") { await store.putSetting("papers", ops.checkPapers(body.papers)); return send(res, 200, { ok: true }); }
  if (p === "/api/admin/staff") { await store.putSetting("staff", ops.changeStaff(await settings("staff"), body)); return send(res, 200, { ok: true }); }
  if (p === "/api/admin/agency") { await store.putSetting("agencies", ops.changeAgency(await settings("agencies"), body)); return send(res, 200, { ok: true }); }
  if (p === "/api/admin/agency-payment") {
    const agencies = await settings("agencies"), agency = agencies.find(a => a.id === body.id), paise = Math.round(Number(body.amount) * 100), reference = String(body.reference || "").trim().slice(0, 80);
    if (!agency || !(paise >= 100) || !reference) return bad("Enter the amount received and its reference.");
    agency.payments.push({ at: new Date().toISOString(), paise, reference });
    await store.putSetting("agencies", agencies); return send(res, 200, { ok: true });
  }
  const b = await store.get(String(body.id));
  if (!b) return send(res, 404, { error: "Booking not found." });
  const entry = (action, status) => ({ at: new Date().toISOString(), action, status, by: me.user });
  // the link is cancelled at Razorpay first, so it can't be paid afterwards
  const cancelLink = async x => { await ctx.gateway("/payment_links/" + encodeURIComponent(x.payment_link.id) + "/cancel", {});
    await store.modify(x.id, y => { y.status = "REJECTED"; y.reject_reason = "Payment link cancelled"; }); };
  const awaited = async () => (await list()).filter(x => x.parent === b.id && waiting(x));
  // applies a change to the newest copy of the booking and notes it in the history
  const apply = (action, change) => store.modify(b.id, x => { change(x); x.history = [...(x.history || []), entry(action, x.status)]; });
  if (p === "/api/admin/status") {
    if (!NEXT[b.status]?.includes(body.status) || (["PAID", "REFUNDED"].includes(body.status) && !b.paid_at)) return bad(`Can't change ${b.status} to ${body.status}.`);
    const reason = String(body.reason || "").trim().slice(0, 300);
    if (["APPROVED", "PUBLISHED"].includes(body.status) && (await awaited()).length) return bad("Waiting for the extra payment. Check or cancel the payment link first.");
    if (body.status === "REJECTED" && !reason) return bad("Write why the booking is rejected.");
    const current = await apply("status", x => {
      x.status = body.status;
      if (body.status === "REJECTED") { x.reject_reason = reason; for (const r of x.releases || []) r.stale = true; } // send again if reinstated
      else if (body.status === "PAID") { delete x.reject_reason; delete x.late_payment; delete x.reject_notify; }
    });
    // enquiries have no email
    const [key, tell] = body.status === "REJECTED" ? ["reject_notify", sendRejected] : body.status === "REFUNDED" ? ["refund_notify", sendRefunded] : [];
    const out = { ok: true };
    if (tell && current.email) { const notify = await tell(current); await store.modify(b.id, x => { x[key] = notify; }); out.notify = notify; }
    if (["REJECTED", "REFUNDED"].includes(body.status)) {
      const todo = [];
      if ((current.releases || []).some(r => !r.cancelled)) todo.push("Tell the publisher to cancel: this ad was already sent to them.");
      if (ctx.gateway) for (const x of await awaited()) await cancelLink(x).catch(e => todo.push(`Cancel the payment link for ${x.id} in Razorpay.`));
      const open = (await list()).filter(x => x.parent === b.id && x.paid_at && x.status !== "REFUNDED");
      if (open.length) todo.push(`Also refund the second bill ${open.map(x => x.id).join(", ")}.`);
      if (todo.length) out.message = todo.join(" ");
    }
    return send(res, 200, out);
  } else if (p === "/api/admin/release-cancelled") {
    if (!["REJECTED", "REFUNDED"].includes(b.status) || !(b.releases || []).some(r => !r.cancelled)) return bad("There is no release to cancel.");
    await apply("release cancelled", x => { for (const r of x.releases) { r.cancelled ||= new Date().toISOString(); r.stale = true; } });
  } else if (p === "/api/admin/pay") { // cash, bank transfer, or a quote the customer accepted and paid
    const amount = Math.round(+body.amount * 100), ref = String(body.reference || "").trim().slice(0, 80);
    if (b.paid_at || !["CREATED", "QUOTE"].includes(b.status)) return bad("This booking can't take a payment.");
    if (!(amount >= 100) || !METHODS.includes(body.method) || !ref) return bad("Enter the amount, method and reference.");
    if (body.method === ops.CREDIT) {
      const agency = (await settings("agencies")).find(a => a.id === b.agency);
      if (!agency) return bad("Link this booking to an agency account first.");
      const owed = ops.outstanding(await list(), agency);
      if (owed + amount > agency.limit * 100) return bad(`Over the credit limit. ${agency.name} owes ₹${(owed / 100).toFixed(2)} of ₹${agency.limit}.`);
    }
    if (b.payment_link && ctx.gateway) await ctx.gateway("/payment_links/" + encodeURIComponent(b.payment_link.id) + "/cancel", {});
    await paid(b.id, ref, "admin", { amount_paise: amount, payment_method: body.method });
    await apply("payment", () => {});
  } else if (p === "/api/admin/correction") { // the desk asked the customer to fix the ad (empty note = sorted)
    const note = String(body.note || "").trim().slice(0, 500);
    if (!note && !b.correction) return bad("Write what needs correcting.");
    if (!["QUOTE", "CREATED", "PAID", "APPROVED"].includes(b.status)) return bad("This booking can no longer be changed.");
    await apply(note ? "correction asked" : "correction closed", x => { if (note) x.correction = { note, at: new Date().toISOString(), by: me.user }; else delete x.correction; });
  } else if (p === "/api/admin/extra") { // the price went up after payment: bill only the difference, with its own invoice number
    const amount = Math.round(+body.amount * 100), ref = String(body.reference || "").trim().slice(0, 80), reason = String(body.reason || "").trim().slice(0, 200);
    if (!b.paid_at || ["REFUNDED", "REJECTED"].includes(b.status) || b.parent) return bad("A second bill is only for a paid booking that isn't rejected or refunded.");
    if (!(amount >= 100) || !METHODS.includes(body.method) || body.method === ops.CREDIT || !ref || !reason) return bad("Enter the extra amount, method, reference and reason.");
    if ((await list()).some(x => x.parent === b.id && x.razorpay_payment_id === ref && x.status !== "REFUNDED")) return bad("A second bill with this reference already exists.");
    const extra = difference(b, amount, reason);
    let tries = 0; do { if (++tries > 20) throw new Error("No free booking ID."); extra.id = String(crypto.randomInt(10000, 100000)); } while (!(await store.insert(extra)));
    await paid(extra.id, ref, "admin", { amount_paise: amount, payment_method: body.method });
    await store.modify(extra.id, x => { x.status = "EXTRA"; }); // billing only: nothing to review or release
    await apply("second bill " + extra.id, () => {});
    return send(res, 200, { ok: true, message: `Second bill ${extra.id} created.` });
  } else if (p === "/api/admin/edit") {
    const changed = ops.editBooking(b, body);
    await apply("edit", x => {
      x.edits = [...(x.edits || []), { at: new Date().toISOString(), by: me.user, was: Object.fromEntries(Object.keys(changed).map(k => [k, x[k] ?? ""])) }];
      Object.assign(x, changed);
      delete x.correction;
      if (changed.text !== undefined) for (const r of x.releases || []) r.stale = true; // the paper has the old wording
    });
    const resend = (b.releases || []).length && (changed.text !== undefined || changed.dates);
    return send(res, 200, { ok: true, message: resend ? "Saved. The publisher has the earlier version: send the release order again." : "Saved." });
  } else if (p === "/api/admin/category") {
    const next = ops.changeCategory(b, body);
    const current = await apply("category", x => {
      x.edits = [...(x.edits || []), { at: new Date().toISOString(), by: me.user, was: Object.fromEntries(Object.keys(next).map(k => [k, x[k] ?? ""])) }];
      Object.assign(x, next);
      for (const r of x.releases || []) r.stale = true; // the paper has the old heading
    });
    const notify = current.email ? await sendCategory(current) : null;
    if (notify) await store.modify(b.id, x => { x.category_notify = notify; });
    // what the desk still has to look at: price, the paper, documents, wording
    const price = ops.cardPrice(current), todo = ["Category changed."];
    if (price != null && b.amount_paise && price !== b.amount_paise) todo.push(`Today's rate for it is ₹${(price / 100).toFixed(2)}, booked ₹${(b.amount_paise / 100).toFixed(2)}.`);
    if ((b.releases || []).length) todo.push("Send the release order to the publisher again.");
    if (REQUIRED_DOCS[current.cat] && !current.docKey) todo.push(`Collect: ${REQUIRED_DOCS[current.cat]}.`);
    const rule = current.type === "ct" && adRules(current.cat, current.text, [current.sub, current.child])[0];
    if (rule) todo.push("Check the wording: " + rule);
    return send(res, 200, { ok: true, message: todo.join(" "), ...(notify ? { notify } : {}) });
  } else if (p === "/api/admin/difference") { // the price went up: send a payment link for only the difference
    if (!b.paid_at || ["REFUNDED", "REJECTED"].includes(b.status) || b.parent) return bad("A difference link is only for a paid booking that isn't rejected or refunded.");
    if (!ctx.gateway) return bad("Razorpay isn't set up, so a link can't be made. Collect the money and use \"Record money already received\".");
    const kids = (await list()).filter(x => x.parent === b.id);
    if (kids.some(waiting)) return bad("A payment link is already waiting. Cancel it before making another.");
    const total = Math.round(+body.total * 100), reason = String(body.reason || "").trim().slice(0, 200);
    const already = b.amount_paise + kids.filter(x => x.paid_at && x.status !== "REFUNDED").reduce((n, x) => n + x.amount_paise, 0), amount = total - already;
    if (!reason) return bad("Write what changed.");
    if (!(amount >= 100) || amount > 1e9) return bad(`The new total must be more than ₹${(already / 100).toFixed(2)} already paid. If the price went down, refund in Razorpay.`);
    const extra = difference(b, amount, reason);
    let tries = 0; do { if (++tries > 20) throw new Error("No free booking ID."); extra.id = String(crypto.randomInt(10000, 100000)); } while (!(await store.insert(extra)));
    let link;
    try {
      link = await ctx.gateway("/payment_links", { amount, currency: "INR", reference_id: extra.id, description: `Difference for booking ${b.id}`, notes: { booking_id: extra.id },
        customer: { name: b.name, contact: "+91" + b.phone, ...(b.email ? { email: b.email } : {}) }, notify: { sms: false, email: false } });
    } catch (e) { await store.modify(extra.id, x => { x.status = "REJECTED"; x.reject_reason = "Payment link could not be made"; }); return send(res, 502, { error: "Razorpay didn't make the link: " + e.message }); }
    await store.modify(extra.id, x => { x.payment_link = { id: link.id, url: link.short_url }; });
    await apply("difference link " + extra.id, () => {});
    return send(res, 200, { ok: true, url: link.short_url, amount, message: `Payment link for ₹${(amount / 100).toFixed(2)} made. Send it on WhatsApp.` });
  } else if (p === "/api/admin/link-check" || p === "/api/admin/link-cancel") {
    if (!waiting(b) || !ctx.gateway) return bad("No payment link is waiting on this booking.");
    const link = await ctx.gateway("/payment_links/" + encodeURIComponent(b.payment_link.id), null, "GET");
    if (link.status === "paid") { // also covers a webhook that never arrived
      await paid(b.id, link.payments?.[0]?.payment_id || link.id, "payment link");
      return send(res, 200, { ok: true, message: "Payment received. You can move ahead." });
    }
    if (p === "/api/admin/link-check") return send(res, 200, { ok: true, message: "Not paid yet." });
    await cancelLink(b);
  } else if (p === "/api/admin/release") {
    if (!SENDABLE.includes(b.status)) return bad("Approve the ad before releasing it.");
    if ((await awaited()).length) return bad("Waiting for the extra payment. Check or cancel the payment link first.");
    const item = b.items[body.n]; if (!Number.isInteger(body.n) || !item) return bad("Choose an edition.");
    let to = "";
    if (body.how === "email") {
      to = ops.paperSettings(await settings("papers"), item.paper).email;
      if (!emailOn()) return bad("Email isn't set up. Copy the order into your own email, then mark it as sent.");
      if (!to) return bad(`Add ${item.paper}'s email address under Publishers.`);
      const attachments = [];
      for (const [key, name] of [[b.fileKey, b.file], [b.docKey, b.doc]]) if (KEY_RE.test(key || "")) {
        const filename = String(name || key.split("/").pop()).replace(/[^\p{L}\p{N}. _-]/gu, "_");
        if (remoteUrl) { const path_ = await remoteUrl(key); if (!path_) return bad(`${filename} is missing from storage.`); attachments.push({ filename, path: path_ }); }
        else { const file = path.join(uploads, key.slice(8)); if (!fs.existsSync(file)) return bad(`${filename} is missing.`); attachments.push({ filename, content: fs.readFileSync(file).toString("base64") }); }
      }
      try { await sendRelease(b, item, to, attachments); } catch (e) { console.error("release:", b.id, e.message); return send(res, 502, { error: "The email didn't go. Try again, or copy the order into your own email." }); }
    } else if (body.how !== "manual") return bad("Unknown way of sending.");
    await apply("release", x => { x.releases = [...(x.releases || []), { paper: item.paper, city: item.city, dates: x.dates, at: new Date().toISOString(), by: me.user, how: body.how, ...(to ? { to } : {}) }]; });
  } else if (p === "/api/admin/cost") {
    const paise = body.cost === "" || body.cost == null ? null : Math.round(Number(body.cost) * 100);
    if (paise !== null && !(paise >= 0 && paise <= 1e10)) return bad("Enter the publisher's charge in rupees, before GST.");
    await apply("cost", x => { if (paise === null) delete x.cost_paise; else x.cost_paise = paise; });
  } else if (p === "/api/admin/link-agency") {
    if (b.paid_at && b.payment_method === ops.CREDIT) return bad("This booking is already billed to an agency.");
    const id = String(body.agency || "");
    if (id && !(await settings("agencies")).some(a => a.id === id)) return bad("Agency not found.");
    await apply("agency", x => { x.agency = id; });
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
  } catch (e) { if (!e.status) throw e; return send(res, e.status, { error: e.message }); }
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function statementHTML(agency, s) {
  const r = n => "₹" + (n / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 }), cell = "padding:6px 8px;border-bottom:1px solid #d6d3d1;text-align:left", right = cell + ";text-align:right";
  const rows = (list, f) => list.map(x => `<tr>${f(x).map((v, i, all) => `<td style="${i === all.length - 1 ? right : cell}">${esc(v)}</td>`).join("")}</tr>`).join("") || `<tr><td style="${cell}" colspan="5">None</td></tr>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Statement ${esc(s.month)} · ${esc(agency.name)}</title>
<body style="font:15px/1.5 system-ui,sans-serif;color:#1c1917;background:#fff;max-width:720px;margin:32px auto;padding:0 16px;overflow-wrap:anywhere">
${letterhead("top")}
<p style="margin:0"><b>${esc(sellerName())}</b>${process.env.SELLER_GSTIN ? "<br>GSTIN: " + esc(process.env.SELLER_GSTIN) : ""}</p>
<h2 style="font-size:18px">Account statement, ${esc(s.month)} (not a tax invoice)</h2><p><b>${esc(agency.name)}</b><br>${esc(agency.phone)}${agency.gstin ? " · GSTIN " + esc(agency.gstin) : ""}</p>
<h3>Ads billed</h3><table style="width:100%;border-collapse:collapse">${rows(s.lines, l => [l.date, l.invoice, l.id, l.client, r(l.paise)])}</table>
<h3>Payments received</h3><table style="width:100%;border-collapse:collapse">${rows(s.payments, x => [x.at.slice(0, 10), x.reference, r(x.paise)])}</table>
<p>Billed this month: <b>${r(s.billed)}</b><br>Received this month: <b>${r(s.paid)}</b><br>Total outstanding today: <b>${r(s.outstanding)}</b></p>${letterhead("foot")}</body></html>`;
}

module.exports = { admin, csv, NEXT, session, validSession };
