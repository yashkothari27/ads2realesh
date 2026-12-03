// The desk's rules: due dates, releases to publishers, booking edits, staff, agencies and the GST report.
// Plain functions over booking objects, so server.js --check can test them without a network.
const crypto = require("node:crypto");
const { P, quoteAll, wordCount, adRules, tooLong, CATS, SUBCATS, CHILDCATS, areasFor, REQUIRED_DOCS } = require("./site/pricing.js");
const { gstSplit } = require("./notify.js");

const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// India has one time zone and no daylight saving
const istDay = (at = Date.now()) => new Date(+at + 330 * 60e3).toISOString().slice(0, 10);

/* ---------- publishers: where a release order goes and when it must leave ---------- */
const PAPER = { email: "", cutoff: "16:00", daysBefore: 1 };
const paperSettings = (all, paper) => ({ ...PAPER, ...(all?.[paper] || {}) });
function checkPapers(input) {
  const out = {};
  for (const p of P) {
    const x = input?.[p.name]; if (!x) continue;
    const email = clean(x.email, 200), cutoff = clean(x.cutoff, 5) || PAPER.cutoff, daysBefore = x.daysBefore === "" || x.daysBefore == null ? PAPER.daysBefore : Number(x.daysBefore);
    if (email && !EMAIL.test(email)) throw bad(`${p.name}: enter a valid email address.`);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff)) throw bad(`${p.name}: cutoff must be a time like 16:00.`);
    if (!Number.isInteger(daysBefore) || daysBefore < 0 || daysBefore > 14) throw bad(`${p.name}: days before must be 0 to 14.`);
    out[p.name] = { email, cutoff, daysBefore };
  }
  return out;
}
// the moment the order for a publish date must reach the paper
const deadline = (date, { cutoff, daysBefore }) => new Date(Date.parse(`${date}T${cutoff}:00+05:30`) - daysBefore * 864e5);
// a sent release counts until the ad is edited afterwards
const released = (b, paper, city, date) => (b.releases || []).some(r => !r.stale && r.paper === paper && r.city === city && r.dates.includes(date));

/* what needs doing: orders to send within a day (or late), and published dates still without a clipping */
function alerts(bookings, papers, now = Date.now()) {
  const release = [], clipping = [], cancel = [], today = istDay(now);
  for (const b of bookings) {
    // the paper has the order for an ad that is now rejected or refunded
    if (["REJECTED", "REFUNDED"].includes(b.status)) {
      const open = (b.releases || []).filter(r => !r.cancelled && r.dates.some(d => d >= today));
      if (open.length) cancel.push({ id: b.id, name: b.name, papers: [...new Set(open.map(r => r.paper))].join(", "), date: open.flatMap(r => r.dates).filter(d => d >= today).sort()[0] });
    }
    if (["PAID", "APPROVED", "PUBLISHED"].includes(b.status)) for (const { paper, city } of b.items) for (const date of b.dates) {
      if (released(b, paper, city, date)) continue;
      const due = deadline(date, paperSettings(papers, paper));
      if (+due - now > 864e5) continue;
      // a past date drops off once its clipping shows it ran, or after a week
      if (date < today && ((b.clippings || []).some(c => c.date === date) || date < istDay(now - 7 * 864e5))) continue;
      release.push({ id: b.id, name: b.name, paper, city, date, due: due.toISOString(), late: +due < now, approve: b.status === "PAID" });
    }
    if (["APPROVED", "PUBLISHED"].includes(b.status)) for (const date of b.dates)
      if (date <= today && !(b.clippings || []).some(c => c.date === date)) clipping.push({ id: b.id, name: b.name, date, papers: [...new Set(b.items.map(i => i.paper))].join(", ") });
  }
  return { cancel: cancel.sort((a, b) => a.date.localeCompare(b.date)), release: release.sort((a, b) => a.due.localeCompare(b.due)), clipping: clipping.sort((a, b) => a.date.localeCompare(b.date)) };
}

