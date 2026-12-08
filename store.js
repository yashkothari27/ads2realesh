// Where bookings and uploaded files live: Supabase when SUPABASE_URL and SUPABASE_SECRET_KEY are set,
// otherwise data/bookings.json on this computer. Tables and bucket: supabase.sql. No dependencies.
const fs = require("node:fs"), path = require("node:path");
const URL_ = (process.env.SUPABASE_URL || "").replace(/\/$/, ""), KEY = process.env.SUPABASE_SECRET_KEY || "";
const SUPABASE = !!(URL_ && KEY);
const DB = path.join(__dirname, "data", "bookings.json"), SETTINGS = path.join(__dirname, "data", "settings.json"), BUCKET = "uploads";

// invoice numbers run in sequence within each April-to-March financial year
function financialYear(at = new Date()) {
  const ist = new Date(+at + 330 * 60e3), y = ist.getUTCFullYear() - (ist.getUTCMonth() < 3 ? 1 : 0);
  return `${y % 100}-${(y + 1) % 100}`;
}
function invoiceNo(db, at = new Date()) {
  const fy = financialYear(at), last = Math.max(0, ...Object.values(db).map(b => b.invoice_no?.startsWith(`Ads2AM/${fy}/`) ? +b.invoice_no.split("/")[2] : 0));
  return `Ads2AM/${fy}/${String(last + 1).padStart(3, "0")}`;
}
function markPaid(db, id, paymentId, via) {
  const b = db[id]; if (!b) return false;
  if (b.paid_at) return true; // idempotent: replayed webhooks / double verify never undo a later status
  Object.assign(b, { status: "PAID", razorpay_payment_id: paymentId, paid_at: new Date().toISOString(), paid_via: via, invoice_no: invoiceNo(db) });
  return true;
}

/* ---------- JSON file ---------- */
// ponytail: one process only; every operation is synchronous, so nothing can interleave
const load = () => { try { return JSON.parse(fs.readFileSync(DB, "utf8")); } catch (e) { if (e.code === "ENOENT") return {}; throw e; } };
const save = db => { fs.mkdirSync(path.dirname(DB), { recursive: true }); fs.writeFileSync(DB + ".tmp", JSON.stringify(db, null, 1)); fs.renameSync(DB + ".tmp", DB); };
const own = (db, id) => Object.hasOwn(db, id) ? db[id] : null;
const settings = () => { try { return JSON.parse(fs.readFileSync(SETTINGS, "utf8")); } catch (e) { if (e.code === "ENOENT") return {}; throw e; } };
const file = {
  async getSetting(key) { return own(settings(), key); },
  async putSetting(key, data) { const all = { ...settings(), [key]: data }; fs.mkdirSync(path.dirname(SETTINGS), { recursive: true }); fs.writeFileSync(SETTINGS + ".tmp", JSON.stringify(all, null, 1), { mode: 0o600 }); fs.renameSync(SETTINGS + ".tmp", SETTINGS); },
  async get(id) { return own(load(), id); },
  async all() { return Object.values(load()); },
  async findByOrder(order) { return Object.values(load()).find(b => b.razorpay_order_id === order) || null; },
  async insert(b) { const db = load(); if (own(db, b.id)) return false; db[b.id] = b; save(db); return true; },
  async modify(id, change) { const db = load(), b = own(db, id); if (!b) return null; change(b); save(db); return b; },
  async pay(id, paymentId, via, patch = {}) {
    const db = load(), b = own(db, id); if (!b) return null;
    const fresh = !b.paid_at; if (fresh) Object.assign(b, patch); markPaid(db, id, paymentId, via); save(db);
    return { fresh, booking: b };
  },
};

/* ---------- Supabase (service key, server side only) ---------- */
async function sb(pathname, { method = "GET", body, headers = {}, allow = [] } = {}) {
  const r = await fetch(URL_ + pathname, { method, headers: { apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { authorization: "Bearer " + KEY }), "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  if (!r.ok && !allow.includes(r.status)) throw new Error(`Supabase ${method} ${pathname.split("?")[0]}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  const text = await r.text().catch(() => "");
  return { status: r.status, data: text && r.ok ? JSON.parse(text) : null };
}
const eq = v => "eq." + encodeURIComponent(v);
const row = async query => (await sb(`/rest/v1/bookings?select=data,version&${query}&limit=1`)).data[0] || null;
const supabase = {
  async getSetting(key) { return (await sb(`/rest/v1/settings?select=data&key=${eq(key)}&limit=1`)).data[0]?.data ?? null; },
  async putSetting(key, data) { await sb("/rest/v1/settings?on_conflict=key", { method: "POST", body: { key, data }, headers: { prefer: "resolution=merge-duplicates,return=minimal" } }); },
  async get(id) { return (await row("id=" + eq(id)))?.data || null; },
  async findByOrder(order) { return order ? (await row("data->>razorpay_order_id=" + eq(order)))?.data || null : null; },
  async all() {
    const out = [];
    for (let from = 0; ; from += 1000) { const { data } = await sb(`/rest/v1/bookings?select=data&order=id&offset=${from}&limit=1000`); out.push(...data.map(r => r.data)); if (data.length < 1000) return out; }
  },
  async insert(b) { return (await sb("/rest/v1/bookings", { method: "POST", body: { id: b.id, data: b }, headers: { prefer: "return=minimal" }, allow: [409] })).status !== 409; },
  // writes only if nobody else wrote since we read; otherwise reads again and reapplies the change
  async modify(id, change) {
    for (let tries = 0; tries < 5; tries++) {
      const cur = await row("id=" + eq(id)); if (!cur) return null;
      const b = cur.data; change(b);
      const { data } = await sb(`/rest/v1/bookings?id=${eq(id)}&version=eq.${cur.version}`, { method: "PATCH", body: { data: b, version: cur.version + 1 }, headers: { prefer: "return=representation" } });
      if (data.length) return b;
    }
    throw new Error("Booking " + id + " is being changed by someone else. Try again.");
  },
  // one database transaction, so a webhook and the browser arriving together give one payment and one invoice number
  async pay(id, paymentId, via, patch = {}) {
    return (await sb("/rest/v1/rpc/pay_booking", { method: "POST", body: { p_id: id, p_payment: String(paymentId), p_via: via, p_fy: financialYear(), p_patch: patch } })).data;
  },
};

/* ---------- uploaded files in a private Supabase Storage bucket ---------- */
const files = {
  async uploadUrl(key) { return URL_ + "/storage/v1" + (await sb(`/storage/v1/object/upload/sign/${BUCKET}/${key}`, { method: "POST", body: {} })).data.url; },
  async downloadUrl(key) { const r = await sb(`/storage/v1/object/sign/${BUCKET}/${key}`, { method: "POST", body: { expiresIn: 300 }, allow: [400, 404] }); return r.data ? URL_ + "/storage/v1" + r.data.signedURL : null; },
};

module.exports = { store: SUPABASE ? supabase : file, files: SUPABASE ? files : null, SUPABASE, invoiceNo, markPaid };
