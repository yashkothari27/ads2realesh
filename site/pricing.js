/* Shared by the browser (index.html) and server.js — the server recomputes every price from this file.
   Gujarat newspapers only. Rates are taken from each paper's latest rate card supplied by the business
   (see the `from` field). ponytail: move to a Postgres `rates` table (docs/SRS.md) once rates change often. */
const LANGS = ["Gujarati","English"];
const GUJARAT = ["Ahmedabad","Vadodara","Surat","Rajkot","Bhavnagar","Bhuj","All Gujarat"];
const CITIES_ORDER = GUJARAT; // only Gujarat editions are sold

/* Per paper:
   unit  "sqcm" or "colcm" (rates per column-cm are converted with colW, the column width in cm)
   ed    per edition: w = ₹/word (general), c = ₹/word (commercial categories), min = minimum words,
         line = {base, lines, extra, wpl} for papers that charge by line (wpl = words per line, VERIFY),
         cd = classified display rate, da = [B/W, colour] display rate on inside pages,
         pg = explicit page rates {front:[bw,clr], last:[..], third:[..]} when the card lists them,
         ov = category overrides, appt = appointment (recruitment display) rate
   prem  % extra by page when the card gives percentages
   mat   matrimonial classified rate (all editions)
   A missing rate means "on request": the booking is recorded as a quote request, not charged. */

// [centre] = [cd ₹/sq.cm, ₹ per 5 lines, ₹ extra line], general = Services row
const TOI_RATES = {
 "Ahmedabad":[500,850,170], "Mumbai":[1100,4000,800], "Delhi":[750,2800,560], "Bengaluru":[750,1750,350],
 "Chennai":[650,1550,310], "Hyderabad":[550,900,180], "Kolkata":[600,3150,630], "Pune":[300,800,160],
 "Jaipur":[155,470,94], "Lucknow":[410,1400,280], "Chandigarh":[195,580,116], "Bhopal":[175,400,80],
 "Kochi":[115,350,70], "Nagpur":[75,300,60] };
const TOI_CAT = {
 "Property":   {"Bengaluru":[1575,3140,628],"Chennai":[895,2000,400],"Delhi":[1600,6000,1200],"Hyderabad":[650,1000,200],"Mumbai":[1850,5500,1100],"Pune":[525,800,160]},
 "Recruitment":{"Bengaluru":[980,3000,600],"Chennai":[750,1800,360],"Delhi":[1300,4500,900],"Lucknow":[780,1800,360],"Mumbai":[1500,4000,800]},
 "Education":  {"Bengaluru":[980,3000,600],"Chennai":[600,1500,300],"Delhi":[1400,4800,960],"Lucknow":[415,1400,280],"Mumbai":[1200,4500,900]},
 "Business":   {"Bengaluru":[980,3000,600],"Delhi":[1400,5000,1000]},
 "Personal":   {"Ahmedabad":[null,650,130],"Mumbai":[625,1200,240],"Delhi":[500,1250,250],"Kolkata":[325,1599,320],"Bengaluru":[null,850,170],"Bhopal":[175,400,80],"Kochi":[115,350,70]},
};
const TOI_PERSONAL = ["Name change","Personal and greetings","Obituary","Remembrance"];
function TOI_EDITIONS(){
 const L = (r) => r && r[1] ? {line:{base:r[1],lines:5,extra:r[2],cpl:23}} : null;
 const ed = {};
 for (const [c, r] of Object.entries(TOI_RATES)) {
  const ov = {};
  for (const [cat, rows] of Object.entries(TOI_CAT)) if (rows[c]) {
   const cats = cat === "Personal" ? TOI_PERSONAL : [cat];
   for (const k of cats) ov[k] = { ...L(rows[c]), ...(rows[c][0] ? {cd: rows[c][0]} : {}) };
  }
  ed[c] = { line: L(r).line, cd: r[0], ov };
 }
 // Gujarat specifics supplied by the business
 // Times of India is booked in Ahmedabad only: Rs 280 per sq. cm for every category, Rs 335 for Recruitment
 Object.assign(ed["Ahmedabad"], { cd:280, cdPkg:[{w:3,h:5,price:4200}], da:[740,740], appt:335 });
 ed["Ahmedabad"].ov["Title clear notice"] = { cd: 360 };
 // Obituary and Remembrance: one fixed 8 x 5 cm size (280 per sq. cm x 40). The admin can change the price.
 for (const k of ["Obituary","Remembrance"]) ed["Ahmedabad"].ov[k] = { ...ed["Ahmedabad"].ov[k], pkg:{ w:8, h:5, price:11200, fixed:true } };
 return ed;
}
const P = [
 { name:"Gujarat Samachar", gu:"ગુજરાત સમાચાર", lang:"Gujarati", unit:"colcm", colW:3.9, from:"24 Sep 2023",
   enh:{web:{words:7}}, only:["web"], maxWords:50,
   prem:{front:100,last:50,third:25},
   ed:{ "Ahmedabad":{w:40,c:120,min:10,cdPkg:[{w:4,h:3,price:8280}],da:[2760,4320],appt:3400,
          ov:{"Title clear notice":{line:{base:120,lines:1,extra:120,cpl:23}},"Court notice":{cc:480},
              "Obituary":{pkg:{w:8,h:5,price:5100,extra:510,per:"cc",stepCc:2}},
              "Remembrance":{pkg:{w:8,h:5,price:8100,fixed:true}}}},
        "Vadodara":{w:18,min:10,da:[1173,1380]},
        "Surat":{w:21,min:10,da:[1173,1380]},
        "Rajkot":{w:18,min:10,da:[828,999]},
        "Bhavnagar":{w:6,min:25,da:[414,500]},
        "Bhuj":{w:6,min:25,da:[207,300]},
        "All Gujarat":{w:142,min:10,da:[6555,8250],appt:3600} } },
 { name:"Sandesh", gu:"સંદેશ", lang:"Gujarati", unit:"sqcm", colW:3, from:"15 Oct 2023",
   enh:{bg:{pct:50}, web:{words:5}},
   prem:{front:100,last:50,third:25}, mat:{w:30,min:10,note:"Runs in all Gujarat editions, Sunday only"},
   ed:{ "Ahmedabad":{w:25,c:85,min:10,cdPkg:[{w:3,h:4,price:3360}],da:[475,650],appt:325,
          ov:{"Title clear notice":{line:{base:110,lines:1,extra:110,cpl:23}},"Court notice":{cc:360},
              "Obituary":{pkg:{w:8,h:5,price:2900,extra:60,per:"sqcm",stepSq:9}},
              "Remembrance":{pkg:{w:8,h:5,price:4500,extra:100,per:"sqcm",stepSq:9}}}},
        "Vadodara":{w:18,c:20,min:10,cd:150,da:[260,300],appt:150},
        "Surat":{w:20,c:25,min:10,cd:150,da:[260,300],appt:135},
        "Rajkot":{w:18,min:10,cd:95,da:[185,205],appt:90},
        "Bhavnagar":{w:4,min:10,da:[40,55],appt:25},
        "Bhuj":{w:6,min:10,da:[45,65],appt:40},
        "All Gujarat":{w:100,c:160,min:10,cd:465,da:[1060,1460],appt:600} } },
 { name:"Divya Bhaskar", gu:"દિવ્ય ભાસ્કર", lang:"Gujarati", unit:"colcm", colW:3.9, from:"1 Apr 2016",
   enh:{bg:{flat:125}, web:{flat:150}, bold:{flat:50}, tick:{flat:20}},
   prem:{front:100,last:50,third:25}, mat:{w:35,min:10},
   ed:{ "Ahmedabad":{w:40,c:95,min:10,cdPkg:[{w:3,h:5,price:7000}],da:[4320,4320],appt:2050,
          ov:{"Title clear notice":{line:{base:120,lines:1,extra:120,cpl:23}},"Court notice":{cc:350},
              "Obituary":{pkg:{w:8,h:5,price:5000,extra:55,per:"cc",stepCc:2}},
              "Remembrance":{pkg:{w:8,h:5,price:7400,extra:1500,per:"cc",stepCc:2,maxCc:20}}}},
        "Vadodara":{w:18,min:10,cd:375},
        "Surat":{w:22,min:10,cd:330},
        "Rajkot":{w:18,min:10,cd:290},
        "Bhavnagar":{w:6,min:10,cd:160},
        "Bhuj":{w:6,min:10,cd:150},
        "All Gujarat":{w:120,c:165,min:10,cd:1600,da:[8200,8200],appt:2900} } },
/* Times of India. Classified (ROL) is charged per 5 lines + extra line, 23 characters per line.
   Pan-India rows are the main TOI package per centre from TOI "Package Classifieds", effective 1 May 2024;
   Property / Recruitment / Education / Business / Personal use their own rows where TOI lists them. */
 { name:"Times of India", lang:"English", unit:"sqcm", colW:3.17, from:"1 May 2024", prem:{front:100,last:50,third:25},
   ed: TOI_EDITIONS() },
 /* Indian Express Classifieds rate card, effective 1 May 2025: run-on words charged per 20 words + extra word
    (wp), classified display per sq. cm [B/W, colour]. The Gujarat edition is booked as Ahmedabad. */
 { name:"Indian Express", lang:"English", unit:"sqcm", colW:3, from:"1 May 2025",
   enh:{bold:{pct:10}, tick:{flat:50}}, disc:{cats:["Personal and greetings","Obituary","Remembrance"], pct:50},
   mat:{wp:{base:525,words:20,extra:30}},
   ed:{ "Ahmedabad":{wp:{base:105,words:20,extra:10},cd:80,cdClr:90},
        "Mumbai":{wp:{base:410,words:20,extra:30},cd:195,cdClr:205},
        "Chandigarh":{wp:{base:355,words:20,extra:20},cd:160,cdClr:185},
        "Pune":{wp:{base:345,words:20,extra:10},cd:160,cdClr:180},
        "Delhi":{wp:{base:230,words:20,extra:15},cd:130,cdClr:170},
        "Nagpur":{wp:{base:90,words:20,extra:10},cd:55},
        "Lucknow":{wp:{base:45,words:20,extra:10},cd:45,cdClr:70} } },
 { name:"Financial Express", lang:"English", unit:"sqcm", colW:3, from:"1 May 2025",
   enh:{bold:{pct:10}, tick:{flat:50}},
   ed:{ "Mumbai":{wp:{base:265,words:20,extra:10},cd:90},
        "Delhi":{wp:{base:185,words:20,extra:10},cd:50} } },
 { name:"Navgujarat Samay", gu:"નવગુજરાત સમય", lang:"Gujarati", unit:"sqcm", colW:3.17, from:"5 Dec 2026", ed:{ "Ahmedabad":{w:25,min:10} } },
 { name:"Akila", gu:"અકિલા", lang:"Gujarati", unit:"colcm", colW:3.9, from:"1 Jul 2015",
   ed:{ "Rajkot":{da:[140,null],pg:{front:[260,365],last:[210,295],third:[175,null]},
                  ov:{"Court notice":{cd:110},"Public notice":{cd:110}}} } },
 { name:"Phulchhab", gu:"ફૂલછાબ", lang:"Gujarati", unit:"colcm", colW:3.74, from:"15 Apr 2022",
   ed:{ "Rajkot":{line:{base:30,lines:3,extra:10,wpl:2},cd:400,da:[400,600],pg:{front:[800,1000],last:[600,800],third:[null,700]}} } },
 { name:"Kutchmitra", gu:"કચ્છમિત્ર", lang:"Gujarati", unit:"colcm", colW:3.85, from:"1 Jun 2021",
   prem:{third:25},
   ed:{ "Bhuj":{line:{base:700,lines:3,extra:100,wpl:4},cd:400,da:[400,600],pg:{front:[800,1000],last:[600,850]},appt:360,
                ov:{"Public notice":{cd:220},"Court notice":{cd:220}}} } },
].map(p => JSON.parse(JSON.stringify({ ...p, cities: CITIES_ORDER.filter(c => p.ed[c]) }))).filter(p => p.cities.length); // the copy leaves no two entries sharing an object; no Gujarat edition, not sold

