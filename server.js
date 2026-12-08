// Ads2AM server: static site + Razorpay payments. Node 18+, no dependencies.
// Run:  RAZORPAY_KEY_ID=rzp_test_xxx RAZORPAY_KEY_SECRET=xxx RAZORPAY_WEBHOOK_SECRET=xxx node server.js
// Without keys it runs in demo mode (bookings are saved, no money is taken).
// Uploads (documents, artwork) go to Google Cloud Storage when GCS_BUCKET and a service account are set:
//   GCS_BUCKET=ad2release-uploads GCS_CLIENT_EMAIL=...@....iam.gserviceaccount.com GCS_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n..."
//   (or GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json). Without them, uploads are saved to data/uploads.
// Gujarati typing uses Google Input Tools (no key). Whole-ad translation uses our own AI4Bharat IndicTrans2 server:
//   INDICTRANS_URL=http://127.0.0.1:5005   (see indictrans_server.py)
// Admin dashboard at /admin: ADMIN_PASSWORD=... (see admin.js). Invoices by email and WhatsApp: see notify.js.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const notify = require("./notify.js"), { admin, csv, session, validSession } = require("./admin.js"), ops = require("./ops.js");
const { store, files, SUPABASE, invoiceNo, markPaid } = require("./store.js");
const { P, offers, CATS, TYPES, PAGES, earliestDate, quoteAll, tooLong, wordCount, adRules, areasFor, REQUIRED_DOCS, SUBCATS, CHILDCATS, applyRates, applyCampaigns, applyBlocked, blockedOn, bookable, NO_BOOKING, cdSizeError, BOX_ONLY } = require("./site/pricing.js");
const CAMP = { list: [], blocked: [] }; // offers made in the admin panel
const RATES = { changes: {} }; // rate changes made in the admin panel; the same ones price orders here and pages in the browser

const PORT = +process.env.PORT || 3000;
const KEY_ID = process.env.RAZORPAY_KEY_ID || "", KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "", HOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "";
const LIVE = !!(KEY_ID && KEY_SECRET);
const RZP_API = process.env.RAZORPAY_API || "https://api.razorpay.com/v1"; // overridable only so tests can stand in for Razorpay
const SITE = path.join(__dirname, "site"), UPLOADS = path.join(__dirname, "data", "uploads");