/* ---------- edit a booking (the amount never changes here) ---------- */
function editBooking(b, input, now = Date.now()) {
  if (!["QUOTE", "CREATED", "PAID", "APPROVED"].includes(b.status)) throw bad("This booking can no longer be edited.");
  const next = {};
  const take = (key, value) => { if (JSON.stringify(value) !== JSON.stringify(b[key] ?? "")) next[key] = value; };
  if (input.text != null) {
    const text = String(input.text).slice(0, 1200);
    if (b.type === "ct" && wordCount(text) < 3) throw bad("Ad text is too short.");
    if (b.type === "ct" && text !== b.text) { const problem = adRules(b.cat, text, [b.sub, b.child])[0]; if (problem) throw bad(problem); }
    if (b.type === "ct" && text !== b.text && tooLong(b.items, text)) throw bad(tooLong(b.items, text));
    take("text", text);
  }
  if (input.dates != null) {
    const dates = [...new Set((Array.isArray(input.dates) ? input.dates : String(input.dates).split(/[\s,]+/)).filter(Boolean))].sort();
    if (!dates.length || dates.length > 60) throw bad("Enter at least one publish date.");
    for (const d of dates) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) throw bad(`"${d}" is not a date. Use year-month-day, like 2026-12-04.`);
      if (!b.dates.includes(d) && d < istDay(now)) throw bad(`${d} is in the past.`);
    }
    for (const c of b.clippings || []) if (!dates.includes(c.date)) throw bad(`${c.date} already has a clipping, so it can't be removed.`);
    take("dates", dates);
  }
  if (input.phone != null) { const v = clean(input.phone, 10); if (!/^[6-9]\d{9}$/.test(v)) throw bad("Enter a 10-digit Indian mobile number."); take("phone", v); }
  if (input.email != null) { const v = clean(input.email, 200); if (!EMAIL.test(v)) throw bad("Enter a valid email address."); take("email", v); }
  if (input.name != null) { const v = clean(input.name, 100); if (v.length < 2) throw bad("Name is required."); take("name", v); }
  if (input.gstin != null) { const v = clean(input.gstin, 15).toUpperCase(); if (v && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) throw bad("This GSTIN format looks wrong."); take("gstin", v); }
  // an issued invoice names a buyer; that identity stays as billed
  if (b.paid_at && ("name" in next || "gstin" in next)) throw bad("The invoice is already issued, so the name and GSTIN can't change. Refund and book again if they are wrong.");
  if (!Object.keys(next).length) throw bad("Nothing was changed.");
  return next;
}
// what today's card would charge for the booking as it now stands, in paise; null if a paper is on request
const cardPrice = b => { if (b.parent || !b.dates?.length) return null; const q = quoteAll(b); // a second bill or an enquiry has no card price
  return !q || q.req ? null : Math.round(q.total * 100); };

/* ---------- move an ad to another category (the amount never changes here) ---------- */
function changeCategory(b, input) {
  if (!["QUOTE", "CREATED", "PAID", "APPROVED"].includes(b.status) || b.parent) throw bad("This booking's category can no longer be changed.");
  const cat = String(input.cat || ""); if (!CATS.includes(cat)) throw bad("Choose a category.");
  const sub = SUBCATS[cat] ? String(input.sub || "") : ""; if (SUBCATS[cat] && !SUBCATS[cat].includes(sub)) throw bad("Choose a sub-category.");
  const kids = CHILDCATS[cat + "|" + sub], child = kids ? String(input.child || "") : ""; if (kids && !kids.includes(child)) throw bad("Choose a sub-child category.");
  const areas = areasFor(cat, b.items), area = areas.length ? String(input.area || "") : ""; if (areas.length && !areas.includes(area)) throw bad("Choose the area of the property.");
  const next = { cat, sub, child, area };
  if (Object.keys(next).every(k => next[k] === (b[k] || ""))) throw bad("That is already the category.");
  return next;
}

/* ---------- staff accounts ---------- */
const USERNAME = /^[a-z0-9._-]{3,30}$/;
const hashPassword = (password, salt = crypto.randomBytes(16).toString("hex")) => ({ salt, hash: crypto.scryptSync(String(password), salt, 32).toString("hex") });
const passwordMatches = (password, user) => { const a = Buffer.from(hashPassword(password, user.salt).hash), b = Buffer.from(user.hash); return a.length === b.length && crypto.timingSafeEqual(a, b); };
function changeStaff(list, { action, username, name, password }) {
  const user = clean(username, 30).toLowerCase(), found = list.find(u => u.user === user);
  const strong = () => { if (String(password || "").length < 10 || String(password).length > 200) throw bad("Use a password of at least 10 characters."); return hashPassword(password); };
  if (action === "add") {
    if (!USERNAME.test(user) || user === "admin") throw bad("User name: 3 to 30 small letters, numbers, dot, dash or underscore, and not \"admin\".");
    if (found) throw bad("That user name is already used.");
    if (list.length >= 50) throw bad("Too many accounts.");
    return [...list, { user, name: clean(name, 60) || user, active: true, ...strong() }];
  }
  if (!found) throw bad("Account not found.");
  if (action === "password") return list.map(u => u === found ? { ...u, ...strong() } : u);
  if (action === "disable" || action === "enable") return list.map(u => u === found ? { ...u, active: action === "enable" } : u);
  throw bad("Unknown action.");
}
const publicStaff = list => list.map(({ user, name, active }) => ({ user, name, active }));