const CATS = ["Name change","Matrimonial","Property","Recruitment","Obituary","Remembrance","Public notice","Court notice","Title clear notice","Finance and loans","Medical","Lost and found","Lost documents","Lost share certificate","Business","Personal and greetings","Vehicles","Education","Travel","To let","Tenders","Astrology","Retail","Services","Marriage bureau","Situation wanted","Announcement","Computers","Wedding services","Sale","Purchase"];
// categories the papers bill at their "commercial" word rate where one exists
// business categories: business, tours and travels, astrology, finance, loans, medical, education, hotel for sale
const COMMERCIAL = new Set(["Business","Travel","Astrology","Finance and loans","Medical","Education"]);
const TYPES = {ct:{n:"Classified text",d:"Per word or line, in the classifieds pages",ico:"i-text"},cd:{n:"Classified display",d:"Boxed, with logo or photo, per sq. cm",ico:"i-box"},da:{n:"Display ad",d:"Main news pages, per sq. cm",ico:"i-img"}};
const PAGES = {inside:"Inside page",third:"Third page",last:"Last page",front:"Front page"};
// extras: [id, label, default % on the ad] — papers with their own card override this in p.enh
const ENH = [["bold","Bold text",15],["tick","Star, tick, heart or arrow",10],["bg","Yellow background",25],["web","Website / email ID",0],["border","Border",20]];
// a paper with "only" prints no other extra
const offers = (name, id) => { const p = P.find(x=>x.name===name); return !!p && (!p.only || p.only.includes(id)); };
const CUTOFF_DAYS = 1, CUTOFF_HOUR = 16, GST = 0.05;
// a paper with "maxWords" refuses a longer classified text ad
function tooLong(items, text){
 for (const it of items || []) { const p = P.find(x=>x.name===it.paper), n = wordCount(String(text||"")); if (p && p.maxWords && n > p.maxWords) return `${p.name} accepts at most ${p.maxWords} words. Your ad has ${n}.`; }
 return "";
}
function earliestDate(now = Date.now()){ const d = new Date(now + 330*60e3); d.setUTCDate(d.getUTCDate() + CUTOFF_DAYS + (d.getUTCHours() >= CUTOFF_HOUR ? 1 : 0)); return d.toISOString().slice(0,10); }

