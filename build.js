// Generates the inner pages from site/index.html (shared header, footer, dialogs, scripts).
// Run after editing index.html, pricing.js or the copy below:  node build.js
const fs = require("node:fs"), path = require("node:path");
const { P, CATS, CITIES_ORDER, GUJARAT, quote, inr, rateLabel, fromLabel, minWords, sampleAd } = require("./site/pricing.js");

const SITE = path.join(__dirname, "site");
const SITE_URL = "https://www.ad2release.com"; // ponytail: set to the real domain before launch
const src = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
const mOpen = src.match(/<main\b[^>]*>/); if (!mOpen) throw new Error("index.html has no <main>");
const head = src.slice(0, mOpen.index), main = src.slice(mOpen.index + mOpen[0].length, src.indexOf("</main>")), tail = src.slice(src.indexOf("</main>") + 7);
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
    .replace(/\b(href|src)="(?!#|https?:|mailto:|tel:|data:|\/|\$\{)([^"]+)"/g, (m, a, v) => `${a}="${up}${v}"`);
}

const written = [];
function page(rel, { title, desc, body }) {
  const up = "../".repeat(rel.split("/").length - 1);
  let h = head
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">\n<link rel="canonical" href="${SITE_URL}/${rel}">`);
  const html = relink(h + mOpen[0] + "\n" + body + "\n</main>" + tail, up);
  const file = path.join(SITE, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  written.push(rel);
}
const hero = (crumbs, h1, lead, ctas) => `<section class="phero"><div class="wrap">
 <nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([t, u]) => u ? `<a href="${u}">${esc(t)}</a> /` : `<span aria-current="page">${esc(t)}</span>`).join(" ")}</nav>
 <h1>${h1}</h1><p class="lead muted">${lead}</p><div class="ctas">${ctas}</div>
</div></section>`;

/* ---- shared blocks for inner pages ---- */
const trust = () => { const a = main.indexOf('<div class="trust">'); return main.slice(a, main.indexOf("</div></div></div>", a) + 18); };
const faq = (title, qa) => `<section id="faq"><div class="wrap" style="max-width:860px"><h2>${title}</h2>${qa.map(([q, a], i) => `<details ${i ? "" : "open"}><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>`;
const steps = (title, list) => `<section style="background:var(--soft)"><div class="wrap"><h2>${title}</h2><div class="grid4" style="grid-template-columns:repeat(${list.length},1fr);margin-top:24px">${list.map(([t, d], i) => `<div class="box"><span class="ico" style="font:700 18px Outfit">${i + 1}</span><h3>${t}</h3><p class="muted sm">${d}</p></div>`).join("")}</div></div></section>`;
const deadline = () => `<section><div class="wrap split" style="align-items:center">
 <div><h2>Book by 5 pm, in print tomorrow</h2><p class="lead muted">For most editions, a text classified that is booked and approved by 5 pm runs in the next morning's paper. Sunday editions and boxed ads need a little more time.</p>
  <div class="units" style="grid-template-columns:repeat(3,1fr)"><div><b>5 pm</b><small>Cutoff for next-day text ads</small></div><div><b>2 days</b><small>Safe lead time for Sunday</small></div><div><b>Same day</b><small>Proof sent to you</small></div></div></div>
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
  ["How soon will my ad appear?", "Text classifieds approved by 5 pm usually run the next morning. Sunday editions close earlier, and boxed ads need a day or two for layout."],
  ["What is the difference between text and boxed classifieds?", "A text classified is plain words, charged by line or word. A boxed (classified display) ad adds a border, logo or photo and is charged per sq. cm."],
  ["How do I know my ad was published?", "Your invoice and published clippings are on the Track booking page."],
];

