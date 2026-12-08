// Invoices, and sending them by email (Resend) and WhatsApp (Meta WhatsApp Cloud API). No dependencies.
//   PUBLIC_URL=https://www.your-domain.com   (used in the links customers receive)
//   SELLER_NAME, SELLER_ADDRESS, SELLER_PHONE, SELLER_EMAIL, SELLER_GSTIN   (without a GSTIN the document is a payment receipt, not a tax invoice)
//   RESEND_API_KEY, MAIL_FROM="Ads2AM <billing@your-domain.com>"
//   WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE (approved template with 4 body values: name, booking ID, amount, invoice link)
//   WHATSAPP_CLIPPING_TEMPLATE (approved template with 4 body values: name, booking ID, publish date, clipping link)
const crypto = require("node:crypto");
const { quote, offers } = require("./site/pricing.js");
const env = process.env;
const RESEND_API = env.RESEND_API || "https://api.resend.com"; // overridable only so tests can stand in
const WHATSAPP_API = env.WHATSAPP_API || "https://graph.facebook.com/v23.0";
const emailOn = () => !!(env.RESEND_API_KEY && env.MAIL_FROM);
const whatsappOn = () => !!(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID && env.WHATSAPP_TEMPLATE);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rupees = paise => "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// prices include 5% GST; a buyer registered outside the seller's state (first two GSTIN digits) is charged IGST
function gstSplit(paise, buyerGstin = "", sellerGstin = env.SELLER_GSTIN || "") {
  const taxable = Math.round(paise / 1.05), gst = paise - taxable, state = sellerGstin.slice(0, 2) || "24";
  const inter = /^\d{2}/.test(buyerGstin) && !buyerGstin.startsWith(state);
  const cgst = inter ? 0 : Math.floor(gst / 2);
  return { taxable, cgst, sgst: inter ? 0 : gst - cgst, igst: inter ? gst : 0 };
}

const base = () => (env.PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, "");
const link = (b, secret) => `${base()}/invoice/${b.id}?t=${token(b.id, secret)}`;
const token = (id, secret) => crypto.createHmac("sha256", secret).update("invoice:" + id).digest("hex").slice(0, 32);

// bills carry the firm and its website, never a person's name in the brackets (even if SELLER_NAME has one)
const sellerName = () => `${(env.SELLER_NAME || "A & M Associates").split(" (")[0]} (${base().replace(/^https?:\/\//, "")})`;
// the website's logo on top and the firm's address below; absolute addresses so it also shows in email
const letterhead = part => part === "top"
  ? `<img src="${esc(base())}/logo-paper.png" alt="Ads2AM" width="170" style="display:block;width:170px;height:auto;margin:0 0 4px"><div style="margin:0 0 20px;color:#57534e;font-size:13px">A digital initiative of A &amp; M Associates</div>`
  : `<p style="margin:32px 0 0;padding-top:12px;border-top:1px solid #e7e5e4;color:#57534e;font-size:13px;text-align:center">A &amp; M Associates, E/146, 1st floor, SUMEL-11, above Torrent Power Office, near Namaste Circle, Shahibaug, Ahmedabad 380 004<br>98792 07132 · vijay.advertising@yahoo.com · a.massociates82@gmail.com</p>`;