/* rates changed in the admin panel, as {"Sandesh|ed.Ahmedabad.w": 28}. Only numbers already on the card can change. */
const SIZES_AND_COUNTS = new Set(["wpl","cpl","lines","words","stepCc","stepSq","maxCc","h","colW"]);
function rateFields(p){
 const out = [];
 const walk = (o, path) => { for (const [k, v] of Object.entries(o)) {
  if (SIZES_AND_COUNTS.has(k) || (k === "w" && "price" in o)) continue; // sizes, not money
  if (typeof v === "number") out.push([[...path, k].join("."), v]); else if (v && typeof v === "object") walk(v, [...path, k]); } };
 for (const top of ["ed","enh","prem","mat","disc","cdSize"]) if (p[top]) walk(p[top], [top]);
 return out;
}
// classified display size: width is fixed, height has a minimum (cm). Listed in the admin with the rates.
for (const [n, width, minH] of [["Gujarat Samachar",4,3],["Sandesh",3,5],["Divya Bhaskar",3,5],["Times of India",3,5]]) P.find(p => p.name===n).cdSize = {width, minH};
const CARD = P.map(p => rateFields(p)); // the printed card, to go back to
function applyRates(changes = {}){
 P.forEach((p, i) => { const set = (path, v) => { const keys = path.split("."), last = keys.pop(); keys.reduce((o, k) => o[k], p)[last] = v; };
  for (const [path, v] of CARD[i]) { const c = changes[p.name + "|" + path]; set(path, Number.isFinite(c) && c >= 0 && c <= 1e6 ? c : v); } });
}
const RATE_WORDS = { ed:"", ov:"", w:"per word", c:"per word, business categories", min:"minimum words", cd:"boxed ad rate", cdClr:"boxed ad rate, colour", appt:"recruitment display rate", cc:"per column-cm",
 base:"starting price", extra:"each extra", price:"package price", pct:"% extra", flat:"flat charge", da:"display", pg:"page", prem:"page premium %", enh:"extras", mat:"matrimonial", disc:"discount", line:"line rate", wp:"word package", pkg:"package", cdPkg:"minimum size",
 bg:"yellow background", web:"website / email", bold:"bold text", tick:"tick mark", front:"front page", last:"last page", third:"third page", cdSize:"classified display size", width:"fixed width (cm, 0 = not fixed)", minH:"minimum height (cm)" };
function rateName(path){
 const k = path.split(".");
 return k.map((x, i) => /^\d+$/.test(x) ? (k[i-1] === "da" || k[i-2] === "pg" ? ["black and white","colour"][+x] : "") : RATE_WORDS[x] ?? x).filter(Boolean).join(" · ");
}