/* ---------- uploads: signed Google Cloud Storage URLs (V4), browser uploads straight to the bucket ---------- */
const SA = (() => { try { return process.env.GOOGLE_APPLICATION_CREDENTIALS ? JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8")) : null; } catch { return null; } })();
const GCS = { bucket: process.env.GCS_BUCKET || "", email: process.env.GCS_CLIENT_EMAIL || SA?.client_email || "", key: (process.env.GCS_PRIVATE_KEY || SA?.private_key || "").replace(/\\n/g, "\n") };
const GCS_ON = !!(GCS.bucket && GCS.email && GCS.key);
const UPLOAD_TYPES = { "application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png" }, UPLOAD_MAX = 10 * 1024 * 1024;
const KEY_RE = /^uploads\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{16}\.(pdf|jpg|png)$/;
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
function gcsSignedUrl(method, object, contentType, ttl = 900) {
  const now = new Date(), stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, ""), day = stamp.slice(0, 8);
  const scope = `${day}/auto/storage/goog4_request`, host = "storage.googleapis.com";
  const resource = `/${GCS.bucket}/${object.split("/").map(enc).join("/")}`;
  const signed = contentType ? "content-type;host" : "host";
  const q = { "X-Goog-Algorithm": "GOOG4-RSA-SHA256", "X-Goog-Credential": `${GCS.email}/${scope}`, "X-Goog-Date": stamp, "X-Goog-Expires": String(ttl), "X-Goog-SignedHeaders": signed };
  const qs = Object.keys(q).sort().map(k => `${enc(k)}=${enc(q[k])}`).join("&");
  const headers = (contentType ? `content-type:${contentType}\n` : "") + `host:${host}\n`;
  const canonical = [method, resource, qs, headers, signed, "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["GOOG4-RSA-SHA256", stamp, scope, crypto.createHash("sha256").update(canonical).digest("hex")].join("\n");
  const sig = crypto.createSign("RSA-SHA256").update(toSign).sign(GCS.key, "hex");
  return `https://${host}${resource}?${qs}&X-Goog-Signature=${sig}`;
}
// an upload slot: random object name, fixed type and size limits; the browser PUTs the file to `url`
function uploadSlot({ type, size }) {
  if (!UPLOAD_TYPES[type]) throw Object.assign(new Error("Upload a PDF, JPG or PNG file."), { status: 400 });
  if (!(size > 0 && size <= UPLOAD_MAX)) throw Object.assign(new Error("File must be 10 MB or smaller."), { status: 400 });
  const key = `uploads/${new Date().toISOString().slice(0, 10)}/${crypto.randomBytes(8).toString("hex")}${UPLOAD_TYPES[type]}`;
  return { key, url: GCS_ON ? gcsSignedUrl("PUT", key, type) : "/api/upload/" + key, headers: { "content-type": type } };
}

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// Re-validate everything the browser sent; never trust its price.
function checkBooking(b) {
  const err = m => { throw Object.assign(new Error(m), { status: 400 }); };
  if (!b || typeof b !== "object") err("Invalid booking.");
  if (!TYPES[b.type]) err("Unknown ad format.");
  if (!CATS.includes(b.cat)) err("Unknown category.");
  if (SUBCATS[b.cat] && !SUBCATS[b.cat].includes(b.sub)) err("Choose a sub-category.");
  if (CHILDCATS[b.cat + "|" + b.sub] && !CHILDCATS[b.cat + "|" + b.sub].includes(b.child)) err("Choose a sub-child category.");
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) err("Choose at least one edition.");
  for (const it of b.items) { const p = P.find(x => x.name === it?.paper); if (!p || !p.cities.includes(it.city)) err("Unknown newspaper or edition."); if (!bookable(it.paper)) err(`We do not take bookings for ${it.paper}.`); }
  if (new Set(b.items.map(i => i.paper + "|" + i.city)).size !== b.items.length) err("The same edition is chosen twice.");
  const gstin = String(b.gstin || "").trim().toUpperCase();
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) err("This GSTIN format looks wrong.");
  const areas = areasFor(b.cat, b.items);
  if (areas.length && !areas.includes(b.area)) err("Choose the area of the property.");
  const min = earliestDate();
  if (!Array.isArray(b.dates) || !b.dates.length || b.dates.length > 60) err("Pick at least one date.");
  for (const d of b.dates) if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < min) err("A selected date is past the booking cutoff.");
  for (const it of b.items) for (const d of b.dates) { const x = blockedOn(it.paper, d); if (x) err(`${it.paper} does not publish on ${d}${x.note ? " (" + x.note + ")" : ""}. Choose another date.`); }
  const text = String(b.text || "").slice(0, 1200);
  if (BOX_ONLY.includes(b.cat) && b.type === "ct") err(b.cat + " ads are booked as classified display, with a size.");
  if (b.type === "ct" && wordCount(text) < 3) err("Ad text is too short.");
  if (b.type === "ct" && tooLong(b.items, text)) err(tooLong(b.items, text));
  if (b.type === "ct") { const bad = adRules(b.cat, text, [b.sub, b.child]); if (bad.length) err(bad[0]); } // same wording rules as the form
  if (REQUIRED_DOCS[b.cat] && !KEY_RE.test(b.docKey || "")) err(`${REQUIRED_DOCS[b.cat]} is required for this notice. Upload it again.`);
  const w = +b.w, h = +b.h;
  if (b.type !== "ct" && !(w >= 2 && w <= 33 && h >= 2 && h <= 52)) err("Invalid ad size.");
  { const m = cdSizeError(b.type, b.items, b.cat, w, h); if (m) err(m); }
  if (String(b.name || "").trim().length < 2) err("Name is required.");
  if (!/^[6-9]\d{9}$/.test(b.phone)) err("Invalid mobile number.");
  if (b.whatsapp && !/^[6-9]\d{9}$/.test(b.whatsapp)) err("Invalid WhatsApp number.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) err("Invalid email.");
  const clean = { area: areas.length ? b.area : "", type: b.type, cat: b.cat, sub: SUBCATS[b.cat] ? b.sub : "", child: (CHILDCATS[b.cat + "|" + b.sub] || []).includes(b.child) ? b.child : "", items: b.items.map(({ paper, city }) => ({ paper, city })), dates: [...new Set(b.dates)].sort(), text,
    enh: (Array.isArray(b.enh) ? b.enh : []).filter(x => ["bold", "tick", "bg", "web", "border"].includes(x) && b.items.some(i => offers(i.paper, x))), w, h, color: !!b.color, page: PAGES[b.page] ? b.page : "inside", file: String(b.file || "").slice(0, 200), doc: String(b.doc || "").slice(0, 200),
    fileKey: KEY_RE.test(b.fileKey || "") ? b.fileKey : "", docKey: KEY_RE.test(b.docKey || "") ? b.docKey : "",
    name: String(b.name).trim().slice(0, 100), phone: b.phone, whatsapp: b.whatsapp && b.whatsapp !== b.phone ? String(b.whatsapp) : "", email: String(b.email).slice(0, 200), gstin,
    coupon: b.coupon?.code ? { code: String(b.coupon.code), pct: +b.coupon.pct || 0, flat: +b.coupon.flat || 0 } : undefined }; // only ever set by the server, from a coupon it checked
  const q = quoteAll(clean);
  clean.offer = q.deals.join(", "); // which offer priced this booking, if any
  if (q.req) delete clean.coupon; // nothing is charged on a quote request, so a coupon can't be used up by it
  else if (Math.round(q.total * 100) < 100) err("This order is too small to charge online. Please contact us.");
  // editions without a published rate turn the whole order into a quote request; nothing is charged
  return { ...clean, quote: q.req, amount_paise: q.req ? 0 : Math.round(q.total * 100) };
}

async function rzp(pathname, body, method = "POST") {
  const r = await fetch(RZP_API + pathname, {
    method, headers: { "content-type": "application/json", authorization: "Basic " + Buffer.from(KEY_ID + ":" + KEY_SECRET).toString("base64") },
    body: method === "GET" ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j?.error?.description || "Payment gateway error."), { status: 502 });
  return j;
}

// signs invoice and clipping links; on a hosted setup set INVOICE_SECRET, otherwise it is generated once and kept with the data
const SECRET = process.env.INVOICE_SECRET || (() => {
  if (SUPABASE) throw new Error("Set INVOICE_SECRET (a long random string) when using Supabase.");
  if (process.env.VERCEL) return crypto.randomBytes(32).toString("hex"); // read-only disk; without a database nothing is signed anyway
  const f = path.join(__dirname, "data", "secret"); try { return fs.readFileSync(f, "utf8"); } catch { const s = crypto.randomBytes(32).toString("hex"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s, { mode: 0o600 }); return s; } })();
// sends the invoice and records the outcome without undoing newer changes
async function deliver(id) {
  const b = await store.get(id); if (!b?.paid_at) return null;
  const result = await notify.send(b, SECRET); await store.modify(id, x => { x.notify = result; }); return result;
}
// the one place a booking becomes paid: saves it, then sends the invoice once
async function paid(id, paymentId, via, patch) {
  const r = await store.pay(id, paymentId, via, patch); if (!r) return null;
  if (!r.fresh) return r.booking;
  // a paid difference bill is billing only: nothing to review or release
  if (r.booking.parent && !r.booking.reject_reason) r.booking = await store.modify(id, b => { b.status = "EXTRA"; });
  // the desk had already rejected it: keep the money on record, but it stays rejected and needs a refund
  // ponytail: a second write after the payment transaction, so no database function change is needed
  const late = !!r.booking.reject_reason;
  const booking = late ? await store.modify(id, b => { b.status = "REJECTED"; b.late_payment = true; b.history = [...(b.history || []), { at: new Date().toISOString(), action: "payment after rejection", status: "REJECTED", by: "system" }]; }) : r.booking;
  if (booking.coupon) { // a coupon used beyond its limits: keep the sale, tell the desk
    const flag = ops.couponAbuse(await store.getSetting("coupons") || [], await store.all(), booking).trim();
    if (flag) await store.modify(id, b => { b.coupon_flag = flag; }).catch(e => console.error("coupon flag:", id, e.message));
  }
  await deliver(id).catch(e => console.error("invoice:", id, e.message));
  if (late && booking.email) await notify.sendRejected(booking).catch(e => console.error("reject mail:", e.message));
  return booking;
}
const newId = () => String(crypto.randomInt(10000, 100000));

/* ---------- Gujarati: Google transliteration (typing) and IndicTrans2 (whole ad) ---------- */
const tcache = new Map(); // ponytail: in-memory cache of word suggestions; fine for one process
const TL_LANGS = ["gu", "hi", "mr"];
const SPELL = { gu: { ahmedabad: "અમદાવાદ", male: "મેલ", female: "ફીમેલ" }, hi: { makan: "मकान" } }; // add words here when customers report them
// our spelling goes first, on fresh and cached answers alike
function corrected(lang, w, options) { const fix = SPELL[lang]?.[w.toLowerCase()]; return fix ? [fix, ...options.filter(o => o !== fix)].slice(0, 5) : options; }
async function transliterate({ word, lang = "gu" }) {
  if (!TL_LANGS.includes(lang)) throw Object.assign(new Error("Unsupported language."), { status: 400 });
  const w = String(word || "").trim();
  if (!/^[A-Za-z]{1,40}$/.test(w)) throw Object.assign(new Error("Send one English-letter word."), { status: 400 });
  const ck = lang + ":" + w; if (tcache.has(ck)) return { word: w, options: corrected(lang, w, tcache.get(ck)) };
  const r = await fetch(`https://inputtools.google.com/request?text=${encodeURIComponent(w)}&itc=${lang}-t-i0-und&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=Ads2AM`, { signal: AbortSignal.timeout(4000) });
  const j = await r.json();
  const options = j[0] === "SUCCESS" && j[1]?.[0]?.[1] ? j[1][0][1].slice(0, 5) : [];
  if (tcache.size > 5000) tcache.clear(); tcache.set(ck, options);
  return { word: w, options: corrected(lang, w, options) };
}
// whole-ad translation by the self-hosted model
const INDICTRANS_URL = process.env.INDICTRANS_URL || "";
// every run of digits, with Gujarati and Devanagari digits read as 0-9
const numbers = s => (s.replace(/[\u0AE6-\u0AEF\u0966-\u096F]/g, c => String((c.charCodeAt(0) - 6) % 16)).replace(/(\d),(?=\d)/g, "$1").match(/\d+/g) || []).sort().join(" ");
async function translate({ text, lang = "gu" }) {
  if (!TL_LANGS.includes(lang)) throw Object.assign(new Error("Unsupported language."), { status: 400 });
  if (!INDICTRANS_URL) throw Object.assign(new Error("Translation isn't set up yet. Type in your language, or our desk translates it for free."), { status: 503 });
  const q = String(text || "").slice(0, 1200).trim();
  if (!q) throw Object.assign(new Error("Write the ad in English first."), { status: 400 });
  try {
    const r = await fetch(INDICTRANS_URL + "/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: q, lang }), signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const out = (await r.json()).text;
    if (!out) throw new Error("empty reply");
    if (numbers(out) !== numbers(q)) throw new Error("numbers changed in translation");
    return { text: out, by: "IndicTrans2" };
  } catch (e) {
    console.error("translate:", e.message);
    throw Object.assign(new Error("Translation failed. Please try again."), { status: 502 });
  }
}

// path only, so it works on whatever address the customer is using
const invoiceUrl = b => `/invoice/${b.id}?t=${notify.token(b.id, SECRET)}`;

// a display ad enquiry: no price, the desk calls back. It shows in the admin panel as a quote request.
function checkEnquiry(b) {
  const err = m => { throw Object.assign(new Error(m), { status: 400 }); };
  const name = String(b?.name || "").trim().slice(0, 100), p = P.find(x => x.name === b?.paper);
  if (name.length < 2) err("Name is required.");
  if (!/^[6-9]\d{9}$/.test(b.phone)) err("Invalid mobile number.");
  if (!p || !p.cities.includes(b.city)) err("Unknown newspaper or edition.");
  if (b.whatsapp && !/^[6-9]\d{9}$/.test(b.whatsapp)) err("Invalid WhatsApp number.");
  if (p && !bookable(p.name)) err(`We do not take bookings for ${p.name}.`);
  return { type: "da", cat: "Business", sub: "", child: "", items: [{ paper: p.name, city: b.city }], dates: [], text: String(b.text || "").slice(0, 700), enh: [], name, phone: b.phone, whatsapp: b.whatsapp && b.whatsapp !== b.phone ? String(b.whatsapp) : "", email: "", gstin: "", quote: true, amount_paise: 0, status: "QUOTE" };
}

// Email code before payment, on only when email is set up. The token is signed, so nothing is stored.
// ponytail: send and guess counts are per server instance; move them into the database if abused
const otpSends = new Map(), otpTries = new Map();
const otpSign = (email, exp, code) => hmac(SECRET, `otp|${email.toLowerCase()}|${exp}|${code}`);
function checkOtp(email, code, token, now = Date.now()) {
  const [exp, sig] = String(token || "").split(".");
  const tries = (otpTries.get(sig) || 0) + 1; otpTries.set(sig, tries);
  if (!(+exp > now) || tries > 5) throw Object.assign(new Error("Your email code has expired. Send a new one."), { status: 400 });
  if (!safeEq(otpSign(email, exp, String(code || "").trim()), sig || "")) throw Object.assign(new Error("Wrong email code. Check the email and try again."), { status: 400 });
  otpTries.set(sig, tries - 1); // a right code doesn't use up a guess
}

const couponMiss = new Map(); // ponytail: per server instance; the general per-minute limit still applies everywhere
const routes = {
  "POST /api/otp": async ({ email }) => {
    if (!notify.emailOn()) return { off: true };
    email = String(email || "").trim().slice(0, 200);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error("Invalid email."), { status: 400 });
    const key = email.toLowerCase(), now = Date.now(), recent = (otpSends.get(key) || []).filter(t => now - t < 10 * 60e3);
    if (recent.length >= 3) throw Object.assign(new Error("Too many codes sent. Wait 10 minutes and try again."), { status: 429 });
    otpSends.set(key, [...recent, now]);
    const code = String(crypto.randomInt(1e6)).padStart(6, "0"), exp = now + 30 * 60e3;
    await notify.sendCode(email, code);
    return { token: `${exp}.${otpSign(email, exp, code)}` };
  },
  "POST /api/enquiry": async body => {
    const booking = { ...checkEnquiry(body), created_at: new Date().toISOString() };
    let tries = 0; do { if (++tries > 20) throw new Error("No free booking ID."); booking.id = newId(); } while (!(await store.insert(booking)));
    return { booking_id: booking.id };
  },
  "POST /api/transliterate": transliterate,
  "POST /api/translate": translate,
  "POST /api/features": async () => ({ translate: !!INDICTRANS_URL, otp: notify.emailOn() }), // the page hides what isn't set up
  "POST /api/upload-url": async body => {
    const slot = uploadSlot(body || {});
    return files ? { ...slot, url: await files.uploadUrl(slot.key) } : slot;
  },
  "POST /api/coupon": async ({ code, phone, email }) => ({ ok: true, ...ops.findCoupon(await store.getSetting("coupons") || [], code, await store.all(), { phone, email }) }),
  "POST /api/order": async body => {
    const cp = body.coupon?.code ? ops.findCoupon(await store.getSetting("coupons") || [], body.coupon.code, await store.all(), { phone: body.phone, email: body.email }) : null;
    const checked = checkBooking({ ...body, coupon: cp });
    if (!checked.quote && !LIVE && process.env.VERCEL && !process.env.ALLOW_DEMO) throw Object.assign(new Error("Online payment isn't set up yet. Please contact us to book."), { status: 503 });
    if (notify.emailOn()) checkOtp(checked.email, body.otp, body.otpToken);
    const booking = { ...checked, status: checked.quote ? "QUOTE" : "CREATED", created_at: new Date().toISOString() };
    let tries = 0; do { if (++tries > 20) throw new Error("No free booking ID."); booking.id = newId(); } while (!(await store.insert(booking)));
    const id = booking.id;
    if (booking.quote) return { quote: true, booking_id: id };
    if (!LIVE) { const b = await paid(id, "demo", "demo"); return { demo: true, booking_id: id, amount: booking.amount_paise, invoice_url: invoiceUrl(b) }; }
    const order = await rzp("/orders", { amount: booking.amount_paise, currency: "INR", receipt: id, notes: { booking_id: id } });
    await store.modify(id, b => { b.razorpay_order_id = order.id; });
    return { key_id: KEY_ID, order_id: order.id, amount: order.amount, booking_id: id, prefill: { name: booking.name, email: booking.email, contact: booking.phone } };
  },
  "POST /api/verify": async ({ booking_id, razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
    const found = await store.get(String(booking_id));
    if (!LIVE || !found?.razorpay_order_id || found.razorpay_order_id !== razorpay_order_id) throw Object.assign(new Error("Booking not found."), { status: 404 });
    if (!safeEq(hmac(KEY_SECRET, razorpay_order_id + "|" + razorpay_payment_id), razorpay_signature)) throw Object.assign(new Error("Payment signature mismatch."), { status: 400 });
    const b = await paid(found.id, razorpay_payment_id, "checkout");
    return { ok: true, booking_id: found.id, invoice_url: invoiceUrl(b) };
  },
};

async function webhook(raw, sig) {
  if (!HOOK_SECRET || !safeEq(hmac(HOOK_SECRET, raw), sig || "")) return 400;
  const ev = JSON.parse(raw), pay = ev?.payload?.payment?.entity;
  if (ev.event === "payment.captured" || ev.event === "order.paid" || ev.event === "payment_link.paid") {
    const id = pay?.notes?.booking_id || ev.payload?.payment_link?.entity?.notes?.booking_id || (await store.findByOrder(pay?.order_id))?.id;
    const found = id && await store.get(String(id));
    if (found && pay?.amount != null && pay.amount < found.amount_paise) console.error("webhook: payment smaller than the booking, not marked paid", id, pay.amount, found.amount_paise);
    else if (id) await paid(String(id), pay.id, "webhook");
  }
  return 200;
}

const TYPES_MIME = { ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon" };
const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };

// behind Vercel or our Caddy the socket address is the proxy; both set x-forwarded-for themselves
const clientIp = req => ((process.env.TRUST_PROXY || process.env.VERCEL) && String(req.headers["x-forwarded-for"] || "").split(",").pop().trim()) || req.socket.remoteAddress;
// ponytail: in-memory per-address limit, resets each minute; use the proxy or a CDN if abuse gets serious
const hits = new Map(); let windowStart = 0;
function limited(ip, now = Date.now()) {
  if (now - windowStart >= 60e3) { hits.clear(); windowStart = now; }
  const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); return n > 300; // typing sends a request per word
}

// where an uploaded file can be fetched from, when it isn't on this computer
const remoteUrl = files ? k => files.downloadUrl(k) : GCS_ON ? k => gcsSignedUrl("GET", k, "", 300) : null;
// the exact text sent (a chunk boundary must not split Gujarati or break the webhook signature); null if too large
async function rawBody(req, max) { req.setEncoding("utf8"); let raw = ""; for await (const c of req) { raw += c; if (raw.length > max) return null; } return raw; }

let reloadSettings = () => {};
const handle = async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/pricing.js" || url.pathname === "/api/order") await reloadSettings();
  // Razorpay's webhook is exempt: it is signature-checked and must never be dropped
  if (url.pathname.startsWith("/api/") && url.pathname !== "/api/razorpay/webhook" && limited(clientIp(req))) return send(res, 429, { error: "Too many requests. Wait a minute and try again." });
  if (url.pathname === "/admin" || url.pathname.startsWith("/api/admin/")) return admin(req, res, url, { reload: f => reloadSettings(f), store, send, secret: SECRET, clientIp, deliver, paid, uploads: UPLOADS, KEY_RE, remoteUrl, body: rawBody, rates: RATES, gateway: LIVE ? rzp : null });
  if (req.method === "GET" && url.pathname.startsWith("/invoice/")) {
    const b = await store.get(url.pathname.slice(9));
    if (!b?.paid_at || !safeEq(notify.token(b.id, SECRET), url.searchParams.get("t") || "")) return send(res, 404, { error: "Not found" });
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" }); return res.end(notify.invoiceHTML(b));
  }
  if (req.method === "GET" && url.pathname.startsWith("/clipping/")) {
    const [id, n] = url.pathname.slice(10).split("/"), c = /^\d{1,3}$/.test(n) ? (await store.get(id))?.clippings?.[n] : null;
    if (!c || !safeEq(notify.token(`${id}/clip/${+n}`, SECRET), url.searchParams.get("t") || "")) return send(res, 404, { error: "Not found" });
    if (remoteUrl) { const to = await remoteUrl(c.key); if (!to) return send(res, 404, { error: "Not found" }); res.writeHead(302, { location: to, "cache-control": "no-store" }); return res.end(); }
    const file = path.join(UPLOADS, c.key.slice(8)); if (!fs.existsSync(file)) return send(res, 404, { error: "Not found" });
    res.writeHead(200, { "content-type": Object.keys(UPLOAD_TYPES).find(t => file.endsWith(UPLOAD_TYPES[t])), "x-content-type-options": "nosniff", "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" }); return res.end(fs.readFileSync(file));
  }
  if (req.method === "GET" && url.pathname.startsWith("/api/booking/")) {
    const b = await store.get(decodeURIComponent(url.pathname.slice(13)).toUpperCase());
    const em = (url.searchParams.get("email") || "").toLowerCase();
    // booking IDs are short, so the booker's email must match or it looks like the booking doesn't exist
    return b && em && String(b.email).toLowerCase() === em ? send(res, 200, { id: b.id, status: b.status, items: b.items, dates: b.dates, total: b.amount_paise / 100, reason: b.status === "REJECTED" ? b.reject_reason || "" : "", ad: { type: b.type, cat: b.cat, sub: b.sub, child: b.child, text: b.text, enh: b.enh, w: b.w, h: b.h, color: b.color, page: b.page }, invoice_url: b.paid_at ? invoiceUrl(b) : "", clippings: (b.clippings || []).map((c, n) => ({ date: c.date, url: notify.clipPath(b, n, SECRET) })) }) : send(res, 404, { error: "Not found" });
  }
  if (req.method === "PUT" && url.pathname.startsWith("/api/upload/")) {
    const key = url.pathname.slice(12);
    if (remoteUrl || !KEY_RE.test(key)) return send(res, 404, { error: "Not found" });
    const chunks = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > UPLOAD_MAX) return send(res, 413, { error: "File must be 10 MB or smaller." }); chunks.push(c); }
    const dest = path.join(UPLOADS, key.slice(8)); fs.mkdirSync(path.dirname(dest), { recursive: true }); if (fs.existsSync(dest)) return send(res, 409, { error: "This file was already uploaded." });
    fs.writeFileSync(dest, Buffer.concat(chunks), { flag: "wx" });
    res.writeHead(200); return res.end();
  }
  if (req.method === "POST") {
    const raw = await rawBody(req, 1e6); if (raw === null) return send(res, 413, { error: "Too large" });
    if (url.pathname === "/api/razorpay/webhook") { res.writeHead(await webhook(raw, req.headers["x-razorpay-signature"])); return res.end(); }
    const fn = routes["POST " + url.pathname]; if (!fn) return send(res, 404, { error: "Not found" });
    let input; try { input = JSON.parse(raw || "{}"); } catch {}
    if (!input || typeof input !== "object") return send(res, 400, { error: "Invalid request." });
    const ip = clientIp(req), miss = (couponMiss.get(ip) || []).filter(t => Date.now() - t < 600e3);
    if (url.pathname === "/api/coupon" && miss.length >= 10) return send(res, 429, { error: "Too many wrong codes. Try again in 10 minutes." });
    try { return send(res, 200, await fn(input)); }
    catch (e) { if (url.pathname === "/api/coupon" && e.status === 400) couponMiss.set(ip, [...miss, Date.now()]); return send(res, e.status || 500, { error: e.status ? e.message : "Server error." }); }
  }
  // one address for search engines; POSTs (payment webhook) are handled above and never redirected
  if (req.headers.host === "www.ads2am.com" && !/^\/(favicon[\w.-]*|apple-touch-icon\.png)(\?|$)/.test(req.url)) { res.writeHead(301, { location: "https://ads2am.com" + req.url }); return res.end(); }
  // static files, confined to /site
  const file = path.normalize(path.join(SITE, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
  if (!file.startsWith(SITE + path.sep)) { res.writeHead(403); return res.end(); }
  // dot files and temporary browser profiles (cdp-*) are never public
  if (path.relative(SITE, file).split(path.sep).some(p => p.startsWith(".") || p.startsWith("cdp-"))) { res.writeHead(404); return res.end("Not found"); }
  const go = to => { res.writeHead(301, { location: to + url.search }); res.end(); };
  if (url.pathname === "/index.html") return go("/");
  fs.readFile(file, (err, buf) => {
    if (err) { // /about -> /about.html, /newspaper/city/surat/ -> its index.html. The target is built from the path inside /site, so it can't leave this site.
      const found = [file.replace(/[\\/]+$/, "") + ".html", path.join(file, "index.html")].find(f => fs.existsSync(f));
      if (found) return go("/" + path.relative(SITE, found).split(path.sep).join("/"));
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" }); return res.end(NOT_FOUND); }
    const isPricing = file === path.join(SITE, "pricing.js"), now = Date.now();
    if (isPricing) buf = Buffer.concat([buf, Buffer.from(`\napplyRates(${JSON.stringify(RATES.changes)});\napplyCampaigns(${JSON.stringify(CAMP.list.filter(c => c.on !== false && Date.parse(c.to) > now).map(({ name, pct, from, to, papers }) => ({ name, pct, from, to, papers })))});\napplyBlocked(${JSON.stringify(CAMP.blocked.map(({ paper, from, to, note }) => ({ paper, from, to, note })))});\n`)]);
    res.writeHead(200, { "content-type": TYPES_MIME[path.extname(file)] || "application/octet-stream", ...(isPricing ? { "cache-control": "no-cache" } : /\.(png|jpg|svg|ico|webp)$/.test(file) ? { "cache-control": "public, max-age=86400" } : file.endsWith(".html") ? { "cache-control": "public, max-age=0, s-maxage=300" } : {}) }); res.end(buf);
  });
};
// one bad request (malformed URL, odd payload) must not take the server down
const NOT_FOUND = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | Ads2AM</title><body style="font:17px/1.6 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem"><h1>Page not found</h1><p><a href="/">Home</a></p><p><a href="/newspaper-classified/rates-offer.html">Classified ad rates</a></p><p><a href="/contact.html">Contact us</a></p>';
const SECURITY_HEADERS = { "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin", "permissions-policy": "camera=(), microphone=(), geolocation=()", "strict-transport-security": "max-age=63072000; includeSubDomains", "content-security-policy": "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; upgrade-insecure-requests" }; // ponytail: CSP without script-src (inline scripts + Razorpay); tighten with nonces later
const serve = (req, res) => { for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  return handle(req, res).catch(e => { console.error(req.method, req.url, e.message); if (!res.headersSent) res.writeHead(400); res.end(); }); };
const server = http.createServer(serve);

if (process.argv[2] === "--check") {
  const assert = require("node:assert");
  const d = new Date(); d.setDate(d.getDate() + 5); const day = d.toISOString().slice(0, 10);
  const b = checkBooking({ area: "Bopal", type: "ct", cat: "Property", sub: "For rent", child: "Flat", items: [{ paper: "Sandesh", city: "Ahmedabad" }], dates: [day], text: "FOR RENT flat in Bopal near BRTS call 9825041736 w w w", name: "Test User", phone: "9876543210", email: "a@b.in" });
  assert.equal(b.amount_paise, 31500, "server price must match the page (12 words × ₹25 + 5% GST)");
  for (const city of ["Bhavnagar", "Bhuj"]) assert.equal(quoteAll({ type: "ct", cat: "Property", items: [{ paper: "Gujarat Samachar", city }], dates: [day], text: "Flat for rent" }).sub, 150, "GS " + city + " bills at least 25 words x Rs 6");
  const q1 = checkEnquiry({ name: "Test", phone: "9825000000", paper: "Gujarat Samachar", city: "Ahmedabad", amount_paise: 99 });
  assert.ok(q1.status === "QUOTE" && q1.amount_paise === 0, "an enquiry is never charged");
  assert.throws(() => checkEnquiry({ name: "Test", phone: "1", paper: "Sandesh", city: "Ahmedabad" }), /mobile/);
  assert.equal(checkBooking({ ...b, whatsapp: "9000000002" }).whatsapp, "9000000002");
  { const cd = (paper, w, h) => () => checkBooking({ ...b, type: "cd", cat: "Travel", sub: "Taxi and car rental", child: "", area: "", items: [{ paper, city: "Ahmedabad" }], w, h, text: "", file: "x" });
    assert.throws(cd("Gujarat Samachar", 3, 3), /fixed at 4/, "Gujarat Samachar width is fixed at 4"); assert.throws(cd("Gujarat Samachar", 4, 2), /3 to 52/, "Gujarat Samachar minimum height is 3");
    assert.throws(cd("Sandesh", 3, 4), /5 to 52/, "Sandesh minimum height is 5"); { applyRates({ "Sandesh|cdSize.minH": 6 }); assert.throws(cd("Sandesh", 3, 5), /6 to 52/, "the admin can change the minimum height"); applyRates({}); assert.doesNotThrow(cd("Sandesh", 3, 5), "back to the card minimum"); }
    { const ob = (type, w, h) => () => checkBooking({ ...b, type, cat: "Obituary", sub: "Besnu (prayer meeting)", child: "", area: "", items: [{ paper: "Gujarat Samachar", city: "Ahmedabad" }], w, h, text: "x", file: "x" });
      assert.throws(ob("ct", 8, 5), /classified display/, "obituary is not booked as plain text"); assert.throws(ob("cd", 7, 5), /fixed size of 8 × 5/, "obituary below the package size is refused"); assert.throws(ob("cd", 8, 4), /fixed size of 8 × 5/, "obituary below the package height is refused"); }
    assert.throws(cd("Divya Bhaskar", 4, 6), /fixed at 3/, "Divya Bhaskar width is fixed at 3"); assert.throws(cd("Times of India", 3, 4), /5 to 52/, "Times of India minimum height is 5"); }
  const exp = Date.now() + 60e3, tok = `${exp}.${otpSign("A@b.in", exp, "123456")}`;
  checkOtp("a@b.in", "123456", tok);
  assert.throws(() => checkOtp("a@b.in", "000000", tok), /Wrong/);
  assert.throws(() => checkOtp("x@b.in", "123456", tok), /Wrong/);
  assert.throws(() => checkOtp("a@b.in", "123456", tok, exp + 1), /expired/);
  assert.throws(() => checkBooking({ ...b, whatsapp: "12" }), /WhatsApp/);
  assert.throws(() => checkBooking({ ...b, items: [b.items[0], b.items[0]] }), /twice/);
  assert.throws(() => checkBooking({ ...b, gstin: "27junk" }), /GSTIN/);
  assert.throws(() => checkBooking({ ...b, area: "" }), /area/);
  for (const x of ["bold", "tick", "bg", "web", "border"]) checkBooking({ ...b, enh: [x] }); // extras once crashed every booking
  assert.deepEqual(checkBooking({ ...b, enh: ["bold", "junk"] }).enh, ["bold"]);
  const ops = require("./ops.js"), credit = { id: "A", agency: "G", paid_at: "x", payment_method: ops.CREDIT, amount_paise: 500, releases: [{ paper: "Sandesh", dates: [day] }] };
  assert.equal(ops.outstanding([{ ...credit, status: "REJECTED" }], { id: "G", payments: [] }), 0, "a rejected ad is not owed");
  assert.equal(ops.alerts([{ ...credit, status: "REJECTED" }], {}).cancel.length, 1, "the paper must be told to cancel");
  assert.deepEqual(ops.changeCategory({ ...b, status: "PAID" }, { cat: "Sale", sub: "Furniture" }), { cat: "Sale", sub: "Furniture", child: "", area: "" });
  assert.throws(() => ops.changeCategory({ ...b, status: "PUBLISHED" }, { cat: "Sale", sub: "Furniture" }), /no longer/);
  assert.throws(() => ops.changeCategory({ ...b, status: "PAID" }, { cat: "Sale" }), /sub-category/);
  const body = JSON.stringify({ event: "payment_link.paid", payload: {} });
  webhook(body, "bad signature").then(code => assert.equal(code, 400, "an unsigned payment notice is refused"));
  for (const paper of NO_BOOKING) { const city = require("./site/pricing.js").P.find(p => p.name === paper).cities[0];
    assert.throws(() => checkBooking({ ...b, items: [{ paper, city }] }), /do not take/); assert.throws(() => checkEnquiry({ name: "Test", phone: "9000000001", paper, city }), /do not take/); }
  const ng = { ...b, items: [{ paper: "Navgujarat Samay", city: "Ahmedabad" }] };
  assert.equal(checkBooking(ng).amount_paise, 31500, "Navgujarat Samay: 12 words × ₹25 + 5% GST");
  const r = checkBooking({ ...ng, type: "cd", w: 4, h: 5 });
  assert.ok(r.quote && r.amount_paise === 0, "no rate card = quote request, not a charge");
  assert.throws(() => checkBooking({ ...b, items: [{ paper: "Sandesh", city: "Nowhere" }] }), /edition/);
  assert.ok(safeEq(hmac("s", "o|p"), hmac("s", "o|p")) && !safeEq(hmac("s", "o|p"), hmac("s", "o|x")));
  assert.throws(() => uploadSlot({ type: "text/html", size: 10 }), /PDF/);
  assert.throws(() => uploadSlot({ type: "application/pdf", size: 11e6 }), /10 MB/);
  assert.ok(KEY_RE.test(uploadSlot({ type: "application/pdf", size: 1000 }).key));
  { const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    Object.assign(GCS, { bucket: "b", email: "x@y.iam.gserviceaccount.com", key: privateKey.export({ type: "pkcs8", format: "pem" }) });
    const u = new URL(gcsSignedUrl("PUT", "uploads/2026-01-01/abcdef0123456789.pdf", "application/pdf"));
    assert.ok(u.host === "storage.googleapis.com" && u.searchParams.get("X-Goog-SignedHeaders") === "content-type;host" && /^[0-9a-f]{512}$/.test(u.searchParams.get("X-Goog-Signature")), "V4 signed URL"); }
  assert.equal(numbers("call ૯૮૨૫૦ 2 BHK, 1,200"), numbers("2 BHK 1200 call 98250"));
  assert.notEqual(numbers("call 9825041736"), numbers("call 9825041737"));
  assert.deepEqual(notify.gstSplit(31500, "", "24ABCDE1234F1Z5"), { taxable: 30000, cgst: 750, sgst: 750, igst: 0 });
  assert.deepEqual(notify.gstSplit(31500, "27ABCDE1234F1Z5", "24ABCDE1234F1Z5"), { taxable: 30000, cgst: 0, sgst: 0, igst: 1500 });
  assert.equal(invoiceNo({ a: { invoice_no: "Ads2AM/26-27/007" } }, new Date("2027-03-31T10:00:00Z")), "Ads2AM/26-27/008");
  assert.equal(invoiceNo({ a: { invoice_no: "A2R/26-27/0007" } }, new Date("2027-03-31T10:00:00Z")), "Ads2AM/26-27/001", "the new series starts at 001");
  assert.equal(invoiceNo({ a: { invoice_no: "Ads2AM/26-27/007" } }, new Date("2027-04-01T10:00:00Z")), "Ads2AM/27-28/001");
  assert.ok(csv([{ ...b, id: "X", status: "PAID", created_at: "x", name: "=HYPERLINK(1)" }]).includes(`"'=HYPERLINK(1)"`), "no spreadsheet formulas from customer text");
  { const later = { Y: { status: "PUBLISHED", paid_at: "x" } }; markPaid(later, "Y", "pay_9", "webhook"); assert.equal(later.Y.status, "PUBLISHED", "replay must not undo publishing"); }
  assert.ok(notify.invoiceHTML({ ...b, id: "Y", invoice_no: "2", paid_at: new Date().toISOString(), dates: [], parent: "A2R-1", parent_invoice: "1", reason: "more words" }).includes("Supplementary invoice"), "second bill names the first");
  { const bill = notify.invoiceHTML({ ...b, id: "X", invoice_no: "1", paid_at: new Date().toISOString() });
    assert.ok(bill.includes("/logo-paper.png") && !bill.includes("letterhead") && bill.includes("A &amp; M Associates (") && !/Mahesh/i.test(bill), "bill carries the website logo, website in the brackets"); }
  assert.equal(notify.invoiceHTML({ ...b, id: "X", invoice_no: "1", paid_at: new Date().toISOString() }).includes("HSN/SAC 998363"), !!process.env.SELLER_GSTIN, "SAC code on tax invoices only");
  assert.ok(!notify.invoiceHTML({ ...b, id: "X", invoice_no: "1", paid_at: new Date().toISOString(), name: "<script>" }).includes("<script>"));
  { const { html, text } = notify.releaseOrder({ id: "A2R-1", name: "<b>x</b>", type: "ct", cat: "To let", sub: "", child: "", dates: ["2026-11-29"], items: [{ paper: "Gujarat Samachar", city: "Ahmedabad" }], enh: [], text: "ભાડે / વેચાણ આપવાની છે ઓફીસ ફૂલી ફર્નિચર યશ એકુઆ વિજય ચાર રસ્તા, નવરંગપુરા 6359990702" });
    assert.ok(text.includes("14 words × ₹40 = ₹560.00") && text.includes("Sun, 29-Nov") && !html.includes("<b>x</b>"), "release order"); }
  { const { sampleAd, adRules } = require("./site/pricing.js");
    for (const c of ["Name change", "Property", "Matrimonial", "Recruitment", "Lost documents"]) {
      assert.ok(adRules(c, sampleAd(c, "For rent")).some(m => /brackets/.test(m)), c + ": unfilled sample must be rejected");
      const filled = sampleAd(c, "For rent").replace("[CASTE]", "Patel").replace("[BOY or GIRL]", "boy").replace("[AGE]", "29").replace("[MALE or FEMALE]", "male").replace(/\[[^\]]+\]/g, "Bopal");
      assert.deepEqual(adRules(c, filled), [], c + ": filled sample must pass the paper's rules"); } }
  { const { sampleAd, adRules } = require("./site/pricing.js");
    const fill = { "[પુરુષ કે સ્ત્રી]": "પુરુષ", "[જ્ઞાતિ]": "પટેલ", "[ઉંમર]": "29" };
    for (const [c, s] of [["Property", "For rent"], ["Property", "For sale"], ["Property", "Required on rent"], ["Property", "Required on sale"], ["Name change", ""], ["Recruitment", ""], ["Matrimonial", ""]]) {
      const t = sampleAd(c, s, "gu"); assert.ok(adRules(c, t).some(m => /brackets/.test(m)), c + ": unfilled Gujarati sample must be rejected");
      assert.deepEqual(adRules(c, t.replace(/\[[^\]]+\]/g, m => fill[m] || "બોપલ")), [], c + " " + s + ": filled Gujarati sample must pass"); } }
  assert.notEqual(notify.clipPath({ id: "X" }, 0, "s").split("t=")[1], notify.token("X", "s"), "a clipping link must not reuse the invoice token");
  { let n = 0; while (!limited("t", 1e6)) n++; assert.equal(n, 300, "request limit"); assert.ok(!limited("t", 1e6 + 60e3), "limit resets"); }
  assert.deepEqual(corrected("hi", "Makan", ["माकन", "मकान"]), ["मकान", "माकन"], "corrected spelling comes first");
  { const pw = "a-long-password", s = session("k", "admin", pw, 1000), later = 1000 + 9 * 3600e3;
    assert.ok(validSession(s, "k", pw, 2000), "a fresh session is accepted");
    assert.ok(!validSession(s, "k", pw, later) && !validSession(s, "k", "another-password", 2000) && !validSession(s, "x", pw, 2000) && !validSession("9" + s, "k", pw, 2000) && !validSession(s.replace("~admin~", "~other~"), "k", pw, 2000) && !validSession(undefined, "k", pw), "expired, changed or forged sessions are refused"); }
  { const now = Date.parse("2026-12-03T12:00:00+05:30"), one = { id: "X", name: "n", status: "APPROVED", dates: ["2026-12-04"], items: [{ paper: "Sandesh", city: "Ahmedabad" }] };
    assert.equal(ops.alerts([one], {}, now).release[0].late, false, "due today at 5 pm");
    assert.equal(ops.alerts([one], { Sandesh: { cutoff: "11:00", daysBefore: 1 } }, now).release[0].late, true, "a paper's own cutoff");
    assert.equal(ops.alerts([{ ...one, releases: [{ paper: "Sandesh", city: "Ahmedabad", dates: ["2026-12-04"] }] }], {}, now).release.length, 0, "sent orders drop off");
    assert.equal(ops.alerts([one], {}, Date.parse("2026-12-05T09:00:00+05:30")).clipping.length, 1, "published date without a clipping");
    const paidOne = { ...b, status: "PAID", paid_at: "x" };
    assert.throws(() => ops.editBooking(paidOne, { name: "Someone Else" }), /invoice/);
    assert.throws(() => ops.editBooking(paidOne, { dates: ["2020-01-01"] }, now), /past/);
    assert.deepEqual(ops.editBooking(paidOne, { phone: "9000000001" }), { phone: "9000000001" });
    const throwaway = crypto.randomBytes(9).toString("hex");
    const staff = ops.changeStaff([], { action: "add", username: "Ravi", password: throwaway });
    assert.ok(ops.passwordMatches(throwaway, staff[0]) && !ops.passwordMatches(throwaway + "x", staff[0]) && !JSON.stringify(staff).includes(throwaway));
    assert.throws(() => ops.changeStaff(staff, { action: "add", username: "admin", password: throwaway }), /admin/);
    const ag = ops.changeAgency([], { name: "Shah Ads", phone: "9825000000", discount: 10, limit: 1000 })[0], owed = [{ agency: ag.id, paid_at: "2026-12-01T10:00:00Z", payment_method: ops.CREDIT, status: "PAID", amount_paise: 50000 }];
    assert.equal(ops.outstanding(owed, { ...ag, payments: [{ paise: 20000, at: "x" }] }), 30000);
    const rep = ops.gstReport([{ id: "1", invoice_no: "A", paid_at: "2026-11-30T20:00:00Z", status: "PAID", amount_paise: 31500 }, { id: "2", invoice_no: "B", paid_at: "2026-12-02T08:00:00Z", status: "REFUNDED", amount_paise: 10500 }], "2026-12");
    assert.deepEqual([rep.rows.length, rep.totals.total, rep.totals.taxable, rep.refunded.count], [2, 31500, 30000, 1], "month follows Indian time; refunds are kept apart");
    applyRates({ "Sandesh|ed.Ahmedabad.w": 30 }); assert.equal(checkBooking(b).amount_paise, 37800, "a changed rate prices the order"); applyRates({}); assert.equal(checkBooking(b).amount_paise, 31500); }
  { const day = 864e5, at = d => new Date(Date.now() + d * day).toISOString(), offer = (o = {}) => ({ name: "Christmas", pct: 20, from: at(-1), to: at(1), papers: ["Sandesh"], ...o });
    applyCampaigns([offer()]); assert.equal(checkBooking(b).amount_paise, 25200, "a running offer prices the order, 20% off 31500"); assert.equal(checkBooking(b).offer, "Christmas (20% off)");
    applyCampaigns([offer({ pct: 10 }), offer({ pct: 30, name: "Big" })]); assert.equal(checkBooking(b).amount_paise, 22050, "the bigger offer wins, they never add up");
    applyCampaigns([offer({ from: at(1), to: at(2) })]); assert.equal(checkBooking(b).amount_paise, 31500, "not started yet");
    applyCampaigns([offer({ from: at(-2), to: at(-1) })]); assert.equal(checkBooking(b).amount_paise, 31500, "ended: back to normal by itself");
    applyCampaigns([offer({ papers: ["Gujarat Samachar"] })]); assert.equal(checkBooking(b).amount_paise, 31500, "another paper's offer");
    applyCampaigns([offer({ on: false })]); assert.equal(checkBooking(b).amount_paise, 31500, "switched off"); applyCampaigns([]);
    const names = ["Sandesh"], ok = { name: "Xmas", pct: 10, from: "2026-12-20T10:00", to: "2026-12-31T23:59", papers: [] };
    assert.equal(ops.changeCampaigns([], ok, names)[0].from, "2026-12-20T04:30:00.000Z", "typed in India time");
    for (const [x, re] of [[{ pct: 95 }, /1 to 90/], [{ to: "2026-12-19T10:00" }, /after the start/], [{ papers: ["Nope"] }, /Unknown/], [{ name: "" }, /name/]]) assert.throws(() => ops.changeCampaigns([], { ...ok, ...x }, names), re);
    const one = ops.changeCampaigns([], ok, names); assert.deepEqual(ops.changeCampaigns(one, { id: one[0].id, remove: true }, names), []); }
  { // coupons
    assert.equal(checkBooking({ ...b, coupon: { code: "X", pct: 10 } }).amount_paise, 28350, "10% off 300 before GST");
    assert.equal(checkBooking({ ...b, coupon: { code: "X", flat: 100 } }).amount_paise, 21000, "100 off, then GST");
    assert.equal(checkBooking({ ...b, coupon: { code: "X", flat: 9999 } }).amount_paise, 3150, "never more than 90% off");
    const list = ops.changeCoupons([], { code: "new year-10", pct: 10, once: true, max: 2 }); assert.equal(list[0].code, "NEWYEAR10");
    for (const x of [{ code: "AB", pct: 5 }, { code: "ABC" }, { code: "ABC", pct: 5, flat: 5 }, { code: "ABC", pct: 95 }, { code: "ABC", pct: 5, from: "2026-12-10", to: "2026-12-01" }]) assert.throws(() => ops.changeCoupons([], x), x.code === "AB" ? /3 to 20/ : /percentage|date/);
    assert.throws(() => ops.changeCoupons(list, { code: "NEWYEAR10", flat: 50 }), /already exists/);
    const used = (phone, status = "PAID") => ({ coupon: { code: "NEWYEAR10" }, phone, email: phone + "@x.in", paid_at: "2026-12-01T00:00:00Z", status });
    assert.equal(ops.findCoupon(list, "newyear10", [], { phone: "9000000001" }).pct, 10);
    assert.throws(() => ops.findCoupon(list, "NEWYEAR10", [used("9000000001")], { phone: "9000000001" }), /already used/);
    assert.throws(() => ops.findCoupon(list, "NEWYEAR10", [used("9000000002"), used("9000000003")], { phone: "9000000004" }), /used up/);
    assert.equal(ops.findCoupon(list, "NEWYEAR10", [used("9000000001", "REFUNDED")], { phone: "9000000001" }).code, "NEWYEAR10", "a refunded booking frees the code");
    assert.throws(() => ops.findCoupon(list, "NOPE", [], {}), /isn't valid/);
    const now2 = Date.now(), pend = (phone, ago = 60e3) => ({ coupon: { code: "NEWYEAR10" }, phone, email: phone + "@x.in", status: "CREATED", created_at: new Date(now2 - ago).toISOString() }), one = ops.changeCoupons([], { code: "ONLYONE", pct: 5, max: 1 });
    assert.throws(() => ops.findCoupon(one, "ONLYONE", [{ ...pend("9000000002"), coupon: { code: "ONLYONE" } }], { phone: "9000000001" }), /used up/, "an order in progress holds the last use");
    assert.equal(ops.findCoupon(one, "ONLYONE", [{ ...pend("9000000002", 40 * 60e3), coupon: { code: "ONLYONE" } }], { phone: "9000000001" }).code, "ONLYONE", "an abandoned order lets go after half an hour");
    assert.equal(ops.findCoupon(one, "ONLYONE", [{ ...pend("9000000001"), coupon: { code: "ONLYONE" } }], { phone: "9000000001" }).code, "ONLYONE", "your own earlier try never blocks you");
    // both orders started before either was paid, then both paid: the second is flagged
    const two = ops.changeCoupons([], { code: "ONLYONE", pct: 5, max: 1 }), paidB = (id, phone, at) => ({ id, phone, email: phone + "@x.in", coupon: { code: "ONLYONE" }, paid_at: at, status: "PAID" });
    const first = paidB("1", "9000000001", "2026-12-01T00:00:00Z"), second = paidB("2", "9000000002", "2026-12-01T00:00:05Z");
    assert.equal(ops.couponAbuse(two, [first, second], first), ""); assert.match(ops.couponAbuse(two, [first, second], second), /limit of 1/);
    const oncePer = ops.changeCoupons([], { code: "ONCE", pct: 5, once: true }), o1 = { ...paidB("3", "9000000001", "2026-12-01T00:00:00Z"), coupon: { code: "ONCE" } }, o2 = { ...o1, id: "4", paid_at: "2026-12-02T00:00:00Z" };
    assert.match(ops.couponAbuse(oncePer, [o1, o2], o2), /already used by this customer/); assert.equal(ops.couponAbuse(oncePer, [o1, o2], o1), "");
    assert.throws(() => ops.findCoupon([{ ...list[0], to: "2026-01-01" }], "NEWYEAR10", [], {}), /expired/);
    assert.throws(() => ops.findCoupon([{ ...list[0], from: "2999-01-01" }], "NEWYEAR10", [], {}), /isn't valid/);
    // blocked dates
    const bd = b.dates[0]; applyBlocked([{ paper: "Sandesh", from: bd, to: bd, note: "Diwali" }]); assert.throws(() => checkBooking(b), /Sandesh does not publish on .*Diwali/);
    applyBlocked([{ paper: "Divya Bhaskar", from: bd, to: bd }]); assert.equal(checkBooking(b).amount_paise, 31500, "another paper's holiday"); applyBlocked([{ paper: "", from: bd, to: bd }]); assert.throws(() => checkBooking(b), /does not publish/, "every paper"); applyBlocked([]);
    assert.throws(() => ops.changeBlocked([], { paper: "Nope", from: bd }, ["Sandesh"]), /Unknown/); assert.equal(ops.changeBlocked([], { from: bd }, [])[0].to, bd, "one day by default");
    // reports, customers, reminders, expiry
    const now = Date.parse("2026-12-06T10:00:00+05:30"), mk = (o) => ({ id: "1", name: "A", phone: "9000000001", email: "a@x.in", items: [{ paper: "Sandesh", city: "Ahmedabad" }, { paper: "Divya Bhaskar", city: "Ahmedabad" }], created_at: "2026-12-05T10:00:00Z", status: "PAID", paid_at: "2026-12-05T10:00:00Z", amount_paise: 20000, ...o });
    const rep = ops.salesReport([mk(), mk({ id: "2", paid_at: "2026-11-20T10:00:00Z", amount_paise: 10000 }), mk({ id: "3", status: "REFUNDED" }), mk({ id: "4", paid_at: null, status: "CREATED" })], now);
    assert.equal(rep.days.length, 30); assert.equal(rep.months.length, 12); assert.equal(rep.days.find(x => x.key === "2026-12-05").paise, 20000, "refunded and unpaid are left out");
    assert.equal(rep.months.at(-1).key, "2026-12"); assert.equal(rep.months.at(-2).paise, 10000); assert.equal(rep.papers[0].paise, 15000, "an order for two papers is shared");
    const cu = ops.customers([mk(), mk({ id: "2", paid_at: "2026-12-01T00:00:00Z", created_at: "2026-12-01T00:00:00Z" }), mk({ id: "5", phone: "9000000009", status: "CREATED", paid_at: null })], { "9000000001": "Prefers Sandesh" });
    assert.equal(cu.length, 2); assert.equal(cu[0].repeat, true); assert.equal(cu[0].spent_paise, 40000); assert.equal(cu[0].note, "Prefers Sandesh"); assert.equal(cu[1].repeat, false);
    const rm = ops.reminders([mk({ status: "CREATED", paid_at: null, created_at: "2026-12-04T00:00:00Z" }), mk({ id: "6", correction: { note: "fix phone", at: "2026-12-04T00:00:00Z" } }), mk({ id: "7", status: "QUOTE", paid_at: null, created_at: "2026-12-06T04:00:00Z" })], now);
    assert.deepEqual(rm.map(r => r.kind), ["payment", "correction"], "a quote asked 1 hour ago isn't late yet"); assert.match(rm[0].wa, /^https:\/\/wa\.me\/919000000001\?text=/);
    const unpaid = mk({ id: "8", status: "CREATED", paid_at: null, created_at: "2026-12-03T00:00:00Z" });
    assert.deepEqual(ops.expirable([unpaid, mk({ id: "9", status: "CREATED", paid_at: null, created_at: "2026-12-06T00:00:00Z" }), { ...unpaid, id: "10", payment_link: { id: "x" } }, { ...unpaid, id: "11", parent: "8" }], 48, now), ["8"], "only old, unpaid, ordinary checkouts");
    assert.deepEqual(ops.expirable([unpaid], 0, now), [], "0 turns it off");
    assert.equal(ops.logEntry(Array.from({ length: 400 }, () => ({})), { kind: "x" }).length, 300, "history keeps the latest 300"); }
  assert.ok(SPELL.gu.ahmedabad === "અમદાવાદ" && TL_LANGS.includes("hi"));
  const db = { X: { status: "CREATED" } }; markPaid(db, "X", "pay_1", "webhook"); markPaid(db, "X", "pay_2", "webhook");
  assert.equal(db.X.razorpay_payment_id, "pay_1", "replayed payment must not overwrite");
  console.log("checks ok");
} else {
  // orders must not be priced from the printed card while saved changes are still unread; every server instance
  // re-reads the rates and offers from the database at most every 30 seconds, so an admin change reaches all of them
  let loadedAt = 0, loading = null;
  const reload = force => (!force && Date.now() - loadedAt < 30e3) ? Promise.resolve() : (loading ||= (async () => {
    try { const [c, o, bl] = await Promise.all([store.getSetting("rates"), store.getSetting("campaigns"), store.getSetting("blocked")]);
      RATES.changes = c || {}; applyRates(RATES.changes); CAMP.list = Array.isArray(o) ? o : []; applyCampaigns(CAMP.list); CAMP.blocked = Array.isArray(bl) ? bl : []; applyBlocked(CAMP.blocked); loadedAt = Date.now(); }
    catch (e) { console.error("rates and offers: keeping the last ones read.", e.message); }
    finally { loading = null; }
  })());
  reloadSettings = reload;
  const loaded = reload(true);
  if (require.main === module) loaded.finally(() => server.listen(PORT, () => console.log(`Ads2AM on http://localhost:${PORT} (${LIVE ? "Razorpay LIVE/TEST keys" : "DEMO mode: no keys set"})`)));
  // imported by api/index.js (Vercel). Without a database it serves the pages only, and the page offers WhatsApp instead.
  else module.exports = async (req, res) => {
    if (!SUPABASE && /^\/(api|admin|invoice|clipping)(\/|\?|$)/.test(req.url)) { res.writeHead(404); return res.end("Not found"); }
    await loaded; await reload(); return serve(req, res);
  };
}