function invoiceHTML(b) {
  const g = gstSplit(b.amount_paise, b.gstin), tax = !!env.SELLER_GSTIN;
  const row = (k, v) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e7e5e4">${k}</td><td style="padding:8px 0;border-bottom:1px solid #e7e5e4;text-align:right">${v}</td></tr>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${tax ? "Invoice" : "Receipt"} ${esc(b.invoice_no)}</title>
<body style="font:15px/1.5 system-ui,sans-serif;color:#1c1917;background:#fff;max-width:640px;margin:32px auto;padding:0 16px;overflow-wrap:anywhere">
${letterhead("top")}
<p style="margin:0"><b>${esc(sellerName())}</b>${tax ? `<br>GSTIN: ${esc(env.SELLER_GSTIN)}` : ""}</p>
<h2 style="margin:24px 0 4px">${tax ? "Tax invoice" : "Payment receipt"} ${esc(b.invoice_no)}</h2>
<p style="margin:0">Date: ${esc(new Date(b.paid_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }))} · Booking ${esc(b.id)}${b.status === "REFUNDED" ? " · <b>REFUNDED</b>" : ""}</p>
<p><b>Billed to</b><br>${esc(b.name)}<br>${esc(b.phone)} · ${esc(b.email)}${b.gstin ? `<br>GSTIN: ${esc(b.gstin)}` : ""}</p>
${b.parent ? `<p><b>Supplementary invoice</b> for booking ${esc(b.parent)}, invoice ${esc(b.parent_invoice)}<br>${esc(b.reason)}</p>` : ""}
<p><b>${esc(b.cat)}</b>${b.sub ? " › " + esc(b.sub) : ""}${b.child ? " › " + esc(b.child) : ""}${b.area ? " › " + esc(b.area) : ""}<br>
Editions: ${b.items.map(i => esc(i.paper) + ", " + esc(i.city)).join("; ")}${b.dates.length ? "<br>Publish dates: " + b.dates.map(esc).join(", ") : ""}</p>
${b.text ? `<p style="border:1px solid #e7e5e4;padding:12px;white-space:pre-wrap">${esc(b.text)}</p>` : ""}
<table style="width:100%;border-collapse:collapse">${row(tax ? "Advertisement charges<br><small>HSN/SAC 998363</small>" : "Advertisement charges", rupees(g.taxable))}${g.igst ? row("IGST 5%", rupees(g.igst)) : row("CGST 2.5%", rupees(g.cgst)) + row("SGST 2.5%", rupees(g.sgst))}${row(b.payment_method === "Agency credit" ? "<b>Total due</b>" : "<b>Total paid</b>", `<b>${rupees(b.amount_paise)}</b>`)}</table>
<p style="color:#57534e">${b.payment_method === "Agency credit" ? "Billed to the agency account. Payment is due as agreed." : "Paid by " + esc(b.payment_method || "Razorpay")} · Reference ${esc(b.razorpay_payment_id)}</p>
${letterhead("foot")}
</body></html>`;
}

// the order the desk emails to a publisher: one table for each newspaper edition
// ponytail: the rate shown is today's rate card; store it on the booking if cards start changing between booking and release
const insertionDate = d => { const t = new Date(d + "T00:00:00Z"), f = o => t.toLocaleDateString("en-GB", { timeZone: "UTC", ...o }); return `${f({ weekday: "short" })}, ${f({ day: "2-digit" })}-${f({ month: "short" })}`; };
function releaseOrder(b, items = b.items) {
  const orders = items.map(({ paper, city }) => {
    const q = quote({ ...b, paper, city, dates: [1] });
    const size = b.type === "ct" ? "" : `${b.w} × ${b.h} cm${b.color ? ", colour" : ""}`;
    const extras = (b.enh || []).filter(x => offers(paper, x));
    const rows = [["Order No.", b.id], ["Client Name", b.name], ["Publication", paper], ["Edition", city], ["Category", [b.cat, b.sub, b.child, b.area].filter(Boolean).join(" › ")],
      ["Date of Insertion", b.dates.map(insertionDate).join("; ")], ...(size ? [["Size", size]] : []), ...(extras.length ? [["Extras", extras.join(", ")]] : []), ...(b.file ? [["Artwork", b.file + " (attach it)"]] : []), ["Classified Matter", "Mentioned Below"]];
    const rate = !q ? "Rate: to be confirmed" : `${b.type === "ct" ? "Total words : " : "Rate : "}${q.unitLbl} = ${rupees(Math.round(q.per * 100))} per insertion, before GST`;
    return { rows, rate };
  });
  const sign = [sellerName(), env.SELLER_ADDRESS, [env.SELLER_PHONE, env.SELLER_EMAIL].filter(Boolean).join(" | "), env.SELLER_GSTIN ? "GST : " + env.SELLER_GSTIN : ""].filter(Boolean);
  const cell = "border:1px solid #000;padding:6px 8px;vertical-align:top;text-align:left";
  const html = `<div style="font:14px/1.5 Arial,sans-serif;color:#000;background:#fff">` + orders.map(o =>
    `<table style="border-collapse:collapse;margin:0 0 12px">${o.rows.map(([k, v]) => `<tr><td style="${cell}">${k}</td><td style="${cell};font-weight:bold">${esc(v)}</td></tr>`).join("")}</table>