const inr = n => { const v = Math.round(n * 100) / 100; return "₹" + v.toLocaleString("en-IN", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
// a mobile written "98250 12345" or "+91 98250 12345" is one word, as the form promises
// each printed symbol is a word of its own ("++++" is 4), & and % included; other punctuation and the + of a dialling code are not
const SYMBOL = /\+(?!\d)|[*#=~^|<>•&%\u2190-\u21FF]|\p{So}/gu;
const wordCount = t => (String(t).replace(/(\+?91[\s-]?)?([6-9\u0AEC-\u0AEF\u096C-\u096F][\d\u0AE6-\u0AEF\u0966-\u096F]{4})[\s-]?([\d\u0AE6-\u0AEF\u0966-\u096F]{5})(?![\d\u0AE6-\u0AEF\u0966-\u096F])/g,"$2$3").replace(/\uFE0F/g,"").replace(SYMBOL," x ").match(/\S+/g)||[]).filter(w => /[\p{L}\p{N}]/u.test(w)).length; // a lone "/" or "-" isn't a word
const edOf = (p, city) => p.ed[city] || null;

/* how a classified text ad is charged for this paper, edition and category: {w,min} or {line} or null */
function clsRule(p, city, cat){
 const e = edOf(p, city); if (!e) return null;
 const ov = e.ov && e.ov[cat];
 if (ov && (ov.w || ov.line)) return ov;
 if (cat === "Matrimonial" && p.mat) return p.mat;
 if (e.wp) return { wp: e.wp };
 if (e.line) return { line: e.line };
 if (e.w) return { w: COMMERCIAL.has(cat) && e.c ? e.c : e.w, min: e.min || 10 };
 return null;
}
// line-charged ads: characters per line (cpl) set the line count; words per line (wpl) kept for older cards
const lineCount = (L, text) => Math.max(L.lines, L.cpl ? Math.ceil(text.trim().length / L.cpl) : Math.ceil(wordCount(text) / L.wpl));
const minWords = (p, city, cat) => { const r = clsRule(p, city, cat); return !r ? 0 : r.line ? 0 : r.wp ? r.wp.words : r.min; };
const perSqcm = (p, rate) => rate == null ? null : p.unit === "colcm" ? rate / p.colW : rate;

/* rate per sq. cm for boxed (cd) or display (da) ads; null = on request */
function boxRate(p, city, type, cat, page = "inside", color = false){
 const e = edOf(p, city); if (!e) return null;
 if (type === "cd") { const ov = e.ov && e.ov[cat];
  if (ov && ov.cc != null) return ov.cc / p.colW;                 // per column-cm override (court notices)
  if (ov && ov.cd != null) return perSqcm(p, ov.cd);
  if (cat === "Recruitment" && e.appt) return perSqcm(p, e.appt);
  if (e.cdPkg) return e.cdPkg[0].price / (e.cdPkg[0].w * e.cdPkg[0].h);
  return perSqcm(p, color && e.cdClr ? e.cdClr : e.cd); }
 const pair = (page !== "inside" && e.pg && e.pg[page]) || e.da; if (!pair) return null;
 const raw = color ? pair[1] : (pair[0] != null ? pair[0] : pair[1]); if (raw == null) return null;
 const mult = page !== "inside" && !(e.pg && e.pg[page]) ? 1 + ((p.prem && p.prem[page]) || 0) / 100 : 1;
 return perSqcm(p, raw * mult);
}

/* short label like "₹40/word", "₹850 for 5 lines", "₹475/sq. cm" or "On request" */
function rateLabel(p, city, type = "ct", cat = ""){
 if (type === "da") return "On request";
 if (type === "ct") { const r = clsRule(p, city, cat); return !r ? "On request" : r.line ? `${inr(r.line.base)} for ${r.line.lines} lines` : r.wp ? `${inr(r.wp.base)} for ${r.wp.words} words` : `${inr(r.w)}/word`; }
 const r = boxRate(p, city, type, cat); return r == null ? "On request" : `${inr(r)}/sq. cm`;
}
/* cheapest edition's label, for lists ("from ₹6/word") */
function fromLabel(p, type = "ct"){
 if (type === "da") return "Rate on request";
 const opts = p.cities.map(c => ({ c, v: type === "ct" ? (r => r ? (r.line ? r.line.base : r.wp ? r.wp.base : r.w) : null)(clsRule(p, c, "")) : boxRate(p, c, type, "") })).filter(x => x.v != null);
 if (!opts.length) return "Rate on request";
 const best = opts.reduce((a, b) => a.v <= b.v ? a : b);
 return "from " + rateLabel(p, best.c, type);
}


/* fixed-size packages (obituary, remembrance): base size at a set price, then extra per sq. cm or per column-cm,
   rounded up to the paper's step (e.g. 9 sq. cm rows for Sandesh, 2 column-cm for Gujarat Samachar) */
function pkgPrice(p, k, w, h){
 const A0 = k.w*k.h, a = w*h, size = `${k.w} × ${k.h} cm`;
 if (a <= A0 || k.fixed) return { price: k.price, lbl: k.fixed ? `Fixed size ${size}` : `${size} package` };
 let units, extraLbl;
 if (k.per === "sqcm") { units = Math.ceil((a - A0) / (k.stepSq||1)) * (k.stepSq||1); extraLbl = `${units} sq. cm`; }
 else { units = Math.ceil(((a - A0) / p.colW) / (k.stepCc||1)) * (k.stepCc||1); if (k.maxCc) units = Math.min(units, k.maxCc); extraLbl = `${units} col-cm`; }
 return { price: k.price + units * k.extra, lbl: `${size} + ${extraLbl}` };
}
/* boxed classified sold as minimum sizes: cheapest listed size that covers the ad, else the largest size's rate */
function sizePrice(list, w, h){
 const a = w*h, fit = list.filter(x => x.w*x.h >= a).sort((x,y) => x.price - y.price)[0];
 if (fit) return { price: fit.price, lbl: `${fit.w} × ${fit.h} minimum size` };
 const big = list.reduce((x,y) => x.w*x.h >= y.w*y.h ? x : y), rate = big.price / (big.w*big.h);
 return { price: a*rate, lbl: `${a} sq. cm × ${inr(rate)}` };
}
/* ---------- pricing (single source of truth; server must recompute) ---------- */
// one paper + edition; returns null when this combination is priced on request
/* listed with their rates, but we do not take bookings for these (also hidden in styles.css) */
const NO_BOOKING = ["Indian Express","Akila","Phulchhab","Kutchmitra"];
const bookable = name => !NO_BOOKING.includes(name);
// Dates a paper does not publish (set in the admin): the calendar greys them out and orders for them are refused.
let BLOCKED = [];
const applyBlocked = list => { BLOCKED = Array.isArray(list) ? list : []; };
const blockedOn = (paper, date) => BLOCKED.find(x => (!x.paper || x.paper === paper) && date >= x.from && date <= x.to);

// Offers (set in the admin): a percentage off chosen papers between two moments; each page reads them from the server.
let CAMPAIGNS = [];
const applyCampaigns = list => { CAMPAIGNS = Array.isArray(list) ? list : []; };
const liveOffers = (now = Date.now()) => CAMPAIGNS.filter(c => c.on !== false && now >= Date.parse(c.from) && now < Date.parse(c.to));
const liveOffer = (paper, now) => liveOffers(now).filter(c => !(c.papers || []).length || c.papers.includes(paper)).sort((a, b) => b.pct - a.pct)[0]; // never stacked: the best one wins

function quote(s){
 const p = P.find(x=>x.name===s.paper); if(!p) return null;
 const city = s.city || p.cities[0], n = Math.max(1, (s.dates||[]).length);
 let base, unitLbl;
 if (s.type==="ct"){
  const r = clsRule(p, city, s.cat); if (!r) return null;
  const words = wordCount(s.text||"");
  if (r.line){ const L=r.line, lines=lineCount(L, s.text||""); base=L.base+(lines-L.lines)*L.extra; unitLbl=`${lines} lines`; }
  else if (r.wp){ const W=r.wp, x=Math.max(0,words-W.words); base=W.base+x*W.extra; unitLbl=x?`${W.words} words + ${x} extra`:`${W.words} words`; }
  else { const u=Math.max(words,r.min); base=u*r.w; unitLbl=`${u} words × ${inr(r.w)}`; }
  s._wordRate = r.w || (r.line ? r.line.base / (r.line.lines * (r.line.cpl ? 4 : r.line.wpl)) : 0);
 } else {
  const e = edOf(p, city), ov = e && e.ov && e.ov[s.cat], w = Math.max(1,s.w), h = Math.max(1,s.h), a = w*h;
  const box = s.type==="cd" && (ov && ov.pkg ? pkgPrice(p, ov.pkg, w, h) : !(ov && (ov.cd!=null || ov.cc!=null)) && !(s.cat==="Recruitment" && e && e.appt) && e && e.cdPkg ? sizePrice(e.cdPkg, w, h) : null);
  if (box) { base = box.price; unitLbl = box.lbl; }
  else {
   const rate = boxRate(p, city, s.type, s.cat, s.type==="da" ? (PAGES[s.page] ? s.page : "inside") : "inside", !!s.color); if (rate == null) return null;
   base = a*rate; unitLbl = `${a} sq. cm × ${inr(rate)}`;
  }
 }
 // each extra: flat ₹, % of the ad, or "the price of N words", per the paper's card
 let extra = 0, pct = 0;
 if (s.type==="ct") for (const [id,, def] of ENH) if ((s.enh||[]).includes(id) && offers(p.name, id)) {
  const r = (p.enh && p.enh[id]) || { pct: def };
  if (r.flat) extra += r.flat; else if (r.words) extra += r.words * (s._wordRate || 0); else { extra += base * r.pct / 100; pct += r.pct; }
 }
 if (p.disc && p.disc.cats.includes(s.cat)) { base *= 1 - p.disc.pct/100; extra *= 1 - p.disc.pct/100; }
 const list = base + extra, o = liveOffer(p.name), per = o ? list * (1 - o.pct/100) : list, sub = per*n, gst = sub*GST;
 return {base, unitLbl, pct, extra, per, list, deal: o ? `${o.name} (${o.pct}% off)` : "", n, sub, gst, total: sub+gst};
}

// every selected edition; req = some editions need a quote, so the order can't be charged online yet
const shownQuote = s => s.type==="da" ? null : quote(s);
function quoteAll(s){
 if(!s.items || !s.items.length) return null;
 const qs = s.items.map(it=>({...it, q:shownQuote({...s, paper:it.paper, city:it.city})}));
 const priced = qs.filter(x=>x.q), req = priced.length < qs.length;
 const per = priced.reduce((a,x)=>a+x.q.per,0), n=Math.max(1,s.dates.length), sub0=per*n, cp=s.coupon,
  couponOff = cp ? Math.min(cp.pct ? sub0*cp.pct/100 : (cp.flat||0), sub0*0.9) : 0, sub=sub0-couponOff, gst=sub*GST; // a coupon never takes off more than 90%
 const list = priced.reduce((a,x)=>a+x.q.list,0), deals = [...new Set(priced.map(x=>x.q.deal).filter(Boolean))];
 return {qs, per, list, listPerGst:list*(1+GST), deals, couponOff, perGst:per*(1+GST), n, sub, gst, total:sub+gst, req};
}


/* ---------- what an ad must and must not say (all Gujarat papers; checked in the form and on the server) ---------- */
const AD_GUIDE = {
 "Recruitment": ["Write REQUIRED and MALE or FEMALE.", "Up to 5 posts, or 15 positions in total."],
 "Property": ["Start with FOR SALE, FOR RENT, REQUIRED ON RENT or REQUIRED ON SALE.", "Give the type: flat, bungalow, tenement, row house, penthouse, shop, office, showroom or plot.", "Name the area (Maninagar, Naroda, Satellite, Vastrapur, Paldi...). Up to 5 areas for REQUIRED ads.", "For a plot, give the plot area (up to 5,000 sq. yards).", "One property per ad. No price. No \"old/new construction\" or \"all facilities\"."],
 "Matrimonial": ["Write MATRIMONIAL or LAGNA VISHAYAK.", "Give the age of the boy or girl and the caste."],
 "Name change": ["Use: I have changed my name from ... to ..., Address: ...", "Leave out \"for all purposes\", \"vide affidavit dated...\" and \"notarized\"."],
};
// sub-categories: the heading the ad is printed under; customers pick one where a category has them
const SUBCATS = {
 "Property": ["For sale","For rent","Required on rent","Required on sale","Commercial property","Plot / land"],
 "To let": ["Residential","Commercial","PG / hostel"],
 "Recruitment": ["Architects & Professionals","Business and Consultancy","Call Centres / Tele Caller","Computers","Education","Engineers","Marketing & Sales","Medical","Services","Technical","Wanted"],
 "Matrimonial": ["Brides wanted","Grooms wanted","Patel","Brahmin","Jain / Vania","Other communities","Second marriage","NRI"],
 "Name change": ["Name change","Name change for passport","Name change (gazette)","Spelling correction","Surname change after marriage"],
 "Obituary": ["Besnu (prayer meeting)","Uthamna","Shraddhanjali","Death notice"],
 "Remembrance": ["First death anniversary","Punyatithi","In memoriam"],
 "Public notice": ["Lost document","General public notice","Disowning notice","Caution notice"],
 "Court notice": ["Summons","Court order notice","Lok adalat notice"],
 "Lost and found": ["Lost documents","Lost certificate","Lost passport","Missing person"],
 "Business": ["Business offers","Franchise","Hotel for sale","Partnership"],
 "Travel": ["Tour packages","Taxi and car rental","Hotels and resorts"],
 "Education": ["Admissions","Coaching and tuition","Results"],
 "Vehicles": ["Cars for sale","Two-wheelers","Commercial vehicles","Wanted to buy","Vehicle rentals","Repairs and accessories","Driving school"],
 "Finance and loans": ["Loans","Investment"],
 "Medical": ["Clinics and hospitals","Ayurveda and wellness"],
 "Astrology": ["Astrology","Vastu"],
 "Personal and greetings": ["Birthday","Anniversary","Congratulations","New born","Retirement"],
 "Services": ["Computer services","Medical services","Entertainment","Packers and movers","Home and repair","Other services"],
 "Announcement": ["Events","Inauguration","General announcement"],
 "Sale": ["Household items","Electronics and electricals","Furniture","Machinery","Building material","Animals and pets","Other items"],
 "Purchase": ["Household items","Electronics and electricals","Furniture","Machinery","Computers","Animals and pets","Other items"],
};
// sub-child categories (optional third level), keyed "Category|Sub-category"
const PROP_KINDS = ["Flat","Bungalow","Tenement","Row house","Penthouse","Shop","Office","Showroom","Plot","Agricultural land"];
const COMMUNITIES = ["Patel","Brahmin","Jain / Vania","Lohana","Rajput","Prajapati","Other communities","Caste no bar"];
const CHILDCATS = {
 "Property|For sale": PROP_KINDS, "Property|For rent": PROP_KINDS, "Property|Required on rent": PROP_KINDS, "Property|Required on sale": PROP_KINDS,
 "Property|Commercial property": ["Shop","Office","Showroom","Godown / warehouse","Industrial shed"],
 "Property|Plot / land": ["Residential plot","Commercial plot","Agricultural land","Industrial plot"],
 "To let|Residential": ["Flat","Bungalow","Tenement","Room"], "To let|Commercial": ["Shop","Office","Showroom","Godown / warehouse"],
 "Matrimonial|Brides wanted": COMMUNITIES, "Matrimonial|Grooms wanted": COMMUNITIES,
 "Matrimonial|Patel": ["Brides wanted","Grooms wanted"], "Matrimonial|Brahmin": ["Brides wanted","Grooms wanted"], "Matrimonial|Jain / Vania": ["Brides wanted","Grooms wanted"],
 "Matrimonial|Other communities": ["Brides wanted","Grooms wanted"], "Matrimonial|Second marriage": ["Brides wanted","Grooms wanted"], "Matrimonial|NRI": ["Brides wanted","Grooms wanted"],
 "Recruitment|Services": ["Cook","Driver","Gym / Yoga / Aerobic Instructor","Hotel / Restaurants","Maid Servant","Peon / Helper"],
 "Recruitment|Wanted": ["Accountant / Finance","Administration","Beautician","Fresher / Trainee","Hotel Staff","HR & Placement","HRD &Administrative","Import / Export","Jewelry Designers","Managers","Office Staff","Other Vacancies","Part Times Jobs","Receptionists &Tel. Operators","Security","Steno & Typist","Teacher / Professors","Technician","Work From Home"],
 "Recruitment|Computers": ["Computers & Hardware","Data Entry Operators","Designers","IT Professional"],
 "Vehicles|Cars for sale": ["New","Used"], "Vehicles|Two-wheelers": ["New","Used"], "Vehicles|Commercial vehicles": ["New","Used"],
 "Education|Admissions": ["School","College","Professional courses"], "Education|Coaching and tuition": ["School tuition","Competitive exams","Languages and skills"],
 "Travel|Tour packages": ["Domestic","International","Pilgrimage"],
};
const REQUIRED_DOCS = {
 "Title clear notice": "Advocate's letterhead with signature and stamp",
 "Court notice": "Court order",
 "Name change": "Affidavit or gazette notification",
 "Public notice": "Advocate's letterhead (signed and stamped), court order, affidavit or gazette, as applicable",
};
const NAME_CHANGE_TEMPLATE = "I have changed my name from [OLD NAME] to [NEW NAME], Address: [FULL ADDRESS]";
const PROP_INTENT = {"For sale":"FOR SALE","For rent":"FOR RENT","Required on rent":"REQUIRED ON RENT","Required on sale":"REQUIRED ON SALE"};
// Gujarati samples, worded to pass the same newspaper rules
const GU_INTENT = {"For sale":"વેચવાનો છે ફ્લેટ","For rent":"ભાડે આપવાનો છે ફ્લેટ","Required on rent":"ભાડે ફ્લેટ જોઈએ છે","Required on sale":"ખરીદવા માટે ફ્લેટ જોઈએ છે"};
function sampleAdGu(cat, sub){
 if (cat==="Name change") return "મેં મારું નામ [જૂનું નામ] થી બદલીને [નવું નામ] કરેલ છે. સરનામું: [પૂરું સરનામું]";
 if (cat==="Property") return (GU_INTENT[sub]||GU_INTENT["For sale"])+", [રૂમની સંખ્યા] બીએચકે, [વિસ્તાર]. સંપર્ક [મોબાઈલ નંબર]";
 if (cat==="Recruitment") return "જોઈએ છે [પુરુષ કે સ્ત્રી] [હોદ્દો], [દુકાન કે કંપની] માટે, [વિસ્તાર]. સંપર્ક [મોબાઈલ નંબર]";
 if (cat==="Matrimonial") return "લગ્નવિષયક: [જ્ઞાતિ] જ્ઞાતિના [યુવક કે યુવતી], ઉંમર [ઉંમર] વર્ષ, [અભ્યાસ], [વ્યવસાય] માટે યોગ્ય પાત્ર જોઈએ છે. સંપર્ક [મોબાઈલ નંબર]";
 return "";
}
// ready ads the customer can copy and edit. The XXXXXXXX must be replaced before booking (adRules).
const AD_SAMPLES = {
 "Matrimonial": [
  "MATRIMONIAL: Suitable bride invited for Patel boy, age 29 yrs, 5'9\", B.E., working in a private company at Ahmedabad. Call 98XXXXXXXX.",
  "MATRIMONIAL: Well settled groom wanted for Brahmin girl, age 26 yrs, 5'4\", M.Com., bank employee. Call 98XXXXXXXX.",
  "MATRIMONIAL: Alliance invited for Jain boy, age 31 yrs, C.A., own practice in Surat. Call 98XXXXXXXX.",
  "MATRIMONIAL: Educated bride wanted for Rajput boy, age 28 yrs, government job, Rajkot. Call 98XXXXXXXX."
 ],
 "Recruitment": [
  "REQUIRED MALE accountant with Tally and GST knowledge, 3 years experience, for a private company at Ahmedabad. Call 98XXXXXXXX.",
  "REQUIRED FEMALE English teacher for Std 8 to 10 coaching class at Naranpura. Evening batch. Call 98XXXXXXXX.",
  "REQUIRED MALE or FEMALE sales executive for electronics showroom, CG Road. Salary plus incentive. Call 98XXXXXXXX.",
  "REQUIRED MALE driver with 5 years experience for family at Satellite. Call 98XXXXXXXX."
 ],
 "Property|For sale": [
  "FOR SALE 3 BHK flat, Satellite, near BRTS, semi-furnished, covered parking. Call 98XXXXXXXX.",
  "FOR SALE bungalow at Bopal, corner, 4 bedrooms, garden, society with security. Call 98XXXXXXXX.",
  "FOR SALE shop on ground floor, main road, Maninagar. Good for any business. Call 98XXXXXXXX."
 ],
 "Property|For rent": [
  "FOR RENT 2 BHK flat, Vastrapur, furnished, near school and market. Family preferred. Call 98XXXXXXXX.",
  "FOR RENT office at SG Highway, furnished, 10 work stations, parking available. Call 98XXXXXXXX.",
  "FOR RENT tenement at Naranpura, 3 bedrooms, ground floor. Call 98XXXXXXXX."
 ],
 "Property|Required on rent": [
  "REQUIRED ON RENT 2 BHK flat in Satellite or Prahladnagar for a bank officer family. Call 98XXXXXXXX.",
  "REQUIRED ON RENT showroom on main road, CG Road area, for a reputed brand. Call 98XXXXXXXX."
 ],
 "Property|Required on sale": [
  "REQUIRED ON SALE 3 BHK flat in Bodakdev or Thaltej. Direct owners welcome. Call 98XXXXXXXX.",
  "REQUIRED ON SALE shop in Maninagar market area. Direct owners welcome. Call 98XXXXXXXX."
 ],
 "Name change": [
  "I have changed my name from Hetal Patel to Hetal Shah, Address: 12 Shanti Society, Satellite, Ahmedabad. Call 98XXXXXXXX."
 ],
 "Obituary": [
  "Shraddhanjali: With deep sorrow we inform the passing of Shri Ramesh Shah. Besnu on Sunday, 9 to 11 am, at Community Hall, Paldi. Call 98XXXXXXXX."
 ],
 "Remembrance": [
  "In loving memory of Smt. Savitaben Patel on the first death anniversary. Always remembered by the Patel family. Call 98XXXXXXXX."
 ],
 "Business": [
  "Distributors wanted across Gujarat for a fast selling food product. Good margin. Interested parties contact. Call 98XXXXXXXX."
 ],
 "Education": [
  "Admissions open: spoken English and computer classes at Maninagar. Morning and evening batches. Free demo. Call 98XXXXXXXX."
 ],
 "Vehicles": [
  "For sale Maruti Swift, 2019 model, petrol, single owner, 35,000 km, Ahmedabad passing. Call 98XXXXXXXX."
 ],
 "Travel": [
  "Chardham Yatra tour from Ahmedabad. Comfortable stay and Gujarati food. Limited seats, book early. Call 98XXXXXXXX."
 ]
};
function adSamples(cat, sub){
 if (cat==="Property" || cat==="To let") return AD_SAMPLES["Property|"+(cat==="To let"?"For rent":sub)] || [];
 return AD_SAMPLES[cat] || [];
}
// property areas, as Divya Bhaskar's booking desk lists them
const AREAS = {
 "Ahmedabad": "Ambawadi,Amraiwadi,Ashram Road,Aslali,Bakrol,Bapunagar,Bhadaj,Bhuyangdev,Bhuyangdev - Sola,Bodakdev,Bopal,CG Road,Chandkheda,Chandlodia,Changodar - Bavla Road,CTM,Danilimda,Ellisbridge,Gandhinagar,Ghatlodia,Ghodasar,Ghuma,Gomtipur,Gota,Hansol,Hathijan,Isanpur,Jivraj - Vejalpur,Juhapura,Kathwada,Makarba,Maninagar,Meghaninagar,Memnagar,Motera,Naranpura,Naroda,Narol,Navrangpura,New CG Road,Nikol,Odhav,Paldi,Rakhial,Ranip,Sabarmati,Sanand,Sarkhej,Satellite,Science City,SG Highway,Shahalam,Shahibaug,Shela,Shilaj,Sindhu Bhavan,Sola,SP Ring Road,Thaltej,Vadaj,Vaishnodevi,Vasna,Vastral,Vastrapur,Vatva,Vejalpur,City Area,Others".split(","),
 "Vadodara": "Aajwa Road,Akota,Alkapuri,Anya,Atladara,Chhani,City,Elorapark,Fatehgunj,Gorwa,Gotri,Harni Road,Karelibaug,Lalbaugh,Makarpura,Manjalpur,Nizampura,Old Padra Road,Pratapnagar,Race Course,Sama,Sayajigunj,Subhanpura,Tandalja,Tarsali Road,Vasana Road,Vishwamitri,Waghodiya Road,Warsiya,Others".split(","),
};
// the areas to choose from: property ads in an edition we have a list for
function areasFor(cat, items){
 if (cat!=="Property") return [];
 return [...new Set((items||[]).flatMap(i=>AREAS[i.city]||[]))];
}
function sampleAd(cat, sub, lang){
 if (lang==="gu") return sampleAdGu(cat, sub);
 if (cat==="Name change") return NAME_CHANGE_TEMPLATE;
 if (cat==="Property") return (PROP_INTENT[sub]||"FOR SALE")+" flat, [SIZE] BHK, in [AREA]. Contact [MOBILE]";
 if (cat==="Matrimonial") return "MATRIMONIAL: Alliance invited for [CASTE] caste [BOY or GIRL], age [AGE] yrs, [EDUCATION], [JOB]. Contact [MOBILE]";
 if (cat==="Recruitment") return "REQUIRED [MALE or FEMALE] [POST] for [BUSINESS], [AREA]. Contact [MOBILE]";
 if (cat==="Lost and found" || cat==="Lost documents") return "LOST: [DOCUMENT or ITEM] of [NAME], number [NUMBER], lost near [PLACE]. Finder please contact [MOBILE]";
 return "";
}
const PROP_TYPES = [["flat"],["bungalow","bunglow"],["tenement","tenament"],["row house","rowhouse","raw house","rawhouse"],["penthouse","pent house"],["shop"],["office"],["showroom","show room"],["plot"]];
const CASTES = /caste|patel|patidar|kadva|leuva|brahmin|brahman|jain|vania|vaniya|baniya|lohana|rajput|kshatriya|prajapati|soni|darji|panchal|suthar|mistry|modh|nagar|maheshwari|agarwal|marwadi|sindhi|bhanushali|ahir|koli|thakor|rabari|desai|christian|muslim|parsi|any caste|caste no bar/i;
// Gujarati equivalents so ads typed in Gujarati pass the same checks
const GU = {
 intent: /વેચાણ|વેચવાન|વેચવા|ભાડે|જોઈએ\s*છે|જોઇએ\s*છે/,
 types: [/ફ્લેટ|ફલેટ/,/બંગલો|બંગ્લો/,/ટેનામેન્ટ|ટેનેમેન્ટ/,/રો\s*હાઉસ/,/પેન્ટ\s*હાઉસ/,/દુકાન/,/ઓફિસ|ઑફિસ/,/શો\s*રૂમ/,/પ્લોટ/],
 price: /રૂ\.?\s*[\d૦-૯]|[\d૦-૯]\s*(લાખ|કરોડ)|કિંમત|ભાવ/,
 build: /(જૂનું|નવું)\s*બાંધકામ|તમામ\s*સુવિધા/,
 yard: /([\d૦-૯][\d૦-૯,]*)\s*(ચો\.?\s*વાર|ચોરસ\s*વાર|વાર)/,
 required: /જોઈએ\s*છે|જોઇએ\s*છે|જરૂર\s*છે/,
 gender: /પુરુષ|સ્ત્રી|મહિલા|ભાઈ|બહેન/,
 matri: /લગ્નવિષયક|લગ્ન\s*વિષયક/,
 age: /(ઉંમર|ઉમર)\s*[:\-]?\s*[\d૦-૯]{2}|[\d૦-૯]{2}\s*(વર્ષ)/,
 caste: /જ્ઞાતિ|પટેલ|પાટીદાર|બ્રાહ્મણ|જૈન|વણિક|લોહાણા|રાજપૂત|પ્રજાપતિ|સોની|દરજી|પંચાલ|સુથાર|મોઢ|નાગર|કડવા|લેઉવા|ઠાકોર|કોળી|આહીર|દેસાઈ|ખ્રિસ્તી|મુસ્લિમ|પારસી/,
 nc: /નામ.*બદલ/, addr: /સરનામું\s*:/, ncBad: /સોગંદનામા|સોગંદનામું|નોટરી|તમામ\s*હેતુ/,
};
const guDigits = x => String(x).replace(/[૦-૯]/g, d => "૦૧૨૩૪૫૬૭૮૯".indexOf(d));
function adRules(cat, text, picked = []){ // picked: sub-category and sub-child chosen in the form
 const listed = picked.some(x => x !== "Other communities" && COMMUNITIES.includes(x));
 const t = " " + String(text||"").toLowerCase().replace(/\s+/g," ") + " ", err = [];
 if (!t.trim()) return err;
 if (cat === "Recruitment") {
  if (!/\brequired\b/.test(t) && !GU.required.test(t)) err.push("Recruitment ads must say REQUIRED.");
  if (!/\b(male|female)\b/.test(t) && !GU.gender.test(t)) err.push("Say MALE or FEMALE (or both).");
 }
 if (cat === "Property" || cat === "To let") {
  if (!/\b(for sale|for rent|required on rent|required on sale)\b/.test(t) && !GU.intent.test(t)) err.push("Start with FOR SALE, FOR RENT, REQUIRED ON RENT or REQUIRED ON SALE.");
  const types = PROP_TYPES.filter((v, i) => v.some(k => new RegExp("\\b" + k + "s?\\b").test(t)) || GU.types[i].test(t));
  if (!types.length) err.push("Mention the property type: flat, bungalow, tenement, row house, penthouse, shop, office, showroom or plot.");
  if (types.length > 1) err.push("One property per ad. Book a separate ad for each property.");
  if (/(₹|\brs\.?\s*\d|\binr\b|\d\s*\/-|\d+\s*(lakh|lakhs|lac|lacs|crore|cr)\b|\bprice\b|\bper month\b|\/month)/.test(t) || GU.price.test(t)) err.push("Property ads can't carry a price. Remove the amount.");
  if (/\b(old|new) construction\b|\ball facilities\b/.test(t) || GU.build.test(t)) err.push("Leave out \"old/new construction\" and \"all facilities\". Papers don't print them.");
  if (types.some(v => v[0] === "plot")) { const m = t.match(/(\d[\d,]*)\s*(sq\.?\s*(yd|yds|yard|yards)|sqyd|sq\.?yd)/) || (x => x && [x[0], guDigits(x[1])])(t.match(GU.yard)); if (!m) err.push("For a plot, give the plot area in sq. yards."); else if (+m[1].replace(/,/g,"") > 5000) err.push("Plot area must be 5,000 sq. yards or less."); }
 }
 if (cat === "Matrimonial") {
  if (!/\b(matrimonial|lagna\s*vishayak|lagnavishayak)\b/.test(t) && !GU.matri.test(t)) err.push("Write MATRIMONIAL or LAGNA VISHAYAK.");
  if (!/\b(age\s*:?\s*\d{2}|\d{2}\s*(yrs|yr|years|year)\b|\d{2}\s*\/\s*\d)/.test(t) && !GU.age.test(t)) err.push("Give the age (for example: age 29 yrs).");
  if (!listed && !CASTES.test(t) && !GU.caste.test(t)) err.push("Mention the caste (or write \"caste no bar\").");
 }
 if (cat === "Name change") {
  if (!/i\s+have\s+changed\s+my\s+name\s+from\s+.+\s+to\s+.+/.test(t) && !GU.nc.test(t)) err.push("Use the format: I have changed my name from ... to ...");
  if (!/\baddress\s*:/.test(t) && !GU.addr.test(t)) err.push("Add your address after \"Address:\".");
  if (/all purposes|affidavit|notari[sz]ed/.test(t) || GU.ncBad.test(t)) err.push("Leave out \"for all purposes\", the affidavit date and \"notarized\".");
   }
 if (/\[[^\]]*\]/.test(t)) err.push("Replace the [brackets] with your details.");
 if (/\d\s?x{4,}|x{8,}/.test(t)) err.push("Replace XXXXXXXX with your phone number.");
 return err;
}
console.assert(wordCount("ભાડે / વેચાણ આપવાની છે ઓફીસ ફૂલી ફર્નિચર યશ એકુઆ વિજય ચાર રસ્તા, નવરંગપુરા 6359990702")===14, "agency order: 14 words");
console.assert(wordCount("Call 98250 12345")===2 && wordCount("Call +91 98250 12345")===2 && wordCount("Hello matrimonial")===2, "a spaced mobile is one word");
console.assert(wordCount("+ + + +")===4 && wordCount("++++ ★✓ ❤️")===7 && wordCount("Flat + parking / Bopal, +919825012345")===5, "each symbol is a word");
console.assert(wordCount("+91 9825012345")===1 && wordCount("91 9825012345")===1 && wordCount(". , / - ( )")===0 && wordCount("& %")===2 && wordCount("Shah & Sons 50%")===5, "+91 and punctuation are free, & and % are words");
console.assert(inr(393.75)==="₹393.75" && inr(262.5)==="₹262.50" && inr(14700)==="₹14,700", "money keeps its paise");
console.assert(quote({paper:"Divya Bhaskar",city:"Ahmedabad",cat:"Property",type:"ct",text:"w",enh:["bg","bold"],dates:[1]}).per===400+175, "DB yellow ₹125 + bold ₹50");
console.assert(quote({paper:"Sandesh",city:"Ahmedabad",cat:"Property",type:"ct",text:"w",enh:["bg","web"],dates:[1]}).per===250+125+125, "Sandesh yellow 50% + web = 5 words");
console.assert(quote({paper:"Indian Express",city:"Ahmedabad",cat:"Property",type:"ct",text:"w ".repeat(25),dates:[1]}).sub===155, "IE Gujarat 20 words ₹105 + 5 × ₹10");
console.assert(quote({paper:"Indian Express",city:"Mumbai",cat:"Obituary",type:"ct",text:"w",dates:[1]}).sub===205, "IE obituary 50% off");
console.assert(adRules("Property","FOR RENT 2BHK flat in Bopal near BRTS, call 9825041736").length===0, "valid property ad");
console.assert(adRules("Property","For sale flat and shop, Rs 45 lakh, new construction").length===3, "property: two types, price, construction");
console.assert(adRules("Property","ભાડે આપવાનો છે 2BHK ફ્લેટ, સેટેલાઇટ, BRTS પાસે. સંપર્ક 9825041736").length===0, "Gujarati property ad passes");
console.assert(adRules("Property","વેચાણ ફ્લેટ, રૂ. 45 લાખ").length===1, "Gujarati price caught");
console.assert(adRules("Matrimonial","લગ્નવિષયક પટેલ યુવક ઉંમર 29 વર્ષ, એન્જિનિયર").length===0, "Gujarati matrimonial passes");
console.assert(adRules("Name change","I have changed my name from Hetal Patel to Hetal Shah, Address: 12 Satellite, Ahmedabad").length===0, "valid name change");

// self-checks against the rate cards (run in the browser console and by `node server.js --check`)
console.assert(Math.round(quote({paper:"Sandesh",city:"Ahmedabad",cat:"Property",type:"ct",text:"w ".repeat(12),dates:[1]}).total)===315, "Sandesh 12 words × ₹25 + GST");
console.assert(Math.round(quote({paper:"Sandesh",city:"Ahmedabad",cat:"Astrology",type:"ct",text:"w",dates:[1]}).sub)===850, "commercial rate, 10-word minimum");
console.assert(quote({paper:"Times of India",city:"Ahmedabad",cat:"Property",type:"ct",text:"x".repeat(130),dates:[1]}).sub===1020, "TOI 130 chars = 6 lines = 850 + 170");
console.assert(quote({paper:"Sandesh",city:"Ahmedabad",cat:"Obituary",type:"cd",w:8,h:5,dates:[1]}).sub===2900, "Sandesh obituary is one fixed 8x5 size at the package price");
console.assert(quote({paper:"Divya Bhaskar",city:"Ahmedabad",cat:"Property",type:"cd",w:3,h:4,dates:[1]}).sub===7000, "DB boxed minimum 3x5 ₹7,000");
console.assert(quote({paper:"Sandesh",city:"Ahmedabad",cat:"Property",type:"cd",w:3,h:5,dates:[1]}).sub===4200, "Sandesh boxed 3x5 at ₹280 per sq. cm = ₹4,200");
console.assert(quote({paper:"Divya Bhaskar",city:"Ahmedabad",cat:"Astrology",type:"ct",text:"w",dates:[1]}).sub===950, "DB business rate ₹95");
console.assert(quote({paper:"Times of India",city:"Mumbai",cat:"Property",type:"ct",text:"x",dates:[1]}).sub===5500, "TOI Mumbai property 5 lines");
console.assert(Math.round(quote({paper:"Gujarat Samachar",city:"Ahmedabad",cat:"Business",type:"da",w:3.9,h:10,dates:[1]}).sub)===27600, "GS 10 col-cm × ₹2760");
console.assert(quote({paper:"Navgujarat Samay",city:"Ahmedabad",cat:"Property",type:"ct",text:"w",dates:[1]}).sub===250, "Navgujarat Samay ₹25 a word, 10 minimum");
console.assert(quote({paper:"Navgujarat Samay",city:"Ahmedabad",cat:"Property",type:"cd",w:4,h:5,dates:[1]})===null, "no card = on request");

console.assert(!offers("Gujarat Samachar","bold") && offers("Gujarat Samachar","web") && offers("Sandesh","bold"), "GS prints website/email only");
console.assert(adRules("Matrimonial","MATRIMONIAL bride wanted age 25 yrs",["Brides wanted","Patel"]).length===0 && adRules("Matrimonial","MATRIMONIAL bride wanted age 25 yrs",["Brides wanted","Other communities"]).length===1, "listed caste is enough");
console.assert(earliestDate(Date.parse("2026-12-03T15:59:00+05:30"))==="2026-12-04" && earliestDate(Date.parse("2026-12-03T16:00:00+05:30"))==="2026-12-05", "4 pm IST cutoff");
console.assert(quoteAll({type:"da",cat:"Business",items:[{paper:"Gujarat Samachar",city:"Ahmedabad"}],dates:[1],w:8,h:5}).req && rateLabel(P[0],"Ahmedabad","da")==="On request", "display price is never shown");
console.assert(tooLong([{paper:"Gujarat Samachar"}],"w ".repeat(50))==="" && /at most 50/.test(tooLong([{paper:"Gujarat Samachar"}],"w ".repeat(51))) && tooLong([{paper:"Sandesh"}],"w ".repeat(80))==="", "GS 50-word limit");
console.assert(P.every(p=>p.cities.every(c=>GUJARAT.includes(c))), "Gujarat editions only");
console.assert(areasFor("Property",[{city:"Ahmedabad"}]).includes("Bopal") && areasFor("Property",[{city:"Vadodara"}]).includes("Alkapuri") && !areasFor("Property",[{city:"Surat"}]).length && !areasFor("Business",[{city:"Ahmedabad"}]).length, "property areas by edition");
for (const [k,v] of Object.entries(AD_SAMPLES)) for (const s of v) { const [cat,sub] = k.split("|"), filled = s.replace("98XXXXXXXX","9825012345"), words = wordCount(s);
 console.assert(adRules(cat,filled,[sub]).length===0 && words<=50 && adRules(cat,s,[sub]).length===1, "sample ad passes the rules once the number is filled: "+s); }
/* classified display: width is fixed and height has a minimum, per newspaper (not for categories sold in fixed packages or per column) */
function cdSize(items, cat){
 const l = (items||[]).filter(i => { const p = P.find(x => x.name===i.paper), e = p && edOf(p, i.city), ov = e && e.ov && e.ov[cat];
  return p && p.cdSize && !(ov && (ov.pkg || ov.cd!=null || ov.cc!=null)) && !(cat==="Recruitment" && e && e.appt); }).map(i => P.find(x => x.name===i.paper).cdSize);
 if (!l.length) return null;
 const ws = [...new Set(l.map(x => x.width).filter(x => x>0))]; if (ws.length>1) return {conflict:true};
 return {w:ws[0]||0, minH:Math.max(2,...l.map(x=>x.minH))};
}
const BOX_ONLY = ["Obituary","Remembrance"]; // sold only as classified display, never as plain text
function pkgSize(items, cat){ // obituary and remembrance are one fixed size per paper: {w,h}, {conflict:true} when the papers differ, or null
 const l = (items||[]).map(i => { const p = P.find(x => x.name===i.paper), e = p && edOf(p, i.city), k = e && e.ov && e.ov[cat] && e.ov[cat].pkg; return k && {w:k.w, h:k.h}; }).filter(Boolean);
 if (!l.length) return null;
 return l.every(x => x.w===l[0].w && x.h===l[0].h) ? l[0] : {conflict:true};
}
function pkgSizeError(type, items, cat, w, h){
 const r = type==="cd" && pkgSize(items, cat); if (!r) return "";
 if (r.conflict) return "These newspapers use different sizes for "+cat.toLowerCase()+" ads. Book them in separate orders.";
 return +w===r.w && +h===r.h ? "" : cat+" ads are a fixed size of "+r.w+" × "+r.h+" cm.";
}
function cdSizeError(type, items, cat, w, h){
 const pk = pkgSizeError(type, items, cat, w, h); if (pk) return pk;
 const r = type==="cd" && cdSize(items, cat); if (!r) return "";
 if (r.conflict) return "These newspapers use different column widths. Book them in separate orders.";
 if (r.w && +w!==r.w) return "Width is fixed at "+r.w+" cm for this newspaper.";
 return h>=r.minH && h<=52 ? "" : "Height must be "+r.minH+" to 52 cm.";
}
console.assert(cdSizeError("cd",[{paper:"Gujarat Samachar",city:"Ahmedabad"}],"Matrimonial",4,3)==="" && cdSizeError("cd",[{paper:"Gujarat Samachar",city:"Ahmedabad"}],"Matrimonial",4,2)!=="" && cdSizeError("cd",[{paper:"Sandesh",city:"Ahmedabad"}],"Matrimonial",3,4)!=="" && cdSizeError("cd",[{paper:"Divya Bhaskar",city:"Surat"}],"Property",4,5)!=="" && cdSizeError("cd",[{paper:"Sandesh",city:"Ahmedabad"}],"Matrimonial",3,5)==="", "classified display size rules");
if (typeof module!=="undefined") module.exports = {BOX_ONLY,pkgSize,cdSize,cdSizeError,NO_BOOKING,bookable,AREAS,areasFor,adSamples,tooLong,earliestDate,offers,rateFields,rateName,applyRates,applyCampaigns,liveOffers,applyBlocked,blockedOn,sampleAd,CHILDCATS,SUBCATS,REQUIRED_DOCS,adRules,AD_GUIDE,NAME_CHANGE_TEMPLATE,LANGS,GUJARAT,CITIES_ORDER,P,CATS,TYPES,PAGES,ENH,CUTOFF_DAYS,GST,inr,quote,quoteAll,wordCount,clsRule,minWords,boxRate,rateLabel,fromLabel};
