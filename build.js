// Generates the inner pages from site/index.html (shared header, footer, dialogs, scripts).
// Run after editing index.html, pricing.js or the copy below:  node build.js
const fs = require("node:fs"), path = require("node:path");
const { P, CATS, CITIES_ORDER, GUJARAT, quote, inr, rateLabel, fromLabel, minWords, sampleAd, bookable } = require("./site/pricing.js");

const SITE = path.join(__dirname, "site");
const SITE_URL = "https://ads2am.com"; // ponytail: set to the real domain before launch
const slug0 = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// footer links are plain HTML so crawlers see them; the home page gets them too
const foot = { fCats: CATS.slice(0, 7).map(c => `<a href="newspaper/city/ahmedabad/${slug0(c)}.html">${esc0(c)}</a>`), fPapers: P.map(p => `<a href="newspaper/${slug0(p.name)}.html">${esc0(p.name)}</a>`), fCities: GUJARAT.filter(c => c !== "All Gujarat").map(c => `<a href="newspaper/city/${slug0(c)}/index.html">${esc0(c)}</a>`) };
let src = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
for (const [id, links] of Object.entries(foot)) src = src.replace(new RegExp(`<div id="${id}">[\\s\\S]*?</div></div>`), `<div id="${id}">${links.join("")}</div></div>`);
fs.writeFileSync(path.join(SITE, "index.html"), src);
const mOpen = src.match(/<main\b[^>]*>/); if (!mOpen) throw new Error("index.html has no <main>");
const head = src.slice(0, mOpen.index), main = src.slice(mOpen.index + mOpen[0].length, src.indexOf("</main>")), tail = src.slice(src.indexOf("</main>") + 7);
const an = w => /^[aeiou]/i.test(w) ? "an" : "a";
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Gujarat editions with their own pages; "All Gujarat" is a booking edition, not a city
const CITIES = GUJARAT.filter(c => c !== "All Gujarat" && P.some(p => p.cities.includes(c)));

// reuse a <section id="..."> from the home page as-is
function sec(id) {
  const a = main.indexOf(`<section id="${id}"`); if (a < 0) throw new Error("missing section " + id);
  let depth = 0, i = a;
  for (const m of main.slice(a).matchAll(/<\/?section\b/g)) { depth += m[0] === "<section" ? 1 : -1; if (!depth) { i = a + m.index; break; } }
  return main.slice(a, i + "</section>".length);
}

// fix relative links for the page's folder depth; anchors missing on this page go back to the home page
function relink(html, up) {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  return html
    .replace(/(?<!<use )href="#([A-Za-z][\w-]*)"/g, (m, id) => ids.has(id) ? m : `href="index.html#${id}"`)
    .replace(/href="index\.html(?=["#?])/g, 'href="/') // the home page has one address
    .replace(/\b(href|src)="(?!#|https?:|mailto:|tel:|data:|\/|\$\{)([^"]+)"/g, (m, a, v) => `${a}="${up}${v}"`);
}

const written = [];
// ponytail: city x category pages share ~97% of their text; only these cities are indexed until each gets its own local copy
const INDEX_CITIES = ["Ahmedabad", "Surat", "Vadodara", "Rajkot"];
function page(rel, { title, desc, body, schema, noindex }) {
  const up = "../".repeat(rel.split("/").length - 1);
  let h = head
    .replace(/<!--home-seo-->[\s\S]*?<!--\/home-seo-->\n/, "")
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">\n<link rel="canonical" href="${SITE_URL}/${rel}">\n<meta property="og:title" content="${esc(title)}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:image" content="${SITE_URL}/share.png">`);
  const crumbs = (body.match(/<nav class="crumbs"[^>]*>([\s\S]*?)<\/nav>/) || [])[1];
  if (crumbs) { const items = [...crumbs.matchAll(/<a href="([^"#]*)[^"]*">([^<]*)<\/a>|<span aria-current="page">([^<]*)<\/span>/g)].map((m, i) => ({ "@type": "ListItem", position: i + 1, name: (m[2] || m[3]).replace(/&amp;/g, "&"), item: `${SITE_URL}/${m[3] ? rel : m[1] === "index.html" || m[1] === "/" ? "" : m[1]}` }));
    h = h.replace("</head>", () => `<meta name="twitter:card" content="summary_large_image">\n<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items }).replace(/</g, "\\u003c")}</script>\n</head>`); }
  if (schema) h = h.replace("</head>", () => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...schema }).replace(/</g, "\\u003c")}</script>\n</head>`);
  if (noindex || rel === "my/sign-in.html") h = h.replace("</head>", '<meta name="robots" content="noindex, follow">\n</head>');
  const html = relink(h + mOpen[0] + "\n" + body + "\n</main>" + tail, up);
  const file = path.join(SITE, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  written.push(rel); if (noindex) hidden.add(rel);
}
const hidden = new Set(["my/sign-in.html"]);
const hero = (crumbs, h1, lead, ctas) => `<section class="phero"><div class="wrap">
 <nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([t, u]) => u ? `<a href="${u}">${esc(t)}</a> /` : `<span aria-current="page">${esc(t)}</span>`).join(" ")}</nav>
 <h1>${h1}</h1><p class="lead muted">${lead}</p><div class="ctas">${ctas}</div>