/* ---------- agency accounts (beta): agreed discount, credit limit, monthly statement ---------- */
const CREDIT = "Agency credit";
function changeAgency(list, input) {
  const id = clean(input.id, 20), found = list.find(a => a.id === id);
  if (id && !found) throw bad("Agency not found.");
  const a = { id: found?.id || "AG-" + crypto.randomBytes(3).toString("hex"), name: clean(input.name, 100), phone: clean(input.phone, 10), email: clean(input.email, 200), gstin: clean(input.gstin, 15).toUpperCase(),
    discount: Number(input.discount || 0), limit: Number(input.limit || 0), payments: found?.payments || [] };
  if (a.name.length < 2) throw bad("Enter the agency's name.");
  if (!/^[6-9]\d{9}$/.test(a.phone)) throw bad("Enter the agency's 10-digit mobile number.");
  if (a.email && !EMAIL.test(a.email)) throw bad("Enter a valid email address.");
  if (!(a.discount >= 0 && a.discount <= 50)) throw bad("Discount must be 0 to 50 percent.");
  if (!(a.limit >= 0 && a.limit <= 1e7)) throw bad("Enter a credit limit in rupees.");
  if (list.some(x => x.id !== a.id && x.phone === a.phone)) throw bad("Another agency already uses that mobile number.");
  return found ? list.map(x => x === found ? a : x) : [...list, a];
}
// billed on credit, minus what the agency has paid, in paise
const billed = (bookings, agency) => bookings.filter(b => b.agency === agency.id && b.paid_at && b.payment_method === CREDIT && !["REFUNDED", "REJECTED"].includes(b.status));
const outstanding = (bookings, agency) => billed(bookings, agency).reduce((n, b) => n + b.amount_paise, 0) - agency.payments.reduce((n, p) => n + p.paise, 0);
function statement(bookings, agency, month) {
  const inMonth = at => istDay(Date.parse(at)).startsWith(month);
  const lines = billed(bookings, agency).filter(b => inMonth(b.paid_at)).sort((a, b) => a.paid_at.localeCompare(b.paid_at))
    .map(b => ({ date: istDay(Date.parse(b.paid_at)), id: b.id, invoice: b.invoice_no, client: b.name, paise: b.amount_paise }));
  const payments = agency.payments.filter(p => inMonth(p.at));
  return { month, lines, payments, billed: lines.reduce((n, l) => n + l.paise, 0), paid: payments.reduce((n, p) => n + p.paise, 0), outstanding: outstanding(bookings, agency) };
}

/* ---------- monthly GST report ---------- */
function gstReport(bookings, month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw bad("Choose a month.");
  const rows = bookings.filter(b => b.paid_at && istDay(Date.parse(b.paid_at)).startsWith(month)).sort((a, b) => String(a.invoice_no).localeCompare(String(b.invoice_no)))
    .map(b => ({ invoice: b.invoice_no, date: istDay(Date.parse(b.paid_at)), id: b.id, name: b.name, gstin: b.gstin || "", kind: b.gstin ? "B2B" : "B2C", refunded: b.status === "REFUNDED", total: b.amount_paise, ...gstSplit(b.amount_paise, b.gstin) }));
  const sum = list => list.reduce((t, r) => { for (const k of ["taxable", "cgst", "sgst", "igst", "total"]) t[k] += r[k]; t.count++; return t; }, { count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
  const live = rows.filter(r => !r.refunded);
  return { month, rows, totals: sum(live), b2b: sum(live.filter(r => r.kind === "B2B")), b2c: sum(live.filter(r => r.kind === "B2C")), refunded: sum(rows.filter(r => r.refunded)) };
}

module.exports = { changeCategory, bad, istDay, paperSettings, checkPapers, deadline, released, alerts, editBooking, cardPrice, hashPassword, passwordMatches, changeStaff, publicStaff, CREDIT, changeAgency, outstanding, statement, gstReport };