/* ---- classified booking ---- */
page("newspaper-classified/ad-booking.html", {
  title: "Book a Classified Ad in Any Newspaper | ad2release",
  desc: "Book text and boxed classified ads in 100+ Indian newspapers. Pick a category, write your ad, choose dates and pay online.",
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
  <tr><th>Typical cost</th><td>₹200 to ₹3,500 per insertion</td></tr>
  <tr><th>Next-day cutoff</th><td>About 5 pm, varies by paper</td></tr>
  <tr><th>Languages</th><td>Gujarati and English</td></tr>
  <tr><th>Payment</th><td>UPI, card, netbanking, with GST invoice</td></tr>
  <tr><th>Proof</th><td>E-paper clipping on each date</td></tr>
 </tbody></table></div>
</div></section>`
    + sec("notices") + faq("Classified ad questions", CL_FAQ) + popular(),
});

/* ---- rates & offers ---- */
page("newspaper-classified/rates-offer.html", {
  title: "Newspaper Classified Ad Rates and Offers | ad2release",
  desc: "Check classified ad rates by newspaper, edition and category. Package discounts for booking several editions together.",
  body: hero([["Home", "index.html"], ["Classified ads", "newspaper-classified/ad-booking.html"], ["Rates and offers"]], "Classified ad rates and offers",
    "Choose a format, category, newspaper and edition to see the rate. Book several editions together for a package price.",
    `<button class="btn primary" data-book="ct">Book a classified</button>`)
    + sec("rate-card") + sec("cost") + sec("rates") + sec("faq"),
});

/* ---- display booking ---- */
const DCATS = [["Appointments", "Job openings and walk-ins on the main or careers pages."], ["Retail and sales", "Store openings, festive sales and offers."], ["Education", "Admissions, results and coaching batches."], ["Property", "Project launches and site-visit drives."], ["Financial results", "Quarterly results and statutory company notices."], ["Court notices", "Summons and notices ordered by a court."], ["Obituary", "Larger tributes with a photo on the news pages."], ["Tenders", "Government and corporate tender notices."]];
page("newspaper-display-booking.html", {
  title: "Book a Display Ad in the Newspaper | ad2release",
  desc: "Display ads on the main news pages of Indian newspapers. Compare sizes and estimated costs, then request a quote.",
  body: `<section class="phero"><div class="wrap split" style="align-items:center">
 <div><nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> / <span aria-current="page">Display ads</span></nav>
  <h1>Book a display ad on the news pages</h1><p class="lead muted">From a small strip to a full page. Tell us the paper and section and we send your rate within the working day.</p></div>
 <form class="box" id="dqForm"><h2 style="font-size:22px">Get your rate</h2>
  <label class="f" for="dqPaper">Newspaper</label><select id="dqPaper"></select>
  <label class="f" for="dqCity">City edition</label><select id="dqCity"></select>
  <label class="f" for="dqSec">Page or section</label><select id="dqSec"><option>Main news pages</option><option>City pages</option><option>Business pages</option><option>Sports pages</option><option>Weekend supplement</option></select>
  <button class="btn primary" style="width:100%;margin-top:16px">Get my rate</button></form>
</div></section>` + trust()
    + `<section><div class="wrap"><h2>Why book display ads with us</h2><div class="grid4" style="margin-top:24px">
 <div class="box"><span class="ico"><svg class="i"><use href="#i-tag"/></svg></span><h3>Know the rate first</h3><p class="muted sm">See an estimate for every size before you ask for a quote.</p></div>
 <div class="box"><span class="ico"><svg class="i"><use href="#i-shield"/></svg></span><h3>Card-rate pricing</h3><p class="muted sm">You pay the newspaper's rate. Package deals are passed on to you.</p></div>
 <div class="box"><span class="ico"><svg class="i"><use href="#i-layers"/></svg></span><h3>Right page, right day</h3><p class="muted sm">We advise on page, position and day for the readers you want.</p></div>
 <div class="box"><span class="ico"><svg class="i"><use href="#i-pen"/></svg></span><h3>Design included</h3><p class="muted sm">No artwork? Our designers make it to the paper's exact size.</p></div>
</div></div></section>`
    + `<section id="sizes" style="background:var(--soft)"><div class="wrap">
 <h2>Sizes and estimated cost</h2>
 <p class="muted">Charged per sq. cm. Page, position and colour change the rate, so these are estimates before your quote.</p>
 <div class="seg" role="group" aria-label="Ad size" id="dsTabs"><button class="segb" aria-pressed="true" data-fmt="all">All sizes</button><button class="segb" aria-pressed="false" data-fmt="full">Full page</button><button class="segb" aria-pressed="false" data-fmt="half">Half page</button><button class="segb" aria-pressed="false" data-fmt="quarter">Quarter page</button><button class="segb" aria-pressed="false" data-fmt="strip">Strips</button></div>
 <div class="split" style="margin-top:12px">
  <div class="r3" style="grid-template-columns:1fr 1fr auto;align-items:center;align-self:start">
   <div><label class="sr" for="dsPaper">Newspaper</label><select id="dsPaper"></select></div>
   <div><label class="sr" for="dsCity">Edition</label><select id="dsCity"></select></div>
   <div class="checks"><label><input type="checkbox" id="dsColor"> Colour</label></div>
  </div>
  <div class="tbl box"><table><thead><tr><th>Size</th><th>Before GST</th><th>With GST</th><th></th></tr></thead><tbody id="dsTable"></tbody></table></div>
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
  title: "Manage Your Booking | ad2release",
  desc: "Find your newspaper ad booking with its ID and email. Check status, download invoices and manage dates.",
  body: `<section class="phero"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> / <span aria-current="page">My bookings</span></nav>
 <h1>Manage your booking</h1><p class="lead muted">No password needed. Find your booking with its ID and the email you used.</p></div></section>
<section><div class="wrap split" style="align-items:start">
 <div>
  <form class="box" id="lookForm" novalidate><h2 style="font:700 22px Outfit;margin:0 0 4px">Find my booking</h2><p class="muted sm">Use the Ad ID shown on screen after you booked.</p>
   <label class="f" for="siId">Ad ID</label><input id="siId" placeholder="e.g. A2R-48213" autocomplete="off" style="text-transform:uppercase">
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

const GUIDE = {
  _: ["Keep it short and clear: what, where, price and a contact number.", "Book before the cutoff, usually 5 pm the day before.", "Check names, numbers and dates on the proof before you approve it.", "Weekend editions are read more widely but close earlier."],
  "Matrimonial": ["Sandesh publishes matrimonial ads only on Sunday, across all its Gujarat editions. Book by Thursday or Friday.", "Photos are allowed only in boxed (classified display) ads.", "Include age, profession, community preference if any, and a contact.", "Ads are published under the paper's matrimonial headings, such as Brides Wanted or Grooms Wanted.", "Mention your community or preference so the ad is placed under the right community heading."],
  "Name change": ["Most papers need a copy of your affidavit or gazette notification.", "Publish in one English and one regional paper if your purpose (passport, gazette) asks for it.", "Write old and new names exactly as in your affidavit.", "Keep the clipping: you will need it for official records."],
  "Property": ["State locality, size, price and whether it is for rent or sale.", "Sunday property pages get the most readers.", "Avoid exact flat numbers for safety. A phone number is enough.", "Boxed ads with a photo work well for larger properties."],
  "Recruitment": ["Appointment pages run on Thursday and Saturday in Gujarat Samachar and Divya Bhaskar, and on Tuesday, Thursday and Saturday in Sandesh and Kutchmitra.", "Mention the role, experience needed, location and how to apply.", "Walk-in ads should give the date, time and full address.", "Recruitment is charged at a higher rate in most papers.", "Boxed ads with your logo are easier to spot on busy job pages."],
  "Obituary": ["Besnu and Shraddhanjali ads are sold in fixed sizes (for example 9 × 5 cm) with a charge for each extra sq. cm. Obituary and remembrance ads can include a photo as a boxed ad.", "Many papers accept same-day bookings for next-day obituaries. Call us if urgent.", "Include the name, date and details of the prayer meeting if any.", "We can write the text in the family's language."],
  "Public notice": ["Legal notices often need publication in both an English and a regional paper.", "Use the exact wording given by your lawyer.", "Notices are charged at a special rate.", "Keep the clipping and invoice as proof of publication."],
  "Lost documents": ["Mention the document type, number if known, and where it was lost.", "Banks and registries often ask for the notice in two papers.", "Attach the police complaint number if you have one.", "Keep the clipping for your application."],
  "Tenders": ["Tender notices are charged at a special rate.", "Check the publication date against the tender's opening date.", "Most departments require both an English and a regional paper.", "Send the exact approved text. We do not edit tender wording."],
};
/* ---- refund policy (business terms set by ad2release; have a lawyer review before launch) ---- */
const POL = (h, items) => `<h2 style="font-size:22px;margin-top:32px">${h}</h2>` + (Array.isArray(items) ? `<ul class="ticks" style="display:grid;gap:8px">${items.map(i => `<li><svg class="i"><use href="#i-check"/></svg><span>${i}</span></li>`).join("")}</ul>` : `<p class="muted">${items}</p>`);
page("refund-policy.html", {
  title: "Refund Policy | ad2release",
  desc: "When you can cancel a newspaper ad booking with ad2release, when you get a refund, and how long it takes.",
  body: hero([["Home", "index.html"], ["Refund policy"]], "Refund policy", "How cancellations and refunds work for ads booked through ad2release. Last updated 13 October 2026.", "")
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
   + `</div></section>`,
});

/* ---- city and city x category pages ---- */
for (const city of CITIES) {
  const papers = P.filter(p => p.cities.includes(city)), cs = slug(city);
  page(`newspaper/city/${cs}/index.html`, {
    title: `Newspaper Ads in ${city}: Rates and Booking | ad2release`,
    desc: `Book classified and display ads in ${papers.length} newspapers published in ${city}. Compare rates and book online.`,
    body: hero([["Home", "index.html"], ["Cities", "index.html#cities"], [city]], `Newspaper ads in ${esc(city)}`,
      `${papers.length} newspapers publish a ${esc(city)} edition. Pick what you want to announce to compare rates.`,
      `<button class="btn primary" data-city="${esc(city)}">Book an ad in ${esc(city)}</button>`)
      + `<section><div class="wrap"><h2>Choose a category</h2><div class="cats">${CATS.map(c => `<a class="cat" href="newspaper/city/${cs}/${slug(c)}.html"><span class="cico"><svg class="i"><use href="#i-tag"/></svg></span>${esc(c)}</a>`).join("")}</div></div></section>`
      + `<section style="background:var(--soft)"><div class="wrap"><h2>Newspapers in ${esc(city)}</h2><div class="plist">${papers.map(p => `<div class="pitem"><div><strong>${esc(p.name)}</strong><small>${p.lang} · <span data-rate-label="${esc(p.name)}|${esc(city)}">${rateLabel(p, city)}</span></small></div><button class="btn sm" data-paper="${esc(p.name)}" data-city="${esc(city)}">Book</button></div>`).join("")}</div></div></section>`
      + sec("how"),
  });
  for (const cat of CATS) {
    const rows = papers.map(p => ({ p, q: quote({ paper: p.name, city, cat, type: "ct", text: "w ".repeat(25), enh: [], dates: [1], w: 4, h: 5 }) })).sort((a, b) => (a.q ? a.q.sub : 1e12) - (b.q ? b.q.sub : 1e12));
    const priced = rows.filter(r => r.q), lo = priced[0], hi = priced[priced.length - 1];
    const lc = cat.toLowerCase();
    const g = GUIDE[cat] || GUIDE._;
    page(`newspaper/city/${cs}/${slug(cat)}.html`, {
      title: `${cat} Ads in ${city} Newspapers: Rates and Booking | ad2release`,
      desc: `Publish a ${lc} ad in ${city}. Compare ${rows.length} newspapers${lo ? ` from ${inr(lo.q.sub)} for 25 words` : ""}, then book and pay online.`,
      body: hero([["Home", "index.html"], [city, `newspaper/city/${cs}/index.html`], [cat]], `${esc(cat)} ads in ${esc(city)} newspapers`,
        `Book a ${esc(lc)} ad in any of ${rows.length} papers with a ${esc(city)} edition. We write it, translate it and add the published clipping to your booking.`,
        `<button class="btn primary" data-cat="${esc(cat)}" data-city="${esc(city)}">Book a ${esc(lc)} ad</button><a class="btn" href="#ccRates">Compare rates</a>`)
        + `<section style="padding:28px 0;border-bottom:1px solid var(--line)"><div class="wrap grid4" style="grid-template-columns:repeat(4,1fr)">
 <div><b style="font:700 18px Outfit">We write it</b><p class="muted sm" style="margin:2px 0 0">Free drafting for your ${esc(lc)} ad.</p></div>
 <div><b style="font:700 18px Outfit">We translate it</b><p class="muted sm" style="margin:2px 0 0">Into the paper's own language.</p></div>
 <div><b style="font:700 18px Outfit">We prove it ran</b><p class="muted sm" style="margin:2px 0 0">E-paper clipping on every date.</p></div>
 <div><b style="font:700 18px Outfit">Book by 5 pm</b><p class="muted sm" style="margin:2px 0 0">Most editions run it tomorrow.</p></div></div></section>`
        + `<section id="ccRates"><div class="wrap">
 <div class="head"><div><h2>${esc(cat)} ad rates in ${esc(city)}</h2><p class="muted" style="margin:0">Prices for a 25-word text ad per insertion, before GST.${["Astrology","Business","Retail","Services","Education","Computers"].includes(cat) ? " Commercial rates apply to this category where the paper has them." : ""}</p></div>
  <div class="seg" role="group" aria-label="Sort newspapers"><button class="segb" aria-pressed="true" data-sort="price">Lowest price</button><button class="segb" aria-pressed="false" data-sort="reach">English first</button></div></div>
 <div class="tbl"><table><thead><tr><th>Newspaper</th><th>Language</th><th>Rate</th><th>Min. words</th><th>25-word ad</th><th></th></tr></thead><tbody id="ccTable">${rows.map(({ p, q }) => `<tr data-price="${q ? Math.round(q.sub) : 1e12}" data-lang="${p.lang}"><td><b>${esc(p.name)}</b></td><td>${p.lang}</td><td class="num" data-rate-label="${esc(p.name)}|${esc(city)}|${esc(cat)}">${rateLabel(p, city, "ct", cat)}</td><td class="num">${minWords(p, city, cat) || "-"}</td><td class="num"><b data-quote="${esc(p.name)}|${esc(city)}|${esc(cat)}">${q ? inr(q.sub) : "On request"}</b></td><td><button class="btn sm primary" data-paper="${esc(p.name)}" data-city="${esc(city)}" data-cat="${esc(cat)}" data-type="ct">${q ? "Book" : "Get a quote"}</button></td></tr>`).join("")}</tbody></table></div>
 <p class="muted sm" style="margin-top:12px">Indicative rates. You see the exact price for your ad before you pay.</p>
</div></section>`
        + `<section style="background:var(--soft)"><div class="wrap split">
 <div><h2>How the price is worked out</h2><ul class="ticks" style="margin-top:16px">
  <li><svg class="i"><use href="#i-check"/></svg><span><b>Rate per word or line</b> set by the newspaper for its ${esc(city)} edition.</span></li>
  <li><svg class="i"><use href="#i-check"/></svg><span><b>Minimum length:</b> shorter ads are charged at the paper's minimum.</span></li>
  <li><svg class="i"><use href="#i-check"/></svg><span><b>Extras</b> such as bold, a tick mark, background colour or a border add a percentage.</span></li>
  <li><svg class="i"><use href="#i-check"/></svg><span><b>GST at 5%</b> is added. The total is shown before you pay.</span></li></ul></div>
 <div><h2>Offers</h2><div class="fl" style="margin-top:16px">
  <div class="fi"><span class="ico"><svg class="i"><use href="#i-tag"/></svg></span><div><strong>Bulk booking <span class="off">SAVE MORE</span></strong><p>Booking ten or more insertions together? Ask for the volume rate and we pass on the paper's bulk discount.</p></div></div>
  <div class="fi"><span class="ico"><svg class="i"><use href="#i-layers"/></svg></span><div><strong>English + regional combo <span class="off">12% OFF</span></strong><p>Run the same ad in an English and a regional ${esc(city)} paper in one order and pay once.</p></div></div>
  <div class="fi"><span class="ico"><svg class="i"><use href="#i-clock"/></svg></span><div><strong>Sunday + weekday <span class="off">PACKAGE</span></strong><p>Pair a Sunday insertion with a weekday one for a lower combined rate. Pick both dates in the booking form.</p></div></div></div></div>
</div></section>`
        + `<section><div class="wrap split">
 <div><h2>Before you book a ${esc(lc)} ad</h2><ul class="ticks" style="margin-top:16px">${g.map(t => `<li><svg class="i"><use href="#i-check"/></svg><span>${t}</span></li>`).join("")}</ul></div>
 <div class="box"><h3>One booking for every paper</h3><p class="muted">Pick several ${esc(city)} newspapers in the booking form and they share one payment, one invoice and one set of dates. Not sure which to choose? Call us and we'll suggest the best mix for your budget.</p><button class="btn primary" data-cat="${esc(cat)}" data-city="${esc(city)}">Start booking</button></div>
</div></section>`
        + faq(`${esc(cat)} ads in ${esc(city)}: questions`, [
          [`How much does a ${esc(lc)} ad cost in ${esc(city)}?`, lo ? `A 25-word ad costs between ${inr(lo.q.sub)} and ${inr(hi.q.sub)} per insertion before GST, depending on the newspaper.` : "Rates for this category are confirmed by our desk. Request a quote and we reply within the working day."],
          ["When is the booking deadline?", "Usually 5 pm the day before for text ads. Sunday editions close one or two days earlier, so book ahead for weekend dates."],
          [cat === "Matrimonial" || cat === "Obituary" || cat === "Remembrance" ? "Can I add a photo?" : "Can I make my ad stand out?", cat === "Matrimonial" || cat === "Obituary" || cat === "Remembrance" ? "Yes, as a boxed classified display ad charged per sq. cm. Choose Classified display in the booking form and upload the photo." : "Yes. Add bold text, a tick mark, a background colour or a border, or book a boxed ad with your logo."],
          ["Can you translate my ad?", "Yes. Write it in English and our desk translates it into Gujarati for free, and shows you the proof first."],
        ])
        + `<section style="background:var(--soft)"><div class="wrap split"><div><h2>Other ads in ${esc(city)}</h2><div class="links" style="columns:2 140px">${CATS.filter(c => c !== cat).map(c => `<a href="newspaper/city/${cs}/${slug(c)}.html">${esc(c)}</a>`).join("")}</div></div>
<div><h2>${esc(cat)} ads in other cities</h2><div class="links" style="columns:2 140px">${CITIES.filter(c => c !== city).map(c => `<a href="newspaper/city/${slug(c)}/${slug(cat)}.html">${esc(c)}</a>`).join("")}</div></div></div></section>`,
    });
  }
}

/* ---- Gujarati pages for what people search, Ahmedabad first. Written by hand, one by one: no mass-produced copies. ---- */
const GU = [
  { file: "name-change", cat: "Name change", sub: "", english: "name-change",
    title: "અમદાવાદમાં નામ બદલવાની જાહેરાત: ભાવ અને રીત", h1: "નામ બદલવાની જાહેરાત (Name change ad), અમદાવાદ",
    lead: "ગુજરાતી કે અંગ્રેજી અખબારમાં નામ બદલવાની જાહેરાત ઑનલાઇન બુક કરો. છાપવાના ભાવ પહેલાંથી જુઓ.",
    need: ["એફિડેવિટ અથવા ગેઝેટ નોટિફિકેશન. તેના વિના અખબાર આ જાહેરાત છાપતું નથી.", "જૂનું નામ, નવું નામ અને પૂરું સરનામું.", "તમારો મોબાઇલ નંબર અને ઈમેલ."],
    faq: [["જાહેરાતમાં શું લખવું?", "\"મેં મારું નામ ... થી બદલીને ... રાખેલ છે\" અને સરનામું. \"all purposes\" કે એફિડેવિટની તારીખ લખવાની જરૂર નથી."], ["પાસપોર્ટ માટે કેટલાં અખબારમાં છપાવવું?", "સામાન્ય રીતે એક અંગ્રેજી અને એક સ્થાનિક ભાષાના અખબારમાં છપાવવાનું કહેવાય છે. તમારી પાસપોર્ટ ઑફિસ પાસે પહેલાં ખાતરી કરો."]] },
  { file: "property", cat: "Property", sub: "For rent", english: "property",
    title: "અમદાવાદમાં મકાન ભાડે કે વેચવાની જાહેરાત: અખબાર ભાવ", h1: "મકાન, દુકાન કે ઑફિસ ભાડે આપવાની કે વેચવાની જાહેરાત",
    lead: "અમદાવાદનાં અખબારોમાં પ્રોપર્ટીની ટૂંકી જાહેરાત ઑનલાઇન બુક કરો. શબ્દ પ્રમાણે ભાવ સરખાવો.",
    need: ["ભાડે કે વેચાણ, અને પ્રોપર્ટીનો પ્રકાર: ફ્લેટ, બંગલો, દુકાન, ઑફિસ કે પ્લોટ.", "વિસ્તારનું નામ, જેમ કે બોપલ, સેટેલાઇટ કે નવરંગપુરા.", "સંપર્ક માટે મોબાઇલ નંબર."],
    faq: [["એક જાહેરાતમાં કેટલી પ્રોપર્ટી?", "એક જાહેરાતમાં એક પ્રોપર્ટી. કિંમત લખવાની પરવાનગી ક્લાસિફાઇડમાં નથી."], ["ક્યારે છપાય?", "સામાન્ય રીતે આગલા દિવસે સાંજે 5 વાગ્યા સુધીમાં બુક કરેલી જાહેરાત બીજા દિવસે છપાય છે. રવિવાર માટે વહેલું બુક કરો."]] },
  { file: "besnu", cat: "Obituary", sub: "Besnu (prayer meeting)", english: "obituary",
    title: "બેસણાની જાહેરાત અમદાવાદ: ગુજરાત સમાચાર, સંદેશ, દિવ્ય ભાસ્કર", h1: "બેસણું અને શ્રદ્ધાંજલિની જાહેરાત",
    lead: "બેસણાની વિગત ગુજરાતીમાં લખો અને અમદાવાદના અખબારમાં બુક કરો. ઉતાવળ હોય તો અમને ફોન કરો: +91 98792 07132.",
    need: ["સ્વર્ગસ્થનું પૂરું નામ.", "બેસણાની તારીખ, સમય અને સ્થળ.", "ફોટો સાથેની જાહેરાત માટે સ્પષ્ટ ફોટો."],
    faq: [["ફોટો સાથે છપાય?", "હા. ફોટો સાથે બોક્સ જાહેરાત (Classified display) પસંદ કરો. તેનો ભાવ માપ પ્રમાણે હોય છે."], ["ક્યાં સુધીમાં બુક કરવું?", "બીજા દિવસના અખબાર માટે સાંજે 5 વાગ્યા પહેલાં બુક કરો. મોડું થયું હોય તો ફોન કરો, અમે તપાસીને કહીશું."]] },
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
    title: "લગ્ન વિષયક જાહેરાત અમદાવાદ: ભાવ અને નમૂનો", h1: "લગ્ન વિષયક જાહેરાત (Matrimonial)",
    lead: "દીકરા કે દીકરી માટે લગ્ન વિષયક જાહેરાત ગુજરાતીમાં લખો અને ઑનલાઇન બુક કરો.",
    need: ["ઉંમર, જ્ઞાતિ, અભ્યાસ અને વ્યવસાય.", "તમને કેવું પાત્ર જોઈએ છે, ટૂંકમાં.", "સંપર્ક નંબર અથવા ઈમેલ."],
    faq: [["સંદેશમાં ક્યારે છપાય?", "સંદેશની લગ્ન વિષયક જાહેરાત રવિવારે ગુજરાતની બધી આવૃત્તિમાં છપાય છે. બે દિવસ વહેલું બુક કરો."], ["મારે અંગ્રેજીમાં લખવું હોય તો?", "લખી શકો. ગુજરાતી અખબાર માટે અમારું ડેસ્ક અનુવાદ કરી આપશે."]] },
];
for (const g of GU) {
  const rel = `gu/${g.file}.html`, english = `newspaper/city/ahmedabad/${g.english}.html`, subs = g.sub;
  const rows = P.filter(p => p.cities.includes("Ahmedabad")).map(p => ({ p, q: quote({ paper: p.name, city: "Ahmedabad", cat: g.cat, type: "ct", text: "w ".repeat(25), enh: [], dates: [1] }) })).sort((a, b) => (a.q ? a.q.sub : 1e12) - (b.q ? b.q.sub : 1e12));
  const sample = sampleAd(g.cat, subs, "gu");
  const book = `<button class="btn primary" data-cat="${esc(g.cat)}" data-city="Ahmedabad">જાહેરાત બુક કરો</button><a class="btn" href="#bhav">ભાવ જુઓ</a>`;
  page(rel, {
    title: g.title + " | ad2release", desc: g.lead.replace(/\s*ઉતાવળ.*$/, ""),
    body: hero([["મુખ્ય પાનું", "index.html"], [g.h1]], esc(g.h1), esc(g.lead), book)
      + `<section id="bhav"><div class="wrap gu-page"><div class="head"><div><h2>અમદાવાદ આવૃત્તિના ભાવ</h2><p class="muted" style="margin:0">25 શબ્દની ટેક્સ્ટ જાહેરાત, એક વાર છાપવાનો ભાવ, GST (5%) વગર.</p></div></div>
 <div class="tbl"><table><thead><tr><th>અખબાર</th><th>25 શબ્દનો ભાવ</th></tr></thead><tbody>${rows.map(({ p, q }) => `<tr><td><b>${esc(p.gu || p.name)}</b></td><td class="num"><b ${q ? `data-quote="${esc(p.name)}|Ahmedabad|${esc(g.cat)}"` : ""}>${q ? inr(q.sub) : "ફોન પર પૂછો"}</b></td></tr>`).join("")}</tbody></table></div>
 <p class="muted sm" style="margin-top:12px">ચૂકવતા પહેલાં તમારી જાહેરાતનો ચોક્કસ ભાવ દેખાશે.</p></div></section>`
      + `<section style="background:var(--soft)"><div class="wrap split gu-page"><div><h2>શું તૈયાર રાખવું</h2><ul>${g.need.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
 <div class="box"><h3>બુક કરવાની રીત</h3><ol><li>શ્રેણી અને અખબાર પસંદ કરો.</li><li>જાહેરાત ગુજરાતી કે અંગ્રેજીમાં લખો.</li><li>છાપવાની તારીખ પસંદ કરો.</li><li>UPI, કાર્ડ કે નેટબેંકિંગથી ચૂકવો.</li></ol>${book.split("<a ")[0]}</div></div></section>`
      + (sample ? `<section><div class="wrap gu-page" style="max-width:820px"><h2>નમૂનાની જાહેરાત</h2><p class="box" style="white-space:pre-wrap">${esc(sample)}</p><p class="muted sm">[ ] માં લખેલી વિગત તમારી વિગતથી બદલો.</p></div></section>` : "")
      + `<section><div class="wrap gu-page" style="max-width:820px"><h2>વારંવાર પુછાતા સવાલ</h2>${g.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}<p style="margin-top:24px"><a href="${english}" lang="en">This page in English</a></p></div></section>`,
  });
  // say which pages are the same thing in two languages
  const links = `<link rel="alternate" hreflang="gu" href="${SITE_URL}/${rel}">\n<link rel="alternate" hreflang="en" href="${SITE_URL}/${english}">`;
  const out = path.join(SITE, rel), other = path.join(SITE, english);
  fs.writeFileSync(out, fs.readFileSync(out, "utf8").replace(/<html lang="en">/, '<html lang="gu" data-page-lang="gu">').replace(/(<link rel="canonical"[^>]*>)/, (m) => m + "\n" + links));
  if (fs.existsSync(other)) fs.writeFileSync(other, fs.readFileSync(other, "utf8").replace(/(<link rel="canonical"[^>]*>)/, (m) => m + "\n" + links).replace(/(<h2>Other ads in Ahmedabad<\/h2>)/, `<p><a href="../../../gu/${g.file}.html" lang="gu">આ પાનું ગુજરાતીમાં</a></p>$1`));
}

fs.writeFileSync(path.join(SITE, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["index.html", ...written].map(r => `<url><loc>${SITE_URL}/${r}</loc></url>`).join("\n")}\n</urlset>\n`);
console.log(`built ${written.length} pages + sitemap.xml`);