</div></section>`;

/* ---- shared blocks for inner pages ---- */
const trust = () => { const a = main.indexOf('<div class="trust">'); return main.slice(a, main.indexOf("</div></div></div>", a) + 18); };
const faq = (title, qa) => `<section id="faq"><div class="wrap" style="max-width:860px"><h2>${title}</h2>${qa.map(([q, a], i) => `<details ${i ? "" : "open"}><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>`;
const steps = (title, list) => `<section style="background:var(--soft)"><div class="wrap"><h2>${title}</h2><div class="grid4" style="grid-template-columns:repeat(${list.length},1fr);margin-top:24px">${list.map(([t, d], i) => `<div class="box"><span class="ico" style="font:700 18px Outfit">${i + 1}</span><h3>${t}</h3><p class="muted sm">${d}</p></div>`).join("")}</div></div></section>`;
const deadline = () => `<section><div class="wrap split" style="align-items:center">
 <div><h2>Book by 4 pm, in print tomorrow</h2><p class="lead muted">For most editions, a text classified that is booked and approved by 4 pm runs in the next morning's paper. Sunday editions and boxed ads need a little more time.</p>
  <div class="units" style="grid-template-columns:repeat(3,1fr)"><div><b>4 pm</b><small>Cutoff for next-day text ads</small></div><div><b>2 days</b><small>Safe lead time for Sunday</small></div><div><b>Same day</b><small>Proof sent to you</small></div></div></div>
 <div class="mock" aria-hidden="true"><div class="mh"><span>CLASSIFIEDS</span><span>TOMORROW</span></div><div class="cols">
  <p><b>TO-LET</b> 2BHK Bopal, near BRTS, Rs 18,000. Call 98xxxxxx31</p><p class="hl"><b>NAME CHANGE</b> I, Hetal Patel, have changed my name to Hetal Shah.</p>
  <p><b>WANTED</b> Cook for family of four, Satellite.</p><p><b>LOST</b> Original sale deed, flat 704, Navrangpura. Finder please call.</p><p><b>FOR SALE</b> Honda City 2019, single owner.</p><p><b>TUITION</b> Class 10 maths, Maninagar.</p></div></div>
</div></section>`;
const popular = () => `<section><div class="wrap"><h2>Popular searches</h2><div class="split" style="grid-template-columns:repeat(3,1fr);margin-top:20px">
 <div><h3>By category</h3><div class="links" style="columns:1">${["Matrimonial", "Name change", "Property", "Recruitment", "Obituary", "Public notice"].map(c => `<a href="newspaper/city/ahmedabad/${slug(c)}.html">${c} ads in Ahmedabad</a>`).join("")}</div></div>
 <div><h3>By city</h3><div class="links" style="columns:1">${["Vadodara", "Surat", "Rajkot", "Bhavnagar", "Bhuj"].map(c => `<a href="newspaper/city/${slug(c)}/index.html">Newspaper ads in ${c}</a>`).join("")}</div></div>
 <div><h3>Guides</h3><div class="links" style="columns:1"><a href="newspaper-classified/rates-offer.html">Classified rates and offers</a><a href="newspaper-display-booking.html">Display ad sizes and cost</a><a href="newspaper-classified/ad-booking.html#notices">Legal and public notices</a><a href="index.html#how">How booking works</a></div></div>
</div></div></section>`;
const CL_FAQ = [
  ["How much does a classified ad cost?", "It depends on the newspaper, the city edition and the length of the ad. Most text classifieds cost between a few hundred and a few thousand rupees per insertion, plus 5% GST. You see the exact total before you pay."],
  ["Which newspaper should I choose?", "Pick the paper your audience reads. English dailies reach professionals across a city; regional-language papers reach deeper into local readership. The rate finder ranks papers in your city by price."],
  ["How soon will my ad appear?", "Text classifieds approved by 4 pm usually run the next morning. Sunday editions close earlier, and boxed ads need a day or two for layout."],
  ["What is the difference between text and boxed classifieds?", "A text classified is plain words, charged by line or word. A boxed (classified display) ad adds a border, logo or photo and is charged per sq. cm."],
  ["How do I know my ad was published?", "Your invoice and published clippings are on the Track booking page."],
];

/* ---- classified booking ---- */
page("newspaper-classified/ad-booking.html", {
  title: "Book a Classified Ad in Any Newspaper | Ads2AM",
  desc: "Book text and boxed classified ads in Gujarat's leading newspapers. Pick a category, write your ad, choose dates and pay online.",
  body: hero([["Home", "index.html"], ["Classified ads"]], "Book a classified ad in any newspaper",
    "Text and boxed classifieds in English and regional papers, at the newspaper's own card rate.",
    `<button class="btn primary" data-book="ct">Book a classified</button><a class="btn" href="newspaper-classified/rates-offer.html">See rates</a>`)
    + sec("categories") + deadline() + trust()
    + steps("Book in three steps", [["Choose the paper", "Pick your category, newspaper and city edition. The rate appears straight away."], ["Write the ad", "Type it yourself, or send us the details and we draft and translate it for free."], ["Pick dates and pay", "Choose publishing dates, approve the proof and pay by UPI, card or netbanking."]])
    + `<section><div class="wrap split">
 <div><h2>A short guide to classified ads</h2>
  <p class="muted">A classified ad is a short notice printed in the classifieds pages, grouped under headings such as Property, Matrimonial or Situations Vacant. Readers go to these pages looking for exactly that kind of notice, which is why short, plain ads work well.</p>
  <p class="muted">Booking online saves the trip to a newspaper office: you choose the paper and dates, see the price as you type, and receive the proof and invoice by email.</p>
  <h3>Booking, start to finish</h3>
  <ol class="muted" style="padding-left:20px;display:grid;gap:6px"><li>Choose a category and the newspapers you want.</li><li>Write the ad, or ask our desk to write it.</li><li>Select publishing dates before the cutoff.</li><li>Pay online and get the clipping on the day it runs.</li></ol>
 </div>
 <div class="tbl box"><h3>At a glance</h3><table><tbody>
  <tr><th>Charged by</th><td>Word or line (text), sq. cm (boxed)</td></tr>
  <tr><th>Typical cost</th><td>Depends on the newspaper, city and length</td></tr>
  <tr><th>Next-day cutoff</th><td>About 4 pm, varies by paper</td></tr>
  <tr><th>Languages</th><td>Gujarati and English</td></tr>
  <tr><th>Payment</th><td>UPI, card, netbanking, with GST invoice</td></tr>
  <tr><th>Proof</th><td>E-paper clipping on each date</td></tr>
 </tbody></table></div>
</div></section>`
    + sec("notices") + faq("Classified ad questions", CL_FAQ) + popular(),
});

/* ---- home page rate table: written back into index.html so its prices follow the rate card ---- */
{ const cats = ["Property", "Name change"], rows = P.filter(p => bookable(p.name) && p.cities.includes("Ahmedabad")).map(p => `<tr><td><b>${esc(p.name)}</b></td>${cats.map(c => `<td class="num" data-rate-label="${esc(p.name)}|Ahmedabad|${c}">${esc(rateLabel(p, "Ahmedabad", "ct", c))}</td>`).join("")}</tr>`).join("");
  const table = `<!--home-rates-->\n<section><div class="wrap"><h2>Classified ad rates in Ahmedabad</h2><p class="muted">Text ads, from official rate cards, before GST.</p><div class="tbl"><table><thead><tr><th>Newspaper</th>${cats.map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div></div></section>\n<!--/home-rates-->`;
  fs.writeFileSync(path.join(SITE, "index.html"), src.replace(/<!--home-rates-->[\s\S]*?<!--\/home-rates-->/, () => table)); }

/* ---- rates & offers ---- */
page("newspaper-classified/rates-offer.html", {
  title: "Newspaper Classified Ad Rates and Offers | Ads2AM",
  desc: "Check classified ad rates by newspaper, edition and category. Prices are per edition, before GST.",
  body: hero([["Home", "index.html"], ["Classified ads", "newspaper-classified/ad-booking.html"], ["Rates and offers"]], "Classified ad rates and offers",
    "Choose a format, category, newspaper and edition to see the rate. Book several editions in one order.",
    `<button class="btn primary" data-book="ct">Book a classified</button>`)
    + sec("rate-card") + sec("cost") + sec("rates") + sec("faq"),
});

/* ---- display booking ---- */
const DCATS = [["Appointments", "Job openings and walk-ins on the main or careers pages."], ["Retail and sales", "Store openings, festive sales and offers."], ["Education", "Admissions, results and coaching batches."], ["Property", "Project launches and site-visit drives."], ["Financial results", "Quarterly results and statutory company notices."], ["Court notices", "Summons and notices ordered by a court."], ["Obituary", "Larger tributes with a photo on the news pages."], ["Tenders", "Government and corporate tender notices."]];
page("newspaper-display-booking.html", {
  title: "Book a Display Ad in the Newspaper | Ads2AM",
  desc: "Display ads on the main news pages of Indian newspapers. Compare sizes, send your enquiry and we call you with the rate.",
  body: `<section class="phero"><div class="wrap split" style="align-items:center">
 <div><nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> / <span aria-current="page">Display ads</span></nav>
  <h1>Book a display ad on the news pages</h1><p class="lead muted">From a small strip to a full page. Send your enquiry and our desk will call you with the rate.</p></div>
 <form class="box" id="dqForm"><h2 style="font-size:22px">Send your enquiry</h2>
  <label class="f" for="dqName">Your name</label><input id="dqName" autocomplete="name" required minlength="2" maxlength="100">
  <label class="f" for="dqPhone">Mobile</label><input id="dqPhone" type="tel" inputmode="numeric" autocomplete="tel-national" required pattern="[6-9][0-9]{9}" maxlength="10" title="10-digit mobile number">
  <label style="display:flex;gap:10px;align-items:center;margin-top:12px;font-size:14px"><input type="checkbox" id="dqSame" style="width:auto;min-height:auto" checked> My WhatsApp number is the same as my mobile</label>
  <div id="dqWaFld" hidden><label class="f" for="dqWa">WhatsApp number</label><input id="dqWa" type="tel" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" title="10-digit number"></div>
  <label class="f" for="dqPaper">Newspaper</label><select id="dqPaper"></select>
  <label class="f" for="dqCity">City edition</label><select id="dqCity"></select>
  <label class="f" for="dqSec">Page or section</label><select id="dqSec"><option>Main news pages</option><option>City pages</option><option>Business pages</option><option>Sports pages</option><option>Weekend supplement</option></select>
  <label class="f" for="dqMsg">Message (optional)</label><textarea id="dqMsg" maxlength="600" rows="2"></textarea>
  <button class="btn primary" style="width:100%;margin-top:16px">Send enquiry</button><p class="muted sm" id="dqDone" role="status"></p></form>
</div></section>` + trust()
    + `<section><div class="wrap"><h2>Why book display ads with us</h2><div class="grid4" style="margin-top:24px">
 <div class="box"><span class="ico"><svg class="i"><use href="#i-tag"/></svg></span><h3>Talk to our desk</h3><p class="muted sm">We call you, understand the ad and give you the rate.</p></div>
 <div class="box"><span class="ico"><svg class="i"><use href="#i-shield"/></svg></span><h3>Card-rate pricing</h3><p class="muted sm">You pay the newspaper's rate.</p></div>
 <div class="box"><span class="ico"><svg class="i"><use href="#i-layers"/></svg></span><h3>Right page, right day</h3><p class="muted sm">We advise on page, position and day for the readers you want.</p></div>
 <div class="box"><span class="ico"><svg class="i"><use href="#i-pen"/></svg></span><h3>Design included</h3><p class="muted sm">No artwork? Our designers make it to the paper's exact size.</p></div>
</div></div></section>`
    + `<section id="sizes" style="background:var(--soft)"><div class="wrap">
 <h2>Display ad sizes</h2>
 <p class="muted">Pick a size and our desk will call you with the rate.</p>
 <div class="seg" role="group" aria-label="Ad size" id="dsTabs"><button class="segb" aria-pressed="true" data-fmt="all">All sizes</button><button class="segb" aria-pressed="false" data-fmt="full">Full page</button><button class="segb" aria-pressed="false" data-fmt="half">Half page</button><button class="segb" aria-pressed="false" data-fmt="quarter">Quarter page</button><button class="segb" aria-pressed="false" data-fmt="strip">Strips</button></div>
 <div class="split" style="margin-top:12px">
  <div class="r3" style="grid-template-columns:1fr 1fr auto;align-items:center;align-self:start">
   <div><label class="sr" for="dsPaper">Newspaper</label><select id="dsPaper"></select></div>
   <div><label class="sr" for="dsCity">Edition</label><select id="dsCity"></select></div>
  </div>
  <div class="tbl box"><table><thead><tr><th>Size</th><th></th></tr></thead><tbody id="dsTable"></tbody></table></div>
 </div>
</div></section>`
    + `<section><div class="wrap"><h2>What display ads are used for</h2><div class="cats" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr));margin-top:20px">${DCATS.map(([t, d]) => `<div class="box"><h3>${t}</h3><p class="muted sm">${d}</p><button class="btn sm" data-book="da" data-cat="${t === "Appointments" ? "Recruitment" : t === "Retail and sales" ? "Retail" : t === "Financial results" ? "Public notice" : t}">Get a quote</button></div>`).join("")}</div></div></section>`
    + `<section style="background:var(--soft)"><div class="wrap split" style="align-items:center">
 <div><h2>Free design for your ad</h2><p class="lead muted">Send your logo, photos and the message. Our designers lay it out to the newspaper's column sizes and send a proof for your approval. You can ask for changes before it goes to print.</p><button class="btn primary" data-book="da">Get a quote</button></div>
 <div class="mock" aria-hidden="true"><div class="mh"><span>CITY</span><span>PAGE 5</span></div><div class="disp">Monsoon Sale<br><small style="font:14px Outfit">Up to 40% off. This weekend only.</small></div><p style="margin:0">Your ad, laid out to the paper's exact size.</p></div>
</div></section>`
    + steps("How display booking works", [["Share the brief", "Tell us the paper, edition, size and date."], ["Get your quote", "We confirm the rate and position within the working day."], ["Approve the design", "Send artwork or use our free design. Approve the proof."], ["Pay and publish", "Pay online. You get the clipping on the day it runs."]])
    + faq("Display ad questions", [
      ["How much does a display ad cost?", "The newspaper's rate per sq. cm × the size, plus extra for colour, a fixed page or a premium day. Use the size table above for an estimate."],
      ["Why isn't the exact rate shown online?", "Display rates change with page, position and the paper's current offers, so we confirm the final figure in a quote."],
      ["What sizes can I book?", "Anything from about 4 × 5 cm up to a full page. Common sizes are strips, quarter page, half page and full page."],
      ["Is the quoted rate fixed?", "Yes. Once you accept the quote and pay, the price does not change."],
      ["What format should my artwork be?", "A high-resolution PDF or JPG at the exact size. If you don't have one, our designers make it for free."],
      ["Can I choose the page?", "Yes. Front page, page 3, city or business pages are possible on most papers and are priced accordingly."],
      ["How far ahead should I book?", "Allow 2 to 3 working days. Front-page and festive-season slots should be booked a week or more ahead."],
      ["Can I run the ad in several cities?", "Yes. Add multiple editions to one order and pay once. Proof of publication is sent for every edition."],
    ]),
});

/* ---- sign in ---- */
page("my/sign-in.html", {
  title: "Manage Your Booking | Ads2AM",
  desc: "Find your newspaper ad booking with its ID and email. Check status, download invoices and manage dates.",
  body: `<section class="phero"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> / <span aria-current="page">My bookings</span></nav>
 <h1>Manage your booking</h1><p class="lead muted">No password needed. Find your booking with its ID and the email you used.</p></div></section>
<section><div class="wrap split" style="align-items:start">
 <div>
  <form class="box" id="lookForm" novalidate><h2 style="font:700 22px Outfit;margin:0 0 4px">Find my booking</h2><p class="muted sm">Use the Ad ID shown on screen after you booked.</p>
   <label class="f" for="siId">Ad ID</label><input id="siId" placeholder="e.g. 48213" autocomplete="off" style="text-transform:uppercase">
   <label class="f" for="siEmail">Email used while booking</label><input id="siEmail" type="email" autocomplete="email">
   <p class="err" id="lookErr" role="alert"></p><button class="btn primary" style="width:100%">Find my booking</button></form>
 </div>
 <div class="fl">
  <div class="fi"><span class="ico"><svg class="i"><use href="#i-shield"/></svg></span><div><strong>No password</strong><p>Your Ad ID and email are all you need.</p></div></div>
  <div class="fi"><span class="ico"><svg class="i"><use href="#i-layers"/></svg></span><div><strong>Status and proof</strong><p>Status, invoice and published clipping for your booking.</p></div></div>
  <div class="fi"><span class="ico"><svg class="i"><use href="#i-phone"/></svg></span><div><strong>Help on WhatsApp</strong><p>Message us from 10 am to 7 pm. <a href="https://wa.me/919879207132"><b>Open WhatsApp</b></a></p></div></div>
 </div>
</div></section>
<section id="siOut" hidden style="background:var(--soft)"><div class="wrap"><div class="head"><div><h2>Your bookings</h2><p class="muted" id="siWho" style="margin:0"></p></div><a class="btn" href="index.html" data-book>Book another ad</a></div><div id="siList" class="fl"></div></div></section>`,
});

const GUIDE_LINK = { "Name change": "name-change-process", "Lost share certificate": "lost-share-certificate-notice", "Title clear notice": "property-public-notice-documents", "Public notice": "property-public-notice-documents" };
const GUIDE = {
  _: ["Keep it short and clear: what, where, price and a contact number.", "Book before the cutoff, usually 4 pm the day before.", "Check names, numbers and dates on the proof before you approve it.", "Weekend editions are read more widely but close earlier."],
  "Matrimonial": ["Sandesh publishes matrimonial ads only on Sunday, across all its Gujarat editions. Book by Thursday or Friday.", "Photos are allowed only in boxed (classified display) ads.", "Include age, profession, community preference if any, and a contact.", "Ads are published under the paper's matrimonial headings, such as Brides Wanted or Grooms Wanted.", "Mention your community or preference so the ad is placed under the right community heading."],
  "Name change": ["Most papers need a copy of your affidavit or gazette notification.", "Publish in one English and one regional paper if your purpose (passport, gazette) asks for it.", "Write old and new names exactly as in your affidavit.", "Keep the clipping: you will need it for official records."],
  "Property": ["State locality, size, price and whether it is for rent or sale.", "Sunday property pages get the most readers.", "Avoid exact flat numbers for safety. A phone number is enough.", "Boxed ads with a photo work well for larger properties."],
  "Recruitment": ["Appointment pages run on Thursday and Saturday in Gujarat Samachar and Divya Bhaskar, and on Tuesday, Thursday and Saturday in Sandesh.", "Mention the role, experience needed, location and how to apply.", "Walk-in ads should give the date, time and full address.", "Recruitment is charged at a higher rate in most papers.", "Boxed ads with your logo are easier to spot on busy job pages."],
  "Obituary": ["Besnu and Shraddhanjali ads are sold in fixed sizes (for example 9 × 5 cm) with a charge for each extra sq. cm. Obituary and remembrance ads can include a photo as a boxed ad.", "Many papers accept same-day bookings for next-day obituaries. Call us if urgent.", "Include the name, date and details of the prayer meeting if any.", "We can write the text in the family's language."],
  "Public notice": ["Legal notices often need publication in both an English and a regional paper.", "Use the exact wording given by your lawyer.", "Notices are charged at a special rate.", "Keep the clipping and invoice as proof of publication."],
  "Lost documents": ["Mention the document type, number if known, and where it was lost.", "Banks and registries often ask for the notice in two papers.", "Attach the police complaint number if you have one.", "Keep the clipping for your application."],
  "Tenders": ["Tender notices are charged at a special rate.", "Check the publication date against the tender's opening date.", "Most departments require both an English and a regional paper.", "Send the exact approved text. We do not edit tender wording."],
};
Object.entries({"Remembrance":["Give the name, the date being remembered and the family members' names.","A photo needs a boxed ad.","Book ahead so the ad runs on the exact date."],"Court notice":["Send the wording exactly as the court or your advocate issued it.","Check the order for the language and newspaper it requires.","Note the hearing date and publish well before it.","Keep the full newspaper page as proof for the court."],"Title clear notice":["Use your advocate's draft, with survey, plot or flat details exactly as in the documents.","State how many days people have to raise objections and where to send them.","Keep the clipping with the property file."],"Finance and loans":["State what is offered or needed, the city and a contact number.","Avoid promises of guaranteed approval or returns."],"Medical":["Give the service, clinic address, timings and phone number.","Do not promise a cure. Check claims against the rules for medical advertising."],"Lost and found":["Describe the item, and when and where it was lost or found.","For found items, hold back one detail so the owner can prove it is theirs."],"Lost share certificate":["Give the company, folio number, certificate numbers and share numbers.","Use the wording your company or registrar asks for."],"Business":["Say what you offer or want, the location and the investment range if it applies.","Name one clear way to respond."],"Personal and greetings":["Give the names, the occasion and the date it should appear.","A photo needs a boxed ad."],"Vehicles":["Give make, model, year, kilometres run, price and a phone number.","Mention the number of owners and the registration city."],"Education":["State the course, eligibility, last date to apply and campus address.","Publish before the admission season closes."],"Travel":["Give the destination, travel dates, price per person and what is included."],"To let":["State locality, size, rent, deposit and whether it is furnished.","A phone number is enough. Leave out the exact flat number."],"Astrology":["Give the service, place, timings and phone number.","Avoid guaranteed results."],"Retail":["Lead with the offer, then the dates it is valid and the store address."],"Services":["Name the service, the areas you cover and a phone number."],"Marriage bureau":["Give the bureau's name, the communities served, address and phone number."],"Situation wanted":["State your role, years of experience, preferred location and contact."],"Announcement":["Say what is happening, with the date, time and place."],"Computers":["Name the product or service, its condition, price and warranty."],"Wedding services":["Name the service, the areas covered and the dates still open."],"Sale":["Describe the item, its condition, price and where it can be seen."],"Purchase":["Say what you want to buy, the quantity or size, your budget and location."]}).forEach(([cat, tips]) => { GUIDE[cat] = [...tips, ...["Book before the cutoff, usually 4 pm the day before.","Check names, numbers and dates on the proof before you approve it."]]; });
/* ---- refund policy (business terms set by Ads2AM; have a lawyer review before launch) ---- */
const POL = (h, items) => `<h2 style="font-size:22px;margin-top:32px">${h}</h2>` + (Array.isArray(items) ? `<ul class="ticks" style="display:grid;gap:8px">${items.map(i => `<li><svg class="i"><use href="#i-check"/></svg><span>${i}</span></li>`).join("")}</ul>` : `<p class="muted">${items}</p>`);
page("refund-policy.html", {
  title: "Refund Policy | Ads2AM",
  desc: "When you can cancel a newspaper ad booking with Ads2AM, when you get a refund, and how long it takes.",
  body: hero([["Home", "index.html"], ["Refund policy"]], "Refund policy", "How cancellations and refunds work for ads booked through Ads2AM. Last updated 3 December 2026.", "")
   + `<section><div class="wrap" style="max-width:820px">`
   + POL("Before you book", "We book your ad with the newspaper on your behalf. Once the newspaper has received and processed it, the paper treats it as final, so it can no longer be changed, cancelled or refunded except in the cases below.")
   + POL("Cancelling or changing a booking", ["You can cancel or change a booking only until we have sent it to the newspaper.", "Cancellations you ask for carry a 15% cancellation charge on the booking amount.", "Email us with your booking ID as early as possible. Changes to size, edition or date can change the price."])
   + POL("You get the full amount back when", ["We or the newspaper turn down your ad before it is printed, for a reason that is not yours.", "Your ad doesn't appear because of our mistake or the newspaper's, and you don't want it moved to the next available date."])
   + POL("You get the amount back less the 15% charge when", ["You cancel before the newspaper processes the booking.", "The ad was booked in the wrong category and you choose not to move it and pay any difference.", "The ad is turned down because its content breaks our guidelines or the newspaper's rules.", "We can't process the ad because the required documents were not provided."])
   + POL("No refund is possible when", ["The newspaper has already processed or printed the ad.", "The ad was printed exactly as you submitted or approved it, including any mistake in the text, details or dates you gave.", "The documents you supplied were forged.", "You change your mind after the newspaper has processed the booking."])
   + POL("If your ad misses its date", ["We work to print your ad on the date you chose. If that isn't possible, we move it to the next available date and tell you.", "If you don't want the new date, we refund what you paid for that ad.", "A refund of the amount paid is the only remedy; no compensation, damages or interest is payable for a missed date."])
   + POL("Mistakes in a printed ad", ["Tell us within 3 days of the publishing date, with your booking ID and a copy of the ad.", "If the mistake is ours or the newspaper's and it changes the meaning, we either reprint the ad free or refund that ad, at our choice.", "Small differences in font, spacing, colour or placement that don't change the meaning are not treated as mistakes.", "We can't take responsibility for errors in text you wrote or approved."])
   + POL("How to ask for a refund", ["Email a.massociates82@gmail.com with your booking ID, the reason, your payment receipt and the booking confirmation.", "We check the request against this policy and reply by email, including whether the 15% charge applies."])
   + POL("When the money reaches you", ["Approved refunds go back to the original payment method within 7 to 10 working days. Your bank may take a little longer to show it.", "Full refunds are paid without any deduction.", "For cancellations you ask for, payment-gateway fees that are not returned to us may be deducted.", "Failed or duplicate payments are reversed on the payment gateway's and your bank's timelines."])
   + POL("Contact", "Email a.massociates82@gmail.com or call +91 98792 07132. Our desk is open Monday to Saturday, 10 am to 7 pm.")
   + POL("Terms", `This policy is part of our <a href="terms.html">terms and conditions</a>.`)
   + `</div></section>`,
});

/* ---- terms and conditions (have a lawyer review before launch) ---- */
page("terms.html", {
  title: "Terms and Conditions | Ads2AM",
  desc: "The terms that apply when you book a newspaper ad with Ads2AM.",
  body: hero([["Home", "index.html"], ["Terms and conditions"]], "Terms and conditions", "The terms that apply when you use Ads2AM or book an ad. Last updated 3 December 2026.", "")
   + `<section><div class="wrap" style="max-width:820px">`
   + POL("Who we are", "Ads2AM is operated by A &amp; M Associates (ads2am.com), GSTIN 24AEOPV8911M1ZP. We book advertisements with newspapers on your behalf. We do not own the newspapers. By using this site or booking an ad you accept these terms.")
   + POL("Who can book", "You must be 18 or older and able to enter into a contract. If you book for a business or another person, you confirm that you are authorised to do so.")
   + POL("How a booking works", ["A booking is a request. It is confirmed once we receive full payment and the newspaper accepts the ad.", "The newspaper decides what it publishes. It may refuse, move or reschedule an ad under its own rules, deadlines and space.", "A page, position or date is not guaranteed unless we confirm it in writing.", "Check the category, text, design, edition and dates before you pay."])
   + POL("Your ad", ["What you submit must be true, lawful and yours to use, including any photo, logo or design.", "We do not accept false or misleading claims, fraudulent money schemes, hateful, obscene or defamatory content, illegal goods or services, or advertising that the law bans or restricts.", "Property, finance, medical, education and recruitment ads must carry the registrations and disclosures the law requires.", "We will ask you before making any change that alters the meaning of your ad.", "Names, numbers and addresses printed in your ad become public."])
   + POL("Documents", "Some ads, such as name change and public notices, need supporting documents. We may ask for identity proof or other papers. We do not send the ad until we have them, which can move the publishing date. You confirm that every document is genuine.")
   + POL("Price and payment", ["You pay in full, in advance, in Indian Rupees. GST is charged as shown before you pay.", "Rates can change. The price shown when you confirm applies to that booking.", "If we showed a wrong price by mistake, we contact you first. You can pay the correct price or cancel for a full refund.", "Payments are handled by our payment gateway. We do not store your card or bank details."])
   + POL("Cancellation, refunds and printing mistakes", `Our <a href="refund-policy.html">refund policy</a> applies and is part of these terms.`)
   + POL("Your information", "We use your details to process the booking, check documents, issue the invoice and help you. We share what is needed with the newspaper and the payment gateway, and where the law requires it. We do not sell your personal data. We may contact you about your booking by phone, email, SMS or WhatsApp. To see, correct or delete your details, email us.")
   + POL("Limits of our responsibility", ["We do not promise any response, sale or other result from an ad.", "We do not verify the claims made in advertisers' ads.", "We are not liable for indirect loss, such as lost profit or opportunity.", "Our total liability for a booking is limited to the amount you paid for it.", "We are not liable for delays caused by events outside our control, such as natural disasters, strikes, government orders or a suspended edition. We offer the next available date or a refund.", "Nothing here removes rights you have under consumer protection law."])
   + POL("Your responsibility", "You agree to cover claims, losses and costs that arise from your ad content, your documents or your breaking these terms.")
   + POL("Misuse", "Do not try to break into the site, disrupt it, collect data from it by automated means or pretend to be someone else. We may refuse or cancel bookings for misuse, unlawful content or forged documents.")
   + POL("Law and changes", "Indian law applies, and the courts of Gujarat have jurisdiction, without affecting your right to approach a consumer commission. We may update these terms; the terms in force when you book apply to that booking.")
   + POL("Complaints and contact", "Email a.massociates82@gmail.com or call +91 98792 07132. Our desk is open Monday to Saturday, 10 am to 7 pm.")
   + `</div></section>`,
});

/* ---- privacy policy: must match what the code collects; have a lawyer review before launch ---- */
page("privacy-policy.html", {
  title: "Privacy Policy | Ads2AM",
  desc: "What Ads2AM collects when you book a newspaper ad, who receives it and what you can ask us to do.",
  body: hero([["Home", "index.html"], ["Privacy policy"]], "Privacy policy", "What we collect, why, and who receives it. Last updated 9 December 2026.", "")
   + `<section><div class="wrap" style="max-width:820px">`
   + POL("Who we are", "Ads2AM is operated by A &amp; M Associates (ads2am.com), GSTIN 24AEOPV8911M1ZP. Read this with our <a href=\"terms.html\">terms and conditions</a>.")
   + POL("What we collect", ["Your name, mobile number, WhatsApp number if different, and email address.", "Your ad: text, artwork, category, newspapers, editions and dates.", "Your GSTIN, if you give it for the invoice.", "Documents or proof that some ads need, such as an affidavit or court order.", "Payment status, method and reference. Card, UPI and bank details are entered with our payment gateway; we do not store them.", "What you send us when you ask for help or a quote.", "Your internet (IP) address, used to limit abuse of the site."])
   + POL("Why we use it", "To book and publish your ad, check documents, take payment and make refunds, issue invoices, tell you about your booking, answer you, prevent misuse and meet our legal duties. We use it with your consent or where the law allows.")
   + POL("Your ad becomes public", "Anything printed in your ad, such as a name, phone number, address or photo, is published in the newspaper and its e-paper. We cannot withdraw it after publication. Have permission before including another person's details.")
   + POL("Who receives it", ["The newspapers you book.", "Razorpay, for payments.", "Services that store our data and files, host the site, and send our email and WhatsApp messages.", "Google, when you use the typing tool for Indian languages: the words you type are sent to its Input Tools service. Our pages also load fonts from Google.", "Government or legal authorities, when the law requires it.", "We do not sell your personal data."])
   + POL("Storage in your browser", "We use your browser's local storage to remember your language, theme and an unfinished booking. Clearing your browser data removes them. The payment gateway may set its own cookies.")
   + POL("Analytics", "We use Google Tag Manager and Google Analytics to see how the site is used, such as which pages are visited and which newspaper, city or category buttons are tapped, so we can improve it. Google sets cookies for this and receives your device, browser and approximate location. We do not send your name, phone number, email address or ad text to Google Analytics. You can block these cookies in your browser settings or with Google's opt-out add-on at <a href=\"https://tools.google.com/dlpage/gaoptout\" rel=\"noopener\">tools.google.com/dlpage/gaoptout</a>.")
   + POL("How long we keep it", "We keep booking, invoice, payment and document records as long as needed for your booking and as tax, accounting and other laws require.")
   + POL("Security", "We take reasonable steps to protect your data and limit who can see it. No website or system is completely secure.")
   + POL("Your choices", "You can ask to see, correct or delete your data, or withdraw consent. We may need to confirm who you are, and may have to keep records the law requires. Withdrawing consent can stop us completing a booking. You may also complain to the Data Protection Board of India.")
   + POL("Children", "Our service is for people aged 18 and over.")
   + POL("Changes", "We post changes on this page with a new date.")
   + POL("Contact and complaints", "Email a.massociates82@gmail.com or call +91 98792 07132. Our desk is open Monday to Saturday, 10 am to 7 pm.")
   + `</div></section>`,
});

/* ---- about and contact ---- */
const ADDRESS = "E/146, 1st floor, SUMEL-11, above Torrent Power Office, near Namaste Circle, Shahibaug, Ahmedabad 380 004";
page("about.html", {
  title: "About Us | Ads2AM",
  desc: "Ads2AM books newspaper ads across Gujarat. Run by A & M Associates, Ahmedabad.",
  body: hero([["Home", "index.html"], ["About us"]], "About us", "Newspaper ad booking for classified, display and legal notices across Gujarat.", "")
   + `<section><div class="wrap" style="max-width:820px">`
   + POL("Who we are", "Ads2AM is the dedicated online newspaper classified booking portal operated by A &amp; M Associates, an Ahmedabad advertising agency working since 2009. Designed to make print advertising fast, transparent, and accessible 24/7, we help individuals, families, and businesses publish verified classified and display ads across Gujarat’s most-read newspapers—including Gujarat Samachar, Sandesh, and Divya Bhaskar—as well as national dailies across India. Whether you need to publish a Name Change notice, Matrimonial listing, Property ad, or Obituary, our team ensures accurate formatting, timely newspaper submission, and complete billing support.")
   + POL("Registration", "A &amp; M Associates (ads2am.com), Ahmedabad. GSTIN 24AEOPV8911M1ZP.")
   + POL("What we do", ["Book text classified, classified display and display ads.", "Cover Gujarati and English newspapers across Gujarat.", "Help you write your ad and check the documents a notice needs."])
   + POL("Talk to us", `See our <a href="contact.html">contact details</a>.`)
   + `</div></section>`,
});
page("contact.html", {
  title: "Contact Us | Ads2AM",
  desc: "Call, email, WhatsApp or visit Ads2AM in Shahibaug, Ahmedabad.",
  body: hero([["Home", "index.html"], ["Contact"]], "Contact", "Our desk is open Monday to Saturday, 10 am to 7 pm.", "")
   + `<section><div class="wrap" style="max-width:820px">`
   + POL("Operated by", "Ads2AM is operated by A &amp; M Associates, Ahmedabad.")
   + POL("Phone and WhatsApp", `<a href="tel:+919879207132">+91 98792 07132</a> · <a href="https://wa.me/919879207132">Open WhatsApp</a>`)
   + POL("Email", `<a href="mailto:a.massociates82@gmail.com">a.massociates82@gmail.com</a>`)
   + POL("Office", ADDRESS)
   + `</div></section>`,
});

/* ---- city and city x category pages ---- */
// ideas for what to book, per city: no claims about local offices or volumes, only what the page can honestly offer
const LOCAL = {
  Surat: "Hiring for a textile or diamond unit, publishing a property notice or announcing a name change? Book it online and it runs in tomorrow's Surat edition.",
  Vadodara: "Industrial and pharma hiring, property and legal notices, name changes and to-let ads can all be booked online for the Vadodara (Baroda) edition, without an office visit.",
  Rajkot: "Besna and shraddhanjali notices, engineering jobs, property caution notices and matrimonials can be booked here for the Rajkot edition, in one order with one payment.",
};
for (const city of CITIES) {
  const papers = P.filter(p => bookable(p.name) && p.cities.includes(city)), cs = slug(city);
  page(`newspaper/city/${cs}/index.html`, {
    title: `Newspaper Ad Agency in ${city} | Classified & Display Rates | Ads2AM`,
    desc: `Book newspaper ads in ${city} across ${papers.map(p => p.name).join(", ")} at official card rates.${city === "Ahmedabad" ? " Visit our Shahibaug desk or book online." : " Book online and pay securely."}`,
    body: hero([["Home", "index.html"], ["Cities", "index.html#cities"], [city]], `Book newspaper ads in ${esc(city)} at card rates`,
      `${papers.length} newspapers publish ${an(city)} ${esc(city)} edition. Pick what you want to announce to compare rates.`,
      `<button class="btn primary" data-city="${esc(city)}">Book an ad in ${esc(city)}</button>`)
      + (LOCAL[city] ? `<section><div class="wrap"><p class="lead">${esc(LOCAL[city])}</p></div></section>` : "")
      + `<section><div class="wrap"><h2>Choose a category</h2><div class="cats">${CATS.map(c => `<a class="cat" href="newspaper/city/${cs}/${slug(c)}.html"><span class="cico"><svg class="i"><use href="#i-tag"/></svg></span>${esc(c)}</a>`).join("")}</div></div></section>`
      + `<section style="background:var(--soft)"><div class="wrap"><h2>Newspapers in ${esc(city)}</h2><div class="plist">${papers.map(p => `<div class="pitem"><div><strong><a href="newspaper/${slug(p.name)}.html">${esc(p.name)}</a></strong><small>${p.lang} · <span data-rate-label="${esc(p.name)}|${esc(city)}">${rateLabel(p, city)}</span></small></div><button class="btn sm" data-paper="${esc(p.name)}" data-city="${esc(city)}">Book</button></div>`).join("")}</div></div></section>`
      + sec("how"),
  });
  for (const cat of CATS) {
    const rows = papers.map(p => ({ p, q: quote({ paper: p.name, city, cat, type: "ct", text: "w ".repeat(10), enh: [], dates: [1], w: 4, h: 5 }) })).sort((a, b) => (a.q ? a.q.sub : 1e12) - (b.q ? b.q.sub : 1e12));
    const priced = rows.filter(r => r.q), lo = priced[0], hi = priced[priced.length - 1];
    const lc = cat.toLowerCase();
    const g = GUIDE[cat] || GUIDE._;
    const from = lo ? ` from ${inr(lo.q.sub)} for 10 words` : "";
    const SEO = { // hand-written titles for the high-intent legal categories; prices come from the rate table
      "Name change": { title: `Name Change Newspaper Ad Booking in ${city} | Ads2AM`, h1: `Name change newspaper ad booking in ${esc(city)}`, desc: `Book a name change ad for the Gazette, passport or PAN in ${city} newspapers${from}. Free drafting and online payment.` },
      "Recruitment": { title: `Recruitment & Job Vacancy Ad Booking in ${city} | Ads2AM`, h1: `Recruitment and job vacancy ad booking in ${esc(city)}`, desc: `Hire staff in ${city}: book situation vacant text ads or boxed display job ads${from}, at official card rates.` },
      "Matrimonial": { title: `Matrimonial Newspaper Ad Booking in ${city} | Bride & Groom Wanted | Ads2AM`, h1: `Matrimonial newspaper ad booking in ${esc(city)}`, desc: `Book bride wanted and groom wanted ads in ${city} newspapers${from}, including Sunday matrimonial editions. Free Gujarati translation.` },
      "Obituary": { title: `Obituary & Besna Newspaper Ad Booking in ${city} | Ads2AM`, h1: `Obituary, besna and shraddhanjali ad booking in ${esc(city)}`, desc: `Publish besna, sad demise and shraddhanjali ads with a photo in ${city} newspapers. Call +91 98792 07132 for urgent next-day bookings.` },
      "Public notice": { title: `Public Notice & Legal Ad Booking in ${city} | Ads2AM`, h1: `Legal and public notice ad booking in ${esc(city)}`, desc: `Book public, property, lost document and legal notices in English and Gujarati newspapers in ${city}${from}. Free drafting of the format.` },
    }[cat];
    page(`newspaper/city/${cs}/${slug(cat)}.html`, {
      title: SEO ? SEO.title : `${cat} Ads in ${city}: Rates | Ads2AM`,
      noindex: !INDEX_CITIES.includes(city),
      // no prices here: the admin can change rates at runtime, and markup must not disagree with checkBooking
      schema: { "@type": "Service", name: `${cat} ads in ${city} newspapers`, serviceType: `${cat} newspaper advertisement`, areaServed: { "@type": "City", name: city }, provider: { "@id": `${SITE_URL}/#business` }, url: `${SITE_URL}/newspaper/city/${cs}/${slug(cat)}.html` },
      desc: SEO ? SEO.desc : `Publish ${an(lc)} ${lc} ad in ${city}. Compare ${rows.length} newspapers${from}, then book and pay online.`,
      body: hero([["Home", "index.html"], [city, `newspaper/city/${cs}/index.html`], [cat]], SEO ? SEO.h1 : `${esc(cat)} ads in ${esc(city)} newspapers`,
        `Book ${an(lc)} ${esc(lc)} ad in any of ${rows.length} papers with ${an(city)} ${esc(city)} edition. We write it, translate it and add the published clipping to your booking.`,
        `<button class="btn primary" data-cat="${esc(cat)}" data-city="${esc(city)}">Book ${an(lc)} ${esc(lc)} ad</button><a class="btn" href="#ccRates">Compare rates</a>`)
        + `<section style="padding:28px 0;border-bottom:1px solid var(--line)"><div class="wrap grid4" style="grid-template-columns:repeat(4,1fr)">
 <div><b style="font:700 18px Outfit">We write it</b><p class="muted sm" style="margin:2px 0 0">Free drafting for your ${esc(lc)} ad.</p></div>
 <div><b style="font:700 18px Outfit">We translate it</b><p class="muted sm" style="margin:2px 0 0">Into the paper's own language.</p></div>
 <div><b style="font:700 18px Outfit">We prove it ran</b><p class="muted sm" style="margin:2px 0 0">E-paper clipping on every date.</p></div>
 <div><b style="font:700 18px Outfit">Book by 4 pm</b><p class="muted sm" style="margin:2px 0 0">Most editions run it tomorrow.</p></div></div></section>`
        + `<section id="ccRates"><div class="wrap">
 <div class="head"><div><h2>${esc(cat)} ad rates in ${esc(city)}</h2><p class="muted" style="margin:0">Prices for a 10-word text ad per insertion, before GST.${["Astrology","Business","Retail","Services","Education","Computers"].includes(cat) ? " Commercial rates apply to this category where the paper has them." : ""}</p></div>
  <div class="seg" role="group" aria-label="Sort newspapers"><button class="segb" aria-pressed="true" data-sort="price">Lowest price</button><button class="segb" aria-pressed="false" data-sort="reach">English first</button></div></div>
 <p>In ${esc(city)}, ${rows.length} newspapers take ${esc(lc)} ads: ${rows.map(({ p }) => `${esc(p.name)} at <span data-rate-label="${esc(p.name)}|${esc(city)}|${esc(cat)}">${rateLabel(p, city, "ct", cat)}</span>`).join(", ")}.${LOCAL[city] ? " " + esc(LOCAL[city]) : ""}</p>
 <div class="tbl"><table><thead><tr><th>Newspaper</th><th>Language</th><th>Rate</th><th>Min. words</th><th>10-word ad</th><th></th></tr></thead><tbody id="ccTable">${rows.map(({ p, q }) => `<tr data-price="${q ? Math.round(q.sub) : 1e12}" data-lang="${p.lang}"><td><b>${esc(p.name)}</b></td><td>${p.lang}</td><td class="num" data-rate-label="${esc(p.name)}|${esc(city)}|${esc(cat)}">${rateLabel(p, city, "ct", cat)}</td><td class="num">${minWords(p, city, cat) || "-"}</td><td class="num"><b data-quote="${esc(p.name)}|${esc(city)}|${esc(cat)}">${q ? inr(q.sub) : "On request"}</b></td><td><button class="btn sm primary" data-paper="${esc(p.name)}" data-city="${esc(city)}" data-cat="${esc(cat)}" data-type="ct">${q ? "Book" : "Get a quote"}</button></td></tr>`).join("")}</tbody></table></div>
 <p class="muted sm" style="margin-top:12px">Indicative rates. You see the exact price for your ad before you pay.${GUIDE_LINK[cat] ? ` Need the wording? Read <a href="guides/${GUIDE_LINK[cat]}.html">our guide with a ready format</a>.` : ""}</p>
</div></section>`
        + `<section style="background:var(--soft)"><div class="wrap split">
 <div><h2>How the price is worked out</h2><ul class="ticks" style="margin-top:16px">
  <li><svg class="i"><use href="#i-check"/></svg><span><b>Rate per word or line</b> set by the newspaper for its ${esc(city)} edition.</span></li>
  <li><svg class="i"><use href="#i-check"/></svg><span><b>Minimum length:</b> shorter ads are charged at the paper's minimum.</span></li>
  <li><svg class="i"><use href="#i-check"/></svg><span><b>Extras</b> such as bold, a tick mark, background colour or a border add a percentage.</span></li>
  <li><svg class="i"><use href="#i-check"/></svg><span><b>GST at 5%</b> is added. The total is shown before you pay.</span></li></ul></div>
</div></section>`
        + `<section><div class="wrap split">
 <div><h2>Before you book ${an(lc)} ${esc(lc)} ad</h2><ul class="ticks" style="margin-top:16px">${g.map(t => `<li><svg class="i"><use href="#i-check"/></svg><span>${t}</span></li>`).join("")}</ul></div>
 <div class="box"><h3>One booking for every paper</h3><p class="muted">Pick several ${esc(city)} newspapers in the booking form and they share one payment, one invoice and one set of dates. Not sure which to choose? Call us and we'll suggest the best mix for your budget.</p><button class="btn primary" data-cat="${esc(cat)}" data-city="${esc(city)}">Start booking</button></div>
</div></section>`
        + faq(`${esc(cat)} ads in ${esc(city)}: questions`, [
          [`How much does ${an(lc)} ${esc(lc)} ad cost in ${esc(city)}?`, lo ? `A 10-word ad costs between ${inr(lo.q.sub)} and ${inr(hi.q.sub)} per insertion before GST, depending on the newspaper.` : "Rates for this category are confirmed by our desk. Request a quote and we reply within the working day."],
          ["When is the booking deadline?", "Usually 4 pm the day before for text ads. Sunday editions close one or two days earlier, so book ahead for weekend dates."],
          [cat === "Matrimonial" || cat === "Obituary" || cat === "Remembrance" ? "Can I add a photo?" : "Can I make my ad stand out?", cat === "Matrimonial" || cat === "Obituary" || cat === "Remembrance" ? "Yes, as a boxed classified display ad charged per sq. cm. Choose Classified display in the booking form and upload the photo." : "Yes. Add bold text, a tick mark, a background colour or a border, or book a boxed ad with your logo."],
          ["Can you translate my ad?", "Yes. Write it in English and our desk translates it into Gujarati for free, and shows you the proof first."],
        ])
        + `<section style="background:var(--soft)"><div class="wrap split"><div><h2>Other ads in ${esc(city)}</h2><div class="links" style="columns:2 140px">${CATS.filter(c => c !== cat).map(c => `<a href="newspaper/city/${cs}/${slug(c)}.html">${esc(c)}</a>`).join("")}</div></div>
<div><h2>${esc(cat)} ads in other cities</h2><div class="links" style="columns:2 140px">${CITIES.filter(c => c !== city).map(c => `<a href="newspaper/city/${slug(c)}/${slug(cat)}.html">${esc(c)}</a>`).join("")}</div></div></div></section>`,
    });
  }
}

/* ---- one page per newspaper: its editions and its own rates, straight from pricing.js ---- */
for (const p of P) {
  const ps = slug(p.name), cities = p.cities.filter(c => c !== "All Gujarat"), home = cities[0];
  const rows = CATS.map(cat => ({ cat, q: bookable(p.name) ? quote({ paper: p.name, city: home, cat, type: "ct", text: "w ".repeat(10), enh: [], dates: [1], w: 4, h: 5 }) : null }));
  const lo = rows.filter(r => r.q).sort((a, b) => a.q.sub - b.q.sub)[0];
  page(`newspaper/${ps}.html`, {
    title: `${p.name} Classified & Display Ad Rates | Online Booking | Ads2AM`,
    desc: `Book a classified ad in ${p.name} (${p.lang}). ${cities.length > 1 ? `${cities.length} Gujarat editions` : `${home} edition`}${lo ? `, from ${inr(lo.q.sub)} for 10 words` : ""}.`,
    schema: { "@type": "Service", name: `${p.name} newspaper ad booking`, serviceType: "Newspaper advertisement", areaServed: cities.map(c => ({ "@type": "City", name: c })), provider: { "@id": `${SITE_URL}/#business` }, url: `${SITE_URL}/newspaper/${ps}.html` },
    body: hero([["Home", "index.html"], ["Newspapers", "index.html#cities"], [p.name]], `${esc(p.name)} newspaper ad booking and card rates`,
      `${esc(p.name)} is ${an(p.lang)} ${p.lang} newspaper with ${cities.length > 1 ? `editions in ${cities.map(esc).join(", ")}${p.cities.includes("All Gujarat") ? " and an all-Gujarat package" : ""}` : `its edition in ${esc(home)}`}. ${bookable(p.name) ? "See the rate for your category and book online." : "Our desk confirms the rate for each ad; send a quote request."}`,
      `<button class="btn primary" data-paper="${esc(p.name)}" data-city="${esc(home)}">${bookable(p.name) ? "Book" : "Get a quote"} in ${esc(p.name)}</button>`)
      + `<section><div class="wrap"><div class="head"><div><h2>${esc(p.name)} rates in ${esc(home)}</h2><p class="muted" style="margin:0">10-word text ad, one insertion, before GST.</p></div></div>
 <div class="tbl"><table><thead><tr><th>Category</th><th>Rate</th><th>10-word ad</th></tr></thead><tbody>${rows.map(({ cat, q }) => `<tr><td><a href="newspaper/city/${slug(home)}/${slug(cat)}.html">${esc(cat)}</a></td><td class="num" data-rate-label="${esc(p.name)}|${esc(home)}|${esc(cat)}">${rateLabel(p, home, "ct", cat)}</td><td class="num"><b ${q ? `data-quote="${esc(p.name)}|${esc(home)}|${esc(cat)}"` : ""}>${q ? inr(q.sub) : "On request"}</b></td></tr>`).join("")}</tbody></table></div>
 <p class="muted sm" style="margin-top:12px">Indicative rates. You see the exact price for your ad before you pay.</p></div></section>`
      + `<section style="background:var(--soft)"><div class="wrap"><h2>${esc(p.name)} editions</h2><div class="links" style="columns:2 160px">${cities.map(c => `<a href="newspaper/city/${slug(c)}/index.html">${esc(p.name)} ${esc(c)}</a>`).join("")}</div></div></section>`,
  });
}

/* ---- landing page for paid search: one screen, two buttons, today's rates. noindex so it never competes with the home page ---- */
{
  const wa = "https://wa.me/919879207132?text=" + encodeURIComponent("Hi Ads2AM, I want to book a newspaper ad.");
  const top = ["Sandesh", "Gujarat Samachar", "Divya Bhaskar", "Times of India"].map(n => P.find(p => p.name === n)).filter(Boolean);
  const cats = [["Name change", "Name change"], ["Property notice", "Title clear notice"], ["Recruitment", "Recruitment"], ["Besna / obituary", "Obituary"], ["Matrimonial", "Matrimonial"]];
  page("book-now.html", {
    noindex: true,
    title: "Book a Newspaper Ad for Tomorrow | Ads2AM", desc: "Book by 4 pm for tomorrow's paper. Official card rates for Gujarat Samachar, Divya Bhaskar, Sandesh and Times of India. Free drafting and translation.",
    body: hero([], "Publish your newspaper ad tomorrow. Book by 4 pm", "Official card rates for Gujarat Samachar, Divya Bhaskar, Sandesh and Times of India. Free drafting and translation.",
      `<a class="btn primary" href="${wa}">WhatsApp your ad text</a><a class="btn" href="tel:+919879207132">Call the desk: +91 98792 07132</a>`)
      + `<section style="padding:20px 0;border-bottom:1px solid var(--line)"><div class="wrap"><p class="muted" style="margin:0"><b>Trusted since 2009</b> (A &amp; M Associates) · Instant GST invoice · Shahibaug, Ahmedabad</p></div></section>`
      + `<section><div class="wrap"><h2>Rates in Ahmedabad</h2><p class="muted">Text classified, before GST. You see the exact price for your ad before you pay.</p>
 <div class="tbl"><table><thead><tr><th>Newspaper</th><th>Rate</th></tr></thead><tbody>${top.map(p => `<tr><td><b>${esc(p.name)}</b></td><td class="num" data-rate-label="${esc(p.name)}|Ahmedabad">${rateLabel(p, "Ahmedabad")}</td></tr>`).join("")}</tbody></table></div></div></section>`
      + `<section style="background:var(--soft)"><div class="wrap"><h2>What do you want to publish?</h2><div class="ctas">${cats.map(([t, c]) => `<button class="btn" data-cat="${esc(c)}" data-city="Ahmedabad">${esc(t)}</button>`).join("")}</div></div></section>`
      + `<section><div class="wrap"><h2>Our office</h2><p>${ADDRESS}</p><p class="muted">Open Monday to Saturday, 10 am to 7 pm. <a href="https://maps.app.goo.gl/EYXkF9XZoM2uxQuN9">Get directions</a></p></div></section>`,
  });
}

// a copy-ready ad format with a "book this format" button; [ ] parts are the reader's own details
const fmt = (title, text, cat) => `<h2>${title}</h2><p class="box" style="white-space:pre-wrap">${esc(text)}</p><p class="muted sm">Replace every [ ] with your details. Our desk checks the wording before it goes to print.</p><p><button class="btn primary" data-cat="${esc(cat)}" data-city="Ahmedabad">Book this format now</button></p>`;
const guide = (file, { title, desc, h1, lead, cat, html }) => page(`guides/${file}.html`, { title: `${title} | Ads2AM`, desc,
  schema: { "@type": "Article", headline: h1, author: { "@id": `${SITE_URL}/#business` }, publisher: { "@id": `${SITE_URL}/#business` }, url: `${SITE_URL}/guides/${file}.html` },
  body: hero([["Home", "index.html"], [h1]], esc(h1), esc(lead), `<button class="btn primary" data-cat="${esc(cat)}" data-city="Ahmedabad">Book the newspaper ad</button>`)
    + `<section><div class="wrap" style="max-width:860px">${html}<p class="muted sm" style="margin-top:24px">This is general information, not legal advice. Requirements differ by company, office and purpose.</p></div></section>` });

guide("lost-share-certificate-notice", { cat: "Lost share certificate",
  title: "Lost Share Certificate Notice: Format and How to Publish", h1: "How to publish a lost share certificate notice",
  desc: "Steps to get duplicate share certificates in India and a copy-ready newspaper notice format for lost or misplaced share certificates.",
  lead: "Before a company issues duplicate share certificates it usually asks for a newspaper notice. Here are the steps and a format you can copy.",
  html: `<h2>The steps</h2><ol><li>Tell the company or its registrar and transfer agent (RTA) in writing that the certificates are lost, with your folio number.</li><li>Ask them for their list of documents. It usually includes an affidavit, an indemnity bond and ID proof, and sometimes a police complaint.</li><li>Publish the notice in the newspapers they name, often one English and one regional paper.</li><li>Send them the full newspaper pages. Once the claim period passes without objections, they issue duplicates.</li></ol>
${fmt("Notice format", "NOTICE\\n[COMPANY NAME] LIMITED\\nRegd. Office: [ADDRESS]\\nNotice is hereby given that the following share certificate(s) have been reported lost/misplaced and the holder(s) have applied to the Company for issue of duplicate certificate(s):\\nFolio No.: [FOLIO]  Certificate No(s).: [NUMBERS]  Distinctive Nos.: [FROM] to [TO]  No. of shares: [COUNT]\\nName of holder(s): [NAME(S)]\\nAny person having a claim in respect of the said shares should lodge it with the Company or its Registrar, [RTA NAME AND ADDRESS], within [15] days of this notice, failing which the Company will proceed to issue duplicate certificate(s).\\nPlace: [CITY]  Date: [DATE]  [HOLDER NAME]", "Lost share certificate")}
<p>Use the number of days and the wording your company or RTA gives you if they differ. <a href="newspaper/city/ahmedabad/lost-share-certificate.html">See lost share certificate ad rates</a>.</p>` });

guide("property-public-notice-documents", { cat: "Title clear notice",
  title: "Property Public Notice in Ahmedabad: Documents and Format", h1: "Documents for a property public notice in Ahmedabad",
  desc: "What you need before publishing a title clear or property public notice in Ahmedabad, plus a copy-ready notice format.",
  lead: "Before buying property or taking a loan against it, buyers and banks often publish a public notice inviting objections. Here is what to keep ready and a format to start from.",
  html: `<h2>Documents to keep ready</h2><ul><li>The title documents: the current sale deed and the earlier deeds in the chain.</li><li>The land record: 7/12 extract or property card, with survey, block, TP scheme and final plot numbers as they appear in it.</li><li>Names of every current owner exactly as in the documents.</li><li>For a flat or shop: the society or building name, flat number, floor and area.</li><li>The name and address of the advocate who will receive objections.</li></ul>
${fmt("Notice format", "PUBLIC NOTICE\\nNotice is hereby given that my client [BUYER NAME] intends to purchase the property described below from [OWNER NAME(S)], who have represented that the property is free from all encumbrances.\\nAny person having any right, title, interest or claim in the said property by way of sale, mortgage, gift, lease, lien, inheritance or otherwise should inform the undersigned in writing, with documentary proof, within [7] days of this notice, failing which it will be presumed that there is no such claim.\\nSCHEDULE OF PROPERTY: [Survey/Block No., TP Scheme No., Final Plot No., area, village, taluka, district / flat details]\\n[ADVOCATE NAME], Advocate\\n[OFFICE ADDRESS]  [PHONE]\\nDate: [DATE]", "Title clear notice")}
<p>Ask your advocate to finalise the wording; the bank or buyer may name the papers and the number of days. <a href="newspaper/city/ahmedabad/title-clear-notice.html">See title clear notice rates in Ahmedabad</a>.</p>` });

/* ---- name change: the whole process, not just the ad ---- */
page("guides/name-change-process.html", {
  title: "How to Change Your Name in Gujarat: Affidavit, Newspaper Ad, Gazette | Ads2AM",
  desc: "The three steps to a legal name change in Gujarat: an affidavit, a newspaper ad and a Gazette notification. What each needs and what to keep.",
  schema: { "@type": "Article", headline: "How to change your name in Gujarat", author: { "@id": `${SITE_URL}/#business` }, publisher: { "@id": `${SITE_URL}/#business` }, url: `${SITE_URL}/guides/name-change-process.html` },
  body: hero([["Home", "index.html"], ["Name change process"]], "How to change your name in Gujarat",
    "A legal name change has three steps: swear an affidavit, publish it in newspapers, then get it notified in the Gazette. Here is what each step needs.",
    `<button class="btn primary" data-cat="Name change" data-city="Ahmedabad">Book the newspaper ad</button>`)
    + `<section><div class="wrap" style="max-width:860px">
 <h2>1. Swear an affidavit</h2><p>Write an affidavit on non-judicial stamp paper giving your old name, your new name, your address and the reason for the change, and sign it before a notary or an executive magistrate. Keep the original: the newspaper and the Gazette office both ask for a copy.</p>
 <h2>2. Publish it in newspapers</h2><p>Publish a short notice saying you have changed your name, with the old name, the new name and your address. Many offices, including passport offices, ask for one English and one local-language paper. Ask the office you are applying to which papers and editions it accepts before you book.</p>
 <p><a href="newspaper/city/ahmedabad/name-change.html">Compare name change ad rates in Ahmedabad</a> · <a href="gu/name-change.html" lang="gu">નામ બદલવાની જાહેરાત</a></p>
 ${fmt("Newspaper ad format", "CHANGE OF NAME\nI, [OLD NAME], S/o or W/o or D/o [FATHER'S OR HUSBAND'S NAME], residing at [FULL ADDRESS], have changed my name from [OLD NAME] to [NEW NAME] vide affidavit dated [DATE] sworn before [NOTARY / MAGISTRATE], [CITY].", "Name change")}
 ${fmt("ગુજરાતી નમૂનો", "નામ બદલેલ છે\nઆથી જાહેર જનતાને જણાવવાનું કે મેં મારું જૂનું નામ [જૂનું નામ] બદલીને નવું નામ [નવું નામ] રાખેલ છે. સરનામું: [પૂરું સરનામું].", "Name change")}
 <p><b>Documents for the booking:</b> a copy of the notarised affidavit and a government ID such as Aadhaar or PAN.</p>
 <h2>3. Get it notified in the Gazette</h2><p>Apply for publication in the Gazette with the affidavit, both newspaper clippings, ID proof and photos. Residents of Gujarat usually apply to the Gujarat state Gazette; central government employees apply to the Gazette of India through the online e-Gazette portal. Forms and fees change, so check the current requirements with the issuing office before you apply.</p>
 <h2>What to keep</h2><ul class="ticks"><li><svg class="i"><use href="#i-check"/></svg><span>The original affidavit.</span></li><li><svg class="i"><use href="#i-check"/></svg><span>The full newspaper pages with your notice, not just the cutting, and the invoice.</span></li><li><svg class="i"><use href="#i-check"/></svg><span>The Gazette copy once it is published.</span></li></ul>
 <p class="muted sm">This is general information, not legal advice. Requirements differ by purpose and office.</p>
</div></section>`,
});

/* ---- Gujarati pages for what people search, Ahmedabad first. Written by hand, one by one: no mass-produced copies. ---- */
const GU = [
  { file: "name-change", cat: "Name change", sub: "", english: "name-change",
    title: "નામ બદલવાની જાહેરાત બુક કરો: ગુજરાત સમાચાર, દિવ્ય ભાસ્કર, સંદેશ", h1: "ગુજરાતનાં અખબારોમાં નામ બદલવાની જાહેરાત (Name change ad)",
    lead: "ગુજરાતી કે અંગ્રેજી અખબારમાં નામ બદલવાની જાહેરાત ઑનલાઇન બુક કરો. છાપવાના ભાવ પહેલાંથી જુઓ.",
    need: ["એફિડેવિટ અથવા ગેઝેટ નોટિફિકેશન. તેના વિના અખબાર આ જાહેરાત છાપતું નથી.", "જૂનું નામ, નવું નામ અને પૂરું સરનામું.", "તમારો મોબાઇલ નંબર અને ઈમેલ."],
    faq: [["જાહેરાતમાં શું લખવું?", "\"મેં મારું નામ ... થી બદલીને ... રાખેલ છે\" અને સરનામું. \"all purposes\" કે એફિડેવિટની તારીખ લખવાની જરૂર નથી."], ["પાસપોર્ટ માટે કેટલાં અખબારમાં છપાવવું?", "સામાન્ય રીતે એક અંગ્રેજી અને એક સ્થાનિક ભાષાના અખબારમાં છપાવવાનું કહેવાય છે. તમારી પાસપોર્ટ ઑફિસ પાસે પહેલાં ખાતરી કરો."]] },
  { file: "property", cat: "Property", sub: "For rent", english: "property",
    title: "અમદાવાદમાં મકાન ભાડે કે વેચવાની જાહેરાત: અખબાર ભાવ", h1: "મકાન, દુકાન કે ઑફિસ ભાડે આપવાની કે વેચવાની જાહેરાત",
    lead: "અમદાવાદનાં અખબારોમાં પ્રોપર્ટીની ટૂંકી જાહેરાત ઑનલાઇન બુક કરો. શબ્દ પ્રમાણે ભાવ સરખાવો.",
    need: ["ભાડે કે વેચાણ, અને પ્રોપર્ટીનો પ્રકાર: ફ્લેટ, બંગલો, દુકાન, ઑફિસ કે પ્લોટ.", "વિસ્તારનું નામ, જેમ કે બોપલ, સેટેલાઇટ કે નવરંગપુરા.", "સંપર્ક માટે મોબાઇલ નંબર."],
    faq: [["એક જાહેરાતમાં કેટલી પ્રોપર્ટી?", "એક જાહેરાતમાં એક પ્રોપર્ટી. કિંમત લખવાની પરવાનગી ક્લાસિફાઇડમાં નથી."], ["ક્યારે છપાય?", "સામાન્ય રીતે આગલા દિવસે સાંજે 4 વાગ્યા સુધીમાં બુક કરેલી જાહેરાત બીજા દિવસે છપાય છે. રવિવાર માટે વહેલું બુક કરો."]] },
  { file: "besnu", cat: "Obituary", sub: "Besnu (prayer meeting)", english: "obituary",
    title: "બેસણું, ઉત્તરક્રિયા અને શ્રદ્ધાંજલિ જાહેરાત બુકિંગ: ગુજરાત સમાચાર, સંદેશ, દિવ્ય ભાસ્કર", h1: "બેસણું અને શ્રદ્ધાંજલિ જાહેરાત બુકિંગ",
    lead: "બેસણાની વિગત ગુજરાતીમાં લખો અને અમદાવાદના અખબારમાં બુક કરો. ઉતાવળ હોય તો અમને ફોન કરો: +91 98792 07132.",
    need: ["સ્વર્ગસ્થનું પૂરું નામ.", "બેસણાની તારીખ, સમય અને સ્થળ.", "ફોટો સાથેની જાહેરાત માટે સ્પષ્ટ ફોટો."],
    faq: [["ફોટો સાથે છપાય?", "હા. ફોટો સાથે બોક્સ જાહેરાત (Classified display) પસંદ કરો. તેનો ભાવ માપ પ્રમાણે હોય છે."], ["ક્યાં સુધીમાં બુક કરવું?", "બીજા દિવસના અખબાર માટે સાંજે 4 વાગ્યા પહેલાં બુક કરો. મોડું થયું હોય તો ફોન કરો, અમે તપાસીને કહીશું."]] },
  { file: "lost-documents", cat: "Lost documents", sub: "", english: "lost-documents",
    title: "દસ્તાવેજ ખોવાયાની જાહેરાત અમદાવાદ: અખબાર ભાવ", h1: "દસ્તાવેજ ખોવાયાની જાહેરાત",
    lead: "અસલ દસ્તાવેજ, માર્કશીટ કે પ્રમાણપત્ર ખોવાયું હોય તો અખબારમાં નોટિસ બુક કરો.",
    need: ["દસ્તાવેજનો પ્રકાર અને નંબર, જો ખબર હોય.", "ક્યાં અને આશરે ક્યારે ખોવાયું.", "જરૂર હોય તો પોલીસ ફરિયાદની નકલ. કઈ ભાષા અને કેટલાં અખબાર જોઈએ તે માંગનાર સંસ્થા પાસે પૂછો."],
    faq: [["બેંક કયા અખબારમાં છપાવવાનું કહે છે?", "ઘણી સંસ્થાઓ એક અંગ્રેજી અને એક ગુજરાતી અખબાર માંગે છે. તમારી સંસ્થા પાસે લેખિત સૂચના લો."], ["છપાયાનો પુરાવો મળશે?", "છપાયા પછી અમારું ડેસ્ક કટિંગ તમારા બુકિંગમાં ઉમેરે છે. બુકિંગ ટ્રેક પેજ પર જુઓ."]] },
  { file: "recruitment", cat: "Recruitment", sub: "", english: "recruitment",
    title: "અમદાવાદમાં નોકરીની જાહેરાત: અખબાર ક્લાસિફાઇડ ભાવ", h1: "સ્ટાફ જોઈએ છે: નોકરીની જાહેરાત",
    lead: "દુકાન, ઑફિસ કે ફેક્ટરી માટે માણસ જોઈતો હોય તો અખબારમાં ક્લાસિફાઇડ બુક કરો.",
    need: ["કઈ જગ્યા માટે માણસ જોઈએ છે.", "લાયકાત અને અનુભવ, ટૂંકમાં.", "કામનું સ્થળ અને સંપર્ક નંબર."],
    faq: [["કયા દિવસે વધુ વંચાય?", "ઘણાં અખબારોનાં નોકરીનાં પાનાં ચોક્કસ દિવસે આવે છે. તારીખ નક્કી કરતાં પહેલાં અમારા ડેસ્કને પૂછો."], ["બોક્સમાં છપાવી શકાય?", "હા. લોગો કે મોટા અક્ષર માટે બોક્સ જાહેરાત પસંદ કરો."]] },
  { file: "matrimonial", cat: "Matrimonial", sub: "", english: "matrimonial",
    title: "લગ્ન વિષયક (Matrimonial) જાહેરાત બુકિંગ: ભાવ અને નમૂનો", h1: "ગુજરાતનાં અખબારોમાં લગ્ન વિષયક જાહેરાત બુકિંગ",
    lead: "દીકરા કે દીકરી માટે લગ્ન વિષયક જાહેરાત ગુજરાતીમાં લખો અને ઑનલાઇન બુક કરો.",
    need: ["ઉંમર, જ્ઞાતિ, અભ્યાસ અને વ્યવસાય.", "તમને કેવું પાત્ર જોઈએ છે, ટૂંકમાં.", "સંપર્ક નંબર અથવા ઈમેલ."],
    faq: [["સંદેશમાં ક્યારે છપાય?", "સંદેશની લગ્ન વિષયક જાહેરાત રવિવારે ગુજરાતની બધી આવૃત્તિમાં છપાય છે. બે દિવસ વહેલું બુક કરો."], ["મારે અંગ્રેજીમાં લખવું હોય તો?", "લખી શકો. ગુજરાતી અખબાર માટે અમારું ડેસ્ક અનુવાદ કરી આપશે."]] },
];
for (const g of GU) {
  const rel = `gu/${g.file}.html`, english = `newspaper/city/ahmedabad/${g.english}.html`, subs = g.sub;
  const rows = P.filter(p => bookable(p.name) && p.cities.includes("Ahmedabad")).map(p => ({ p, q: quote({ paper: p.name, city: "Ahmedabad", cat: g.cat, type: "ct", text: "w ".repeat(10), enh: [], dates: [1] }) })).sort((a, b) => (a.q ? a.q.sub : 1e12) - (b.q ? b.q.sub : 1e12));
  const sample = sampleAd(g.cat, subs, "gu");
  const book = `<button class="btn primary" data-cat="${esc(g.cat)}" data-city="Ahmedabad">જાહેરાત બુક કરો</button><a class="btn" href="#bhav">ભાવ જુઓ</a>`;
  page(rel, {
    title: g.title + " | Ads2AM", desc: g.lead.replace(/\s*ઉતાવળ.*$/, ""),
    body: hero([["મુખ્ય પાનું", "index.html"], [g.h1]], esc(g.h1), esc(g.lead), book)
      + `<section id="bhav"><div class="wrap gu-page"><div class="head"><div><h2>અમદાવાદ આવૃત્તિના ભાવ</h2><p class="muted" style="margin:0">10 શબ્દની ટેક્સ્ટ જાહેરાત, એક વાર છાપવાનો ભાવ, GST (5%) વગર.</p></div></div>
 <div class="tbl"><table><thead><tr><th>અખબાર</th><th>10 શબ્દનો ભાવ</th></tr></thead><tbody>${rows.map(({ p, q }) => `<tr><td><b>${esc(p.gu || p.name)}</b></td><td class="num"><b ${q ? `data-quote="${esc(p.name)}|Ahmedabad|${esc(g.cat)}"` : ""}>${q ? inr(q.sub) : "ફોન પર પૂછો"}</b></td></tr>`).join("")}</tbody></table></div>
 <p class="muted sm" style="margin-top:12px">ચૂકવતા પહેલાં તમારી જાહેરાતનો ચોક્કસ ભાવ દેખાશે.</p></div></section>`
      + `<section style="background:var(--soft)"><div class="wrap split gu-page"><div><h2>શું તૈયાર રાખવું</h2><ul>${g.need.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
 <div class="box"><h3>બુક કરવાની રીત</h3><ol><li>શ્રેણી અને અખબાર પસંદ કરો.</li><li>જાહેરાત ગુજરાતી કે અંગ્રેજીમાં લખો.</li><li>છાપવાની તારીખ પસંદ કરો.</li><li>UPI, કાર્ડ કે નેટબેંકિંગથી ચૂકવો.</li></ol>${book.split("<a ")[0]}</div></div></section>`
      + (sample ? `<section><div class="wrap gu-page" style="max-width:820px"><h2>નમૂનાની જાહેરાત</h2><p class="box" style="white-space:pre-wrap">${esc(sample)}</p><p class="muted sm">[ ] માં લખેલી વિગત તમારી વિગતથી બદલો.</p></div></section>` : "")
      + `<section><div class="wrap gu-page" style="max-width:820px"><h2>વારંવાર પુછાતા સવાલ</h2>${g.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}<p style="margin-top:24px"><a href="${english}" lang="en">This page in English</a></p></div></section>`,
  });
  // say which pages are the same thing in two languages
  const links = `<link rel="alternate" hreflang="gu" href="${SITE_URL}/${rel}">\n<link rel="alternate" hreflang="en" href="${SITE_URL}/${english}">\n<link rel="alternate" hreflang="x-default" href="${SITE_URL}/${english}">`;
  const out = path.join(SITE, rel), other = path.join(SITE, english);
  fs.writeFileSync(out, fs.readFileSync(out, "utf8").replace(/<html lang="en">/, '<html lang="gu" data-page-lang="gu">').replace(/(<link rel="canonical"[^>]*>)/, (m) => m + "\n" + links));
  if (fs.existsSync(other)) fs.writeFileSync(other, fs.readFileSync(other, "utf8").replace(/(<link rel="canonical"[^>]*>)/, (m) => m + "\n" + links).replace(/(<h2>Other ads in Ahmedabad<\/h2>)/, `<p><a href="../../../gu/${g.file}.html" lang="gu">આ પાનું ગુજરાતીમાં</a></p>$1`));
}

// lastmod is the page's last commit date, or today when it differs from HEAD, so it only moves when the page really changes
const { execFileSync } = require("node:child_process");
const today = new Date().toISOString().slice(0, 10);
const lastmod = r => { const f = path.join("site", r || "index.html");
  try { execFileSync("git", ["diff", "--quiet", "HEAD", "--", f], { cwd: __dirname }); return execFileSync("git", ["log", "-1", "--format=%cs", "--", f], { cwd: __dirname }).toString().trim() || today; } catch { return today; } };
const listed = ["", ...written.filter(r => !hidden.has(r))];
fs.writeFileSync(path.join(SITE, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map(r => `<url><loc>${SITE_URL}/${r}</loc><lastmod>${lastmod(r)}</lastmod></url>`).join("\n")}\n</urlset>\n`);
const titleOf = r => (fs.readFileSync(path.join(SITE, r || "index.html"), "utf8").match(/<title>([^<]*)/) || [])[1];
fs.writeFileSync(path.join(SITE, "llms.txt"), `# Ads2AM\n\n> Book classified and display ads in Gujarat newspapers (Gujarat Samachar, Sandesh, Divya Bhaskar, Times of India and others) at the papers' card rates, with free drafting, translation and online payment. Run by A & M Associates, Ahmedabad. Phone +91 98792 07132.\n\n## Pages\n\n${listed.map(r => `- [${titleOf(r).replace(/\s*\|\s*Ads2AM\s*$/, "").replace(/&amp;/g, "&")}](${SITE_URL}/${r})`).join("\n")}\n`);
console.log(`built ${written.length} pages + sitemap.xml + llms.txt`);