<p style="margin:0 0 8px">${esc(o.rate)}</p><p style="margin:0 0 8px;font-size:16px;white-space:pre-wrap">${esc(b.text)}</p><p style="margin:0 0 16px;border-top:1px dashed #000"></p>`).join("")
    + `<p style="margin:0">Thanks &amp; Regards,<br>${sign.map(esc).join("<br>")}</p></div>`;
  const text = orders.map(o => [...o.rows.map(([k, v]) => `${k}: ${v}`), "", o.rate, b.text, "-".repeat(40)].join("\n")).join("\n\n") + "\n\nThanks & Regards,\n" + sign.join("\n");
  return { html, text };
}

async function post(url, headers, body) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// the release order for one edition, with the customer's files, to that publisher
async function sendRelease(b, item, to, attachments) {
  const name = (env.SELLER_NAME || "Ads2AM").split(" (")[0];
  await post(RESEND_API + "/emails", { authorization: "Bearer " + env.RESEND_API_KEY }, { from: env.MAIL_FROM, to: [to], ...(env.SELLER_EMAIL ? { reply_to: env.SELLER_EMAIL, cc: [env.SELLER_EMAIL] } : {}),
    subject: `${name} - ADS - Order ${b.id} - ${item.paper}, ${item.city}`, html: releaseOrder(b, [item]).html, ...(attachments.length ? { attachments } : {}) });
}

// Email clients ignore stylesheets and SVG, so: tables, inline styles and a text wordmark (yellow only fills).
const codeHTML = code => {
  const cell = "padding:20px 24px;border-top:3px solid #050503;";
  return `<div style="display:none;max-height:0;overflow:hidden">Your code is ${esc(code)}. It works for 30 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f7f2;font-family:Arial,Helvetica,sans-serif;color:#050503"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;border:3px solid #050503;background:#ffffff;text-align:left">
<tr><td style="padding:18px 24px;font-size:24px;font-weight:900">ADS<span style="background:#f1e40a;padding:0 7px;margin:0 3px">2</span>AM</td></tr>
<tr><td style="${cell}"><div style="font-size:22px;font-weight:900;text-transform:uppercase;line-height:1.15">Verify your email</div>
<p style="margin:10px 0 0;font-size:15px;line-height:1.5">Enter this code on the booking page to continue to payment.</p></td></tr>
<tr><td align="center" style="${cell}background:#f1e40a;font-size:38px;font-weight:900;letter-spacing:8px">${esc(code)}</td></tr>
<tr><td style="${cell}font-size:14px;line-height:1.5">The code works for <b>30 minutes</b>. Never share it with anyone.<br>If you didn't ask for it, you can ignore this email.</td></tr>
<tr><td style="${cell}background:#050503;color:#f3f2ec;font-size:13px;line-height:1.6">Need help? Call or WhatsApp <a href="tel:+919879207132" style="color:#f3f2ec">+91 98792 07132</a><br>10 am to 7 pm, Monday to Saturday<br><a href="https://ads2am.com" style="color:#f3f2ec">ads2am.com</a> by A &amp; M Associates, Ahmedabad</td></tr>
</table></td></tr></table>`;
};
const sendCode = (to, code) => post(RESEND_API + "/emails", { authorization: "Bearer " + env.RESEND_API_KEY }, { from: env.MAIL_FROM, to: [to],
  subject: `${code} is your Ads2AM code`, html: codeHTML(code), text: `Your Ads2AM code is ${code}. It works for 30 minutes. If you didn't ask for it, ignore this email.` });

// returns what happened on each channel; never throws, so a mail outage can't break a payment or an upload
async function deliverTo(b, subject, html, template, values) {
  const at = new Date().toISOString();
  const run = async (on, fn) => { if (!on) return { status: "not set up", at }; try { await fn(); return { status: "sent", at }; } catch (e) { return { status: "failed", at, error: e.message }; } };
  const [email, whatsapp] = await Promise.all([
    run(emailOn() && env.AUTO_EMAIL === "1", () => post(RESEND_API + "/emails", { authorization: "Bearer " + env.RESEND_API_KEY }, { from: env.MAIL_FROM, to: [b.email], subject, html })), // OTP-only by default (free Resend limit); AUTO_EMAIL=1 turns notices back on
    run(!!(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID && template), () => post(`${WHATSAPP_API}/${env.WHATSAPP_PHONE_ID}/messages`, { authorization: "Bearer " + env.WHATSAPP_TOKEN },
      { messaging_product: "whatsapp", to: "91" + (b.whatsapp || b.phone), type: "template", template: { name: template, language: { code: env.WHATSAPP_LANG || "en" },
        components: [{ type: "body", parameters: values.map(text => ({ type: "text", text })) }] } })),
  ]);
  return { email, whatsapp };
}
async function send(b, secret) {
  const url = link(b, secret);
  return deliverTo(b, `Booking ${b.id}: your ${env.SELLER_GSTIN ? "invoice" : "receipt"}`, invoiceHTML(b) + `<p><a href="${esc(url)}">Open or print it</a></p>`, env.WHATSAPP_TEMPLATE, [b.name, b.id, rupees(b.amount_paise), url]);
}

async function sendRejected(b) {
  return deliverTo(b, `Booking ${b.id}: not accepted`, `<p>Hello ${esc(b.name)},</p><p>Your ad booking ${esc(b.id)} was not accepted.</p><p>Reason: ${esc(b.reject_reason)}</p>${b.paid_at ? "<p>Our desk will contact you about your payment.</p>" : ""}`);
}

// a refund was recorded; agency-credit bookings had no money taken, so they are only told it is cancelled
async function sendRefunded(b) {
  const money = b.payment_method === "Agency credit" ? "It has been removed from your account." : `We have recorded a refund of ${rupees(b.amount_paise)}. Your bank may take a few working days to show it.`;
  return deliverTo(b, `Booking ${b.id}: refund`, `<p>Hello ${esc(b.name)},</p><p>About your ad booking ${esc(b.id)}: ${esc(money)}</p>`);
}

async function sendCategory(b) {
  return deliverTo(b, `Booking ${b.id}: category changed`, `<p>Hello ${esc(b.name)},</p><p>Your ad booking ${esc(b.id)} is now under: <b>${esc([b.cat, b.sub, b.child, b.area].filter(Boolean).join(" › "))}</b>.</p><p>Please reply if this is not right.</p>`);
}

// published clippings: a private link per clipping, n = its position in b.clippings
const clipPath = (b, n, secret) => `/clipping/${b.id}/${n}?t=${token(`${b.id}/clip/${n}`, secret)}`;
const clipLink = (b, n, secret) => base() + clipPath(b, n, secret);
async function sendClipping(b, n, secret) {
  const url = clipLink(b, n, secret), date = b.clippings[n].date;
  return deliverTo(b, `Booking ${b.id}: your ad published on ${date}`, `<p>Hello ${esc(b.name)},</p><p>Your ad (booking ${esc(b.id)}) was published on ${esc(date)}.</p><p><a href="${esc(url)}">View the clipping</a></p>`, env.WHATSAPP_CLIPPING_TEMPLATE, [b.name, b.id, date, url]);
}
const waClip = (b, n, secret) => `https://wa.me/91${b.whatsapp || b.phone}?text=${encodeURIComponent(`Hello ${b.name}, your ad (booking ${b.id}) was published on ${b.clippings[n].date}. Clipping: ${clipLink(b, n, secret)}`)}`;

// opens WhatsApp with the message already written; works without any API setup (a person presses send)
const waLink = (b, secret) => `https://wa.me/91${b.whatsapp || b.phone}?text=${encodeURIComponent(`Hello ${b.name}, booking ${b.id} for ${rupees(b.amount_paise)} is confirmed. Invoice: ${link(b, secret)}`)}`;

module.exports = { codeHTML, sendCode, emailOn, sellerName, letterhead, sendCategory, sendRefunded, sendRejected, releaseOrder, sendRelease, clipPath, sendClipping, waClip, gstSplit, invoiceHTML, send, link, token, waLink, emailOn, whatsappOn };
