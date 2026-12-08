const CAT_ICON = {"Title clear notice": "c-26", "Finance and loans": "c-27", "Medical": "c-28", "Name change": "c-0", "Matrimonial": "c-1", "Property": "c-2", "Recruitment": "c-3", "Obituary": "c-4", "Remembrance": "c-5", "Public notice": "c-6", "Court notice": "c-7", "Lost and found": "c-8", "Lost documents": "c-9", "Lost share certificate": "c-10", "Business": "c-11", "Personal and greetings": "c-12", "Vehicles": "c-13", "Education": "c-14", "Travel": "c-15", "To let": "c-16", "Tenders": "c-17", "Astrology": "c-18", "Retail": "c-19", "Services": "c-20", "Marriage bureau": "c-21", "Situation wanted": "c-22", "Announcement": "c-23", "Computers": "c-24", "Wedding services": "c-25"};
// ponytail: shared by every page; a missing section resolves to a detached dummy so its init is a no-op
const NIL = ()=>document.createElement("div");
const $ = (s,r=document)=>r.querySelector(s)||NIL(), $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const CITIES = CITIES_ORDER.filter(c=>P.some(p=>p.cities.includes(c)));
const CITY_PAGES = GUJARAT.filter(c=>c!=="All Gujarat");
const store = { get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}} };

/* ---------- page render ---------- */
$("#yr").textContent = new Date().getFullYear();
const opt = (v,t=v)=>new Option(t,v);
$("#strip").innerHTML = P.slice(0,14).map(p=>`<a href="#" data-paper="${esc(p.name)}">${esc(p.name)}</a>`).join("");
// colour per category (hue 0-360): icon and its soft tile background
const CAT_HUE = {"Matrimonial":330,"Name change":262,"Property":28,"Recruitment":212,"Obituary":220,"Remembrance":275,"Public notice":45,"Court notice":200,"Title clear notice":168,"Lost and found":190,"Lost documents":15,"Lost share certificate":235,"Business":145,"Personal and greetings":315,"Vehicles":8,"Education":250,"Travel":180,"To let":38,"Tenders":95,"Astrology":285,"Retail":350,"Services":160,"Marriage bureau":340,"Situation wanted":205,"Announcement":52,"Computers":225,"Wedding services":300,"Finance and loans":130,"Medical":0};
const hueOf = c => CAT_HUE[c] ?? 210;
// 12 most-booked Gujarat categories first; the rest open with "All categories"
const POPULAR = ["Matrimonial","Name change","Property","Recruitment","Obituary","Public notice","Lost documents","To let","Business","Education","Vehicles","Announcement"];
const CAT_SORTED = [...POPULAR, ...CATS.filter(c=>!POPULAR.includes(c))];
$("#cats").innerHTML = CAT_SORTED.map((c,i)=>`<button class="cat" data-cat="${esc(c)}" ${i>=12?"data-extra hidden":""}><span class="cico" style="--h:${hueOf(c)}"><svg class="i" aria-hidden="true"><use href="#${CAT_ICON[c]||"i-tag"}"/></svg></span>${esc(c)}</button>`).join("");
$("#catMore").textContent=`All ${CATS.length} categories`;
$("#catMore").addEventListener("click",e=>{ const open=e.currentTarget.getAttribute("aria-expanded")!=="true"; $$("#cats [data-extra]").forEach(b=>b.hidden=!open); e.currentTarget.setAttribute("aria-expanded",open); e.currentTarget.textContent=open?"Show fewer":`All ${CATS.length} categories`; });
const ROOT = new URL(".", document.currentScript.src).href;
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
$("#clist").innerHTML = CITY_PAGES.map(c=>`<a href="${ROOT}newspaper/city/${slug(c)}/index.html">${esc(c)}</a>`).join("");
$("#hsPaper").append(opt("","Any newspaper"),...P.map(p=>opt(p.name)));
$("#hsCity").append(opt("","Any city"),...CITIES.map(c=>opt(c)));
$("#fCat").append(...CATS.map(c=>opt(c)));
$("#fCity").append(...CITIES.map(c=>opt(c)));
$("#fCity").value = "Ahmedabad";

let lang = "All";
// matches the paper's name or any city it publishes in
const paperHit = (p, q) => !(q = (q||"").trim().toLowerCase()) || [p.name, ...p.cities].some(s => s.toLowerCase().includes(q));
function renderPapers(){
 const list = P.filter(p=>lang==="All"||p.lang===lang);
 $("#langs").innerHTML = ["All",...LANGS].map(l=>`<button class="chip" aria-pressed="${l===lang}" data-lang="${l}">${l}</button>`).join("");
 const card=p=>`<div class="pitem"><div><strong>${esc(p.name)}</strong><small>${p.lang} · ${p.cities.length} edition${p.cities.length>1?"s":""} · ${fromLabel(p)}</small></div><button class="btn sm" data-paper="${esc(p.name)}">Book</button></div>`;
 if (lang!=="All") $("#plist").innerHTML = list.map(card).join("");
 if (lang==="All") $("#plist").innerHTML = LANGS.filter(l=>list.some(p=>p.lang===l)).map(l=>`<h3 class="pgrp">${l==="English"?"English dailies":l+" papers"}</h3>`+list.filter(p=>p.lang===l).map(card).join("")).join("");
 $("#pcount").textContent = `${P.length} Gujarat newspapers in Gujarati and English`;
}
renderPapers();
$("#langs").addEventListener("click",e=>{const b=e.target.closest("[data-lang]"); if(b){lang=b.dataset.lang; renderPapers();}});

let finderPick = "";
function runFinder(){
 const cat=$("#fCat").value, city=$("#fCity").value, t=$("#fType").value;
 const rows = P.filter(p=>p.cities.includes(city)).map(p=>({p, q:shownQuote({paper:p.name,city,cat,type:t,text:"w ".repeat(10),enh:[],dates:[1],w:4,h:5,color:false})})).sort((a,b)=>(a.q?a.q.sub:1e12)-(b.q?b.q.sub:1e12));
 rows.sort((x,y)=>(y.p.name===finderPick)-(x.p.name===finderPick)); // the paper asked about comes first
 $("#fRes").innerHTML = rows.length ? rows.map(({p,q})=>`<tr${p.name===finderPick?' class="picked"':""}><td>${esc(p.name)}</td><td>${p.lang}</td><td class="num">${q?q.unitLbl:"On request"}</td><td class="num"><b>${q?inr(q.sub):"On request"}</b></td><td><button class="btn sm primary" data-paper="${esc(p.name)}" data-city="${esc(city)}" data-cat="${esc(cat)}" data-type="${t}">${q?"Book":"Get a quote"}</button></td></tr>`).join("")
  : `<tr><td colspan="5" class="muted">No newspapers in our list publish in ${esc(city)} yet. Call us and we'll check regional papers.</td></tr>`;
}
$("#finder").addEventListener("submit",e=>{e.preventDefault();runFinder();});
$("#finder").addEventListener("change",()=>{ $("#fNote").hidden=true; runFinder(); }); runFinder();

/* FAQ */
const FAQ = {
 "Basics":[["Why advertise in a newspaper?","Print reaches readers who trust the paper and keep it for the day. Local editions are especially good for property, jobs and notices, where readers search the classifieds on purpose."],["Which newspaper should I choose?","Use the rate finder above. As a rule, choose an English paper for city-wide professional reach and a regional-language paper for deeper local reach. We're happy to advise for free."],["Can I publish in many cities at once?","Yes. Add several editions or newspapers to one order and pay once."]],
 "Classified ads":[["How are classified text ads charged?","By word or by line, with a minimum length set by each paper. Enhancements like bold text or a background colour add a percentage on top."],["What is a classified display ad?","A boxed ad in the classifieds pages that can include a logo, photo or custom layout. It is charged per sq. cm."],["Can you write the ad for me?","Yes. Drafting and translation are free. Send us the details and approve the proof before you pay."]],
 "Display ads":[["What sizes are available?","From about 4 × 5 cm up to a full page. Size is column width × height in cm."],["Who designs the artwork?","Upload your own JPG or PDF, or our desk can design it for a small fee."],["Can I choose the page?","Page and position requests are possible on most papers and change the rate. Mention them at booking."]],
 "Booking and payment":[["How early must I book?","Text classifieds: usually by 4 pm the day before. Display ads: 2 to 3 working days. Sunday editions close earlier."],["How do I pay?","UPI, debit or credit card, and netbanking through a secure payment gateway. You receive a GST invoice."],["Can I cancel?","Yes, for a full refund before the newspaper's cutoff. After the cutoff, the ad has been sent to the paper and can't be withdrawn."],["Will I get proof of publication?","Yes. After your ad appears, our desk adds the clipping to your booking. See it on the Track booking page."]],
};
let ftab = Object.keys(FAQ)[0];
function renderFaq(){
 $("#faqnav").innerHTML = Object.keys(FAQ).map(k=>`<button aria-pressed="${k===ftab}" data-f="${k}">${k}</button>`).join("");
 $("#faqlist").innerHTML = FAQ[ftab].map(([q,a],i)=>`<details ${i?"":"open"}><summary>${q}</summary><p>${a}</p></details>`).join("");
}
renderFaq(); $("#faqnav").addEventListener("click",e=>{const b=e.target.closest("[data-f]"); if(b){ftab=b.dataset.f;renderFaq();}});

/* ---------- print + cut-out animation ---------- */
const scene=$("#scene"), sheet=$("#sheet"), clip=$("#clip");
$("#sDate").textContent = new Date().toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
// placeholder column text: heading bars + body bars of varied lengths
{let i=0; $("#scols").innerHTML=[0,1,2].map(c=>"<div>"+Array.from({length:30},(_,k)=>{const h=k%7===0; return `<span class="ln${h?" h":""}" style="--i:${i++};width:${h?60+((k*37+c*11)%35):70+((k*53+c*29)%30)}%"></span>`}).join("")+"</div>").join("");}
// hand-cut edge: slight random jitter on each side (not a perfect rectangle)
function cutPath(){const pts=[],J=()=>(Math.random()*1.6).toFixed(2),n=9;
 for(let k=0;k<=n;k++)pts.push(`${(k*100/n).toFixed(1)}% ${J()}%`);
 for(let k=1;k<=n;k++)pts.push(`${100-J()}% ${(k*100/n).toFixed(1)}%`);
 for(let k=n-1;k>=0;k--)pts.push(`${(k*100/n).toFixed(1)}% ${100-J()}%`);
 for(let k=n-1;k>0;k--)pts.push(`${J()}% ${(k*100/n).toFixed(1)}%`);
 return `polygon(${pts.join(",")})`;}
$$(".mock").forEach(m=>m.style.setProperty("--cut",cutPath()));
const ADS=[
 ["PROPERTY","2BHK on rent, Bopal","Semi-furnished, 1,050 sq ft, 6th floor, covered parking. Near BRTS. Rs 18,000/month, family preferred. Owner: 98250 41736."],
 ["NAME CHANGE","Public notice","I, Kavita Ramesh Joshi, resident of Maninagar, Ahmedabad, have changed my name to Kavita Anand Desai for all purposes, as per affidavit dated 14 Sep."],
 ["RECRUITMENT","Site supervisors wanted","Civil diploma, 3 to 6 years on residential projects. Walk-in Saturday 10 am to 2 pm, GIDC Vatva, Ahmedabad. Carry original documents."],
 ["MATRIMONIAL","Alliance invited","For an Ahmedabad-based software engineer, 29, 5'9\", vegetarian family. Seeking an educated, working match. Biodata with photo: 99702 18564."],
];
const words = s => s.split(" ").map((w,i)=>`<span class="w" style="--i:${i}">${esc(w)}</span>`).join(" ");
const wait = ms => new Promise(r=>setTimeout(r,ms));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
async function printLoop(){
 let n=0;
 for(;;){
  const [k,h,b]=ADS[n++%ADS.length];
  scene.style.setProperty("--cut",cutPath());
  scene.className="scene"; clip.className="clip"; sheet.classList.remove("inked"); void clip.offsetWidth;
  $("#clipIn").innerHTML=`<span class="ck">${k}</span><h4>${words(h)}</h4><p>${words(b)}</p>`;
  const r=clip.getBoundingClientRect(); scene.style.setProperty("--W",r.width); scene.style.setProperty("--H",r.height);
  if(reduce){sheet.classList.add("inked"); clip.classList.add("typeset"); scene.classList.add("lift"); return;}
  sheet.classList.add("inked"); await wait(500);
  clip.classList.add("typeset"); await wait(1700);
  scene.classList.add("mark"); await wait(350);
  scene.classList.add("cut"); await wait(2150);
  scene.classList.add("lift"); await wait(3400);
  if(document.hidden) await new Promise(r=>document.addEventListener("visibilitychange",r,{once:true}));
 }
}
if (document.getElementById("scene")) printLoop();


/* ---------- rate card ---------- */
$("#rcCat").append(...CATS.map(c=>opt(c)));
$("#rcPaper").append(...P.map(p=>opt(p.name)));
const rcFill = ()=>{ const p=P.find(x=>x.name===$("#rcPaper").value); $("#rcCity").replaceChildren(...p.cities.map(c=>opt(c))); };
function rcRender(){
 const t=$("[name=rct]:checked").value, cat=$("#rcCat").value, p=P.find(x=>x.name===$("#rcPaper").value), city=$("#rcCity").value;
 const sample = {paper:p.name,cat,type:t,text:"w ".repeat(10),dates:[1],w:4,h:5};
 const rows = p.cities.map(c=>({c, q:shownQuote({...sample,city:c})}));
 const lbl = rateLabel(p,city,t,cat), mw = minWords(p,city,cat), r = clsRule(p,city,cat);
 $("#rcOut").innerHTML = `<div class="muted sm">${esc(p.name)} · ${esc(city)} · ${esc(cat)}</div>
  <div class="big">${lbl}</div>
  <div class="muted sm">${t==="ct" ? (r ? (r.line?`${r.line.lines} lines minimum, ${inr(r.line.extra)} per extra line`:`Minimum ${mw} words`) : "Our desk confirms this rate") : "Minimum about 4 × 5 cm"} · + 5% GST · Rate card ${esc(p.from)}</div>
  <table><thead><tr><th>Edition</th><th>${t==="ct"?"10-word ad":"4 × 5 cm"}</th><th>With GST</th></tr></thead><tbody>
   ${rows.map(({c,q})=>`<tr${c===city?' style="font-weight:600"':""}><td>${esc(c)}</td><td class="num">${q?inr(q.sub):"On request"}</td><td class="num">${q?inr(q.total):"-"}</td></tr>`).join("")}
  </tbody></table>
  <button class="btn primary" style="width:100%;margin-top:18px" data-paper="${esc(p.name)}" data-city="${esc(city)}" data-cat="${esc(cat)}" data-type="${t}">${lbl==="On request"?"Get a quote":"Book this ad"}</button>
  <p class="muted sm" style="margin:10px 0 0">From the newspaper's rate card. The final rate is confirmed at checkout.</p>`;
}
$("#rcPaper").addEventListener("change",()=>{rcFill();rcRender();});
["#rcCat","#rcCity"].forEach(id=>$(id).addEventListener("change",rcRender));
$("#rcType").addEventListener("change",rcRender);
if (document.getElementById("rcPaper")) { rcFill(); rcRender(); }


/* ---------- scroll reveal: one IntersectionObserver, no scroll listeners ---------- */
const REVEAL = ".head,.fmt-head,.fc,.cat,.fi,.units,.box,.steps7 li,.pitem,.links a,.faqgrid,.finder,.rc,.trust";
const io = "IntersectionObserver" in window ? new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } }),{rootMargin:"0px 0px -8% 0px"}) : null;
function reveal(root=document){
 if(!io || reduce) return;
 $$(REVEAL,root).forEach(el=>{ if(el.classList.contains("rv")||el.closest("dialog")) return;
  const sib=[...el.parentElement.children].filter(c=>c.matches(REVEAL)); el.style.setProperty("--d",Math.min(sib.indexOf(el),12));
  el.classList.add("rv"); io.observe(el); });
}
reveal();
// lists rebuilt by filters reveal again
new MutationObserver(ms=>ms.forEach(m=>m.target.id!=="fRes"&&reveal(m.target))).observe($("#plist"),{childList:true});
// stagger result rows whenever the finder re-renders
new MutationObserver(()=>$$("#fRes tr").forEach((r,i)=>r.style.setProperty("--d",i))).observe($("#fRes"),{childList:true});
// price feedback: bump the total when it changes
let lastTot="";
new MutationObserver(()=>{ const b=$("#selbar b:last-of-type"); if(!b) return; if(lastTot&&b.textContent!==lastTot){ b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); } lastTot=b.textContent; }).observe($("#selbar"),{childList:true,subtree:true});

/* theme toggle */
const syncTheme=()=>$("#theme").setAttribute("aria-label",`Switch to ${document.documentElement.dataset.theme==="dark"?"light":"dark"} theme`);
$("#theme").onclick=()=>{const t=document.documentElement.dataset.theme==="dark"?"light":"dark"; document.documentElement.dataset.theme=t; try{localStorage.setItem("a2r_theme",t)}catch{} syncTheme();};
syncTheme();

/* the floating WhatsApp button makes way for form controls (small screens only, see styles.css) */
if ("IntersectionObserver" in window) { const near=new Set(), seen=new IntersectionObserver(es=>{ es.forEach(e=>e.isIntersecting?near.add(e.target):near.delete(e.target)); document.body.classList.toggle("wa-away",near.size>0); });
 $$("main input,main select,main textarea,main form button").forEach(el=>seen.observe(el)); }

/* newspaper strip: each paper's own logo (sources: logo/newspapers.md). Without a script the names stay as text. */
const PAPER_LOGOS = {"Gujarat Samachar":["gujarat-samachar",655,96],"Sandesh":["sandesh",324,96],"Divya Bhaskar":["divya-bhaskar",288,117],"Times of India":["times-of-india",540,196],"Indian Express":["indian-express",960,96],"Financial Express":["financial-express",819,96],"Navgujarat Samay":["navgujarat-samay",490,96],"Akila":["akila",158,96],"Phulchhab":["phulchhab",344,96],"Kutchmitra":["kutchmitra",329,96]}; // paper: [file, width, height]
const LOGO_DIR = new URL("papers/", document.currentScript.src);
$$(".tm-track > a[data-paper]").forEach(el => { const [file,w,h] = PAPER_LOGOS[el.dataset.paper] || []; if (!file) return;
 const img = new Image(w, h); img.alt = el.dataset.paper; img.loading = "lazy"; img.src = new URL(file + ".png", LOGO_DIR); el.replaceChildren(img); el.classList.add("logo-chip"); });

/* mobile menu */
$("#burger").onclick = ()=>{const o=$("#menu").classList.toggle("open"); $("#burger").setAttribute("aria-expanded",o);};
$("#menu").addEventListener("click",()=>$("#menu").classList.remove("open"));

/* ---------- booking flow: Newspaper -> Compose -> Dates -> Pay ---------- */
const STEPS = ["Category","Newspaper","Compose","Dates","Details & pay"];
let S, step = 0, viewMonth;
function fresh(pre={}){ return Object.assign({type:"ct",cat:"",items:[],dates:[],text:"",enh:[],w:4,h:5,color:false,page:"inside",file:"",doc:"",fileKey:"",docKey:"",sub:"",child:"",kb:"en",name:"",area:"",phone:"",waSame:true,whatsapp:"",email:"",gstin:"",terms:false,id:"",_lang:"",_cityF:"",_open:""}, pre); }
const minDate = ()=>new Date(earliestDate()+"T00:00");
const iso = d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const LOCALE = (()=>{ let l = document.documentElement.dataset.pageLang; try { l = l || new URLSearchParams(location.search).get("lang") || localStorage.getItem("a2r_lang"); } catch {} return l==="gu" ? "gu-IN" : l==="hi" ? "hi-IN" : "en-IN"; })();
const fmt = s=>new Date(s+"T00:00").toLocaleDateString(LOCALE,{day:"numeric",month:"short",weekday:"short"});
const key = it=>it.paper+"|"+it.city;
const saveDraft = ()=>{ if(step<5) store.set("a2r_draft",{S:{...S,file:""},step}); };

function validate(){
 const e = {};
 if (step===0){ if(!S.cat) e.cat="Choose a category."; else if(SUBCATS[S.cat] && !S.sub) e.cat="Choose a sub-category."; else if(CHILDCATS[S.cat+"|"+S.sub] && !S.child) e.cat="Choose a sub-child category."; }
 if (step===1 && !S.items.length) e.items="Pick a newspaper, then tick at least one edition.";
 if (step===2){
  { const a=areasFor(S.cat,S.items); if(a.length && !a.includes(S.area)) e.area="Choose the area of the property."; }
  if (S.type==="ct"){ { const n=wordCount(S.text), r=adRules(S.cat,S.text,[S.sub,S.child]); const long=tooLong(S.items,S.text); if(long) r.unshift(long); if(n<3) r.unshift(`Your ad has ${n} word${n===1?"":"s"}. Write at least 3 words.`); if(r.length) e.text=r.join(" "); } }
  else { if(!(S.w>=2&&S.w<=33)) e.w="Width must be 2 to 33 cm."; if(!(S.h>=2&&S.h<=52)) e.h="Height must be 2 to 52 cm."; { const m=cdSizeError(S.type,S.items,S.cat,S.w,S.h); if(m) e.h=m; } if(!S.file&&wordCount(S.text)<3) e.file="Upload your artwork, or describe the ad so our desk can design it."; }
 }
 if (step===2 && S._uploading) e.doc = e.file = "Please wait for the upload to finish.";
 if (step===2 && REQUIRED_DOCS[S.cat] && !S.docKey) e.doc = `Upload the ${REQUIRED_DOCS[S.cat].toLowerCase()}. The newspaper won't print this notice without it.`;
 if (step===3 && !S.dates.length) e.dates="Pick at least one publishing date.";
 if (step===4){
  if (S.name.trim().length<2) e.name="Enter your full name.";
  if (!/^[6-9]\d{9}$/.test(S.phone)) e.phone="Enter a 10-digit Indian mobile number.";
  if (!S.waSame && !/^[6-9]\d{9}$/.test(S.whatsapp)) e.whatsapp="Enter your 10-digit WhatsApp number.";
  if (!/^\S+@\S+\.\S+$/.test(S.email)) e.email="Enter a valid email address.";
  if (OTP_ON && !NO_SERVER && !/^\d{6}$/.test(S.otp||"")) e.otp="Enter the 6-digit code sent to your email.";
  if (S.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(S.gstin)) e.gstin="This GSTIN format looks wrong (15 characters).";
  if (!S.terms) e.terms="Please accept the terms to continue.";
 }
 return e;
}
const F = (id,label,html,hint="")=>`<div class="fld"><label class="f" for="${id}">${label}</label>${html}${hint?`<p class="hint">${hint}</p>`:""}<p class="err" id="e-${id}"></p></div>`;
const rateOf = x => fromLabel(x, S.type);
// what an extra costs for the paper(s) picked
function enhLabel(id, def){
 const ps = [...new Set(S.items.map(i=>i.paper))].map(n=>P.find(x=>x.name===n));
 const one = r => !r ? `+${def}%` : r.flat ? `+${inr(r.flat)}` : r.words ? `+${r.words} words` : `+${r.pct}%`;
 const labels = [...new Set(ps.map(p=>one(p.enh&&p.enh[id])))];
 if (id==="web" && !ps.some(p=>p.enh&&p.enh.web)) return "No extra charge";
 return labels.length===1 ? labels[0] : "Varies by paper";
}

function stepHTML(){
 S.enh = S.enh.filter(k=>!S.items.length||S.items.some(i=>offers(i.paper,k))); // newspaper changed after ticking
 switch(step){
 case 0: {
  const q = (S._q||"").trim().toLowerCase();
  const subs = S.cat && SUBCATS[S.cat] ? SUBCATS[S.cat] : [];
  const kids = S.cat && S.sub ? (CHILDCATS[S.cat+"|"+S.sub]||[]) : [];
  // panel: search results across everything, else the chosen category's sub / sub-child list
  let panel;
  if (q) {
   const hits = [];
   for (const c of CATS) { if (c.toLowerCase().includes(q)) hits.push([c,"",""]);
    for (const sb of SUBCATS[c]||[]) { if ((c+" "+sb).toLowerCase().includes(q)) hits.push([c,sb,""]);
     for (const k of CHILDCATS[c+"|"+sb]||[]) if ((sb+" "+k).toLowerCase().includes(q) || k.toLowerCase().includes(q)) hits.push([c,sb,k]); } }
   panel = hits.length ? `<ul class="plist2">${hits.slice(0,40).map(([c,sb,k])=>`<li><button data-path="${esc(c)}|${esc(sb)}|${esc(k)}"><span><b>${esc(k||sb||c)}</b><small>${esc([c,sb].filter(Boolean).filter(x=>x!==(k||sb||c)).join(" › "))}</small></span><svg class="i" aria-hidden="true"><use href="#i-chev"/></svg></button></li>`).join("")}</ul>`
    : `<div class="pempty"><svg class="i" aria-hidden="true"><use href="#i-search"/></svg><p>No match for "${esc(S._q)}". Try another word, or pick a category.</p></div>`;
  } else if (S.cat && kids.length) {
   panel = `<div class="phead"><button class="btn sm ghost" data-back-sub aria-label="Back to ${esc(S.cat)} sub-categories"><svg class="i" aria-hidden="true"><use href="#i-chevl"/></svg></button><span>${esc(S.sub)}: choose one</span></div>
    <ul class="plist2">${kids.map(k=>`<li><button data-child="${esc(k)}" aria-pressed="${S.child===k}"><span><b>${esc(k)}</b></span><svg class="i" aria-hidden="true"><use href="#i-chev"/></svg></button></li>`).join("")}</ul>`;
  } else if (S.cat && subs.length) {
   panel = `<div class="phead"><span>${esc(S.cat)} sub-categories</span><button class="btn sm ghost" data-clear-cat aria-label="Clear category"><svg class="i" aria-hidden="true"><use href="#i-x"/></svg></button></div>
    <ul class="plist2">${subs.map(sb=>`<li><button data-subpick="${esc(sb)}" aria-pressed="${S.sub===sb}"><span><b>${esc(sb)}</b></span><svg class="i" aria-hidden="true"><use href="#i-chev"/></svg></button></li>`).join("")}</ul>`;
  } else if (S.cat) {
   panel = `<div class="pempty"><svg class="i" aria-hidden="true"><use href="#i-check"/></svg><p><b>${esc(S.cat)}</b> selected. Continue to choose newspapers.</p></div>`;
  } else {
   panel = `<div class="pempty"><svg class="i" aria-hidden="true"><use href="#i-search"/></svg><p>Pick a category, or search for what you want to announce.</p></div>`;
  }
  return `<h3>What do you want to announce?</h3>
  <p class="err" id="e-cat" role="alert"></p>
  <div class="catstep">
   <div class="ctiles" role="group" aria-label="Categories">${CAT_SORTED.map(c=>`<button class="ctile" data-pickcat="${esc(c)}" aria-pressed="${S.cat===c}"><span class="cico" style="--h:${hueOf(c)}"><svg class="i" aria-hidden="true"><use href="#${CAT_ICON[c]||"i-tag"}"/></svg></span>${esc(c)}</button>`).join("")}</div>
   <div class="cpanel${S.cat||q?" active":""}">
    <label class="sr" for="catQ">Search sub-categories</label>
    <div class="csearch"><svg class="i" aria-hidden="true"><use href="#i-search"/></svg><input id="catQ" type="search" placeholder="Search categories" aria-label="Search categories" value="${esc(S._q||"")}" autocomplete="off"></div>
    <div id="cpanelBody">${panel}</div>
   </div>
  </div>`; }
 case 1: { const open = P.find(x=>x.name===S._open);
  const list = P.filter(x=>bookable(x.name)&&(!S._lang||x.lang===S._lang)&&(!S._cityF||x.cities.includes(S._cityF))&&paperHit(x,S._paperQ));
  return `<h3>Choose newspapers and editions</h3>
  <div class="seg" role="group" aria-label="Ad format">${Object.entries(TYPES).map(([k,t])=>`<button class="segb" aria-pressed="${S.type===k}" data-set="type" data-v="${k}"><svg class="i"><use href="#${t.ico}"/></svg>${t.n}</button>`).join("")}</div>${BOX_ONLY.includes(S.cat)?`<p class="muted sm">${esc(S.cat)} ads are booked as classified display, in a set size.</p>`:""}
  <div class="r3" style="margin-top:4px">
   <div class="catpath" style="grid-column:1/-1"><span class="cico" style="--h:${hueOf(S.cat)}"><svg class="i" aria-hidden="true"><use href="#${CAT_ICON[S.cat]||"i-tag"}"/></svg></span><span><b>${esc(S.cat)}</b>${S.sub?` › ${esc(S.sub)}`:""}${S.child?` › ${esc(S.child)}`:""}</span><button class="btn sm ghost" data-go="0">Change</button></div>
   <details data-keep="_filtOpen" ${S._filtOpen||S._lang||S._cityF?"open":""} style="grid-column:1/-1"><summary>Filter by language or city</summary><div class="r3"><div>${F("wLang","Language",`<select id="wLang"><option value="">All languages</option>${LANGS.map(l=>`<option ${S._lang===l?"selected":""}>${l}</option>`).join("")}</select>`)}</div>
   <div>${F("wCityF","City",`<select id="wCityF"><option value="">All cities</option>${CITIES.map(c=>`<option ${S._cityF===c?"selected":""}>${c}</option>`).join("")}</select>`)}</div></div></details>
  </div>
  ${F("wPaperQ","Search newspapers",`<input id="wPaperQ" type="search" value="${esc(S._paperQ||"")}" placeholder="Sandesh, Bhuj..." autocomplete="off">`)}
  ${S.items.length?`<div class="selchips">${S.items.map(it=>`<span class="selchip">${esc(it.paper)} · ${esc(it.city)}<button data-rm="${esc(key(it))}" aria-label="Remove ${esc(it.paper)} ${esc(it.city)}"><svg class="i"><use href="#i-x"/></svg></button></span>`).join("")}</div>`:""}
  <p class="err" id="e-items"></p>
  <div class="pick">${list.map(x=>{const c=S.items.filter(i=>i.paper===x.name).length; return `<button class="opt" aria-pressed="${S._open===x.name}" aria-expanded="${S._open===x.name}" data-open-paper="${esc(x.name)}"><strong>${esc(x.name)}</strong><small>${x.lang} · ${x.cities.length} edition${x.cities.length>1?"s":""} · ${rateOf(x)}</small>${c?`<small style="color:var(--accent);font-weight:600">${c} selected</small>`:""}</button>`}).join("")||`<p class="muted">No newspapers match these filters. Clear a filter to see more.</p>`}</div>
  ${open?`<div class="eds"><strong>${esc(open.name)}: tick the editions to publish in</strong><div class="checks" style="margin-top:10px">${open.cities.map(c=>`<label><input type="checkbox" data-ed="${esc(c)}" ${S.items.some(i=>i.paper===open.name&&i.city===c)?"checked":""}> ${esc(c)} <span class="muted">${rateLabel(open,c,S.type,S.cat)}</span></label>`).join("")}</div>
   <div style="margin-top:10px;display:flex;gap:8px"><button class="btn sm" data-all="1">All editions</button><button class="btn sm ghost" data-all="0">Clear</button></div></div>`:""}`; }
 case 2: { const mn = Math.max(0,...S.items.map(it=>minWords(P.find(x=>x.name===it.paper),it.city,S.cat)));
  const guide = AD_GUIDE[S.cat==="To let"?"Property":S.cat];
  const help = guide ? `<details class="rules" data-keep="_rulesOpen" ${S._rulesOpen?"open":""}><summary><strong>${esc(S.cat)} ads must follow the newspaper's format</strong> (tap to read)</summary><ul>${guide.map(g=>`<li>${esc(g)}</li>`).join("")}</ul></details><div class="rules-btns">${sampleAd(S.cat,S.sub)?`<button class="btn sm" data-tpl>${S.cat==="Name change"?"Use name-change format":"Use a sample ad"}</button>`:""}${sampleAd(S.cat,S.sub,"gu")?` <button class="btn sm" data-tpl="gu" lang="gu">ગુજરાતી નમૂનો</button>`:""}</div>` : "";
  const docF = REQUIRED_DOCS[S.cat] ? F("doc",`Required document: ${esc(REQUIRED_DOCS[S.cat])}`,`<label class="drop" style="display:block;cursor:pointer"><svg class="i"><use href="#i-upload"/></svg><br><span id="dn">${S.doc?esc(S.doc):"Upload PDF or photo (up to 10 MB)"}</span><input id="doc" type="file" accept=".pdf,.jpg,.jpeg,.png" class="sr"></label>`,"Our desk checks it before sending the notice to the newspaper.") : "";
  const ln = KB_NAMES[S.kb];
  const kb = `<div class="seg kbsw" role="group" aria-label="Typing language"><button class="segb" data-kb="en" aria-pressed="${!ln}">English</button>${Object.entries(KB_NAMES).map(([k,[,own]])=>`<button class="segb" data-kb="${k}" aria-pressed="${S.kb===k}" lang="${k}">${own}</button>`).join("")}</div>
  ${ln?`<p class="hint">Type in English letters: ${ln[2]}.</p>`:""}`;
  const tr = TR_ON ? `<div class="trrow"><span class="hint">Wrote it in English? Translate to</span>${Object.entries(KB_NAMES).map(([k,[en]])=>`<button class="btn sm" data-translate="${k}" type="button">${en}</button>`).join("")}<span class="hint" id="trMsg" role="status"></span></div>` : "";
  const as = areasFor(S.cat,S.items), cities = [...new Set(S.items.map(i=>i.city))].filter(c=>AREAS[c]);
  const areaF = as.length ? F("area","Area of the property",`<select id="area"><option value="">Choose the area</option>${cities.map(c=>`<optgroup label="${c}" data-noi18n>${AREAS[c].map(a=>`<option ${S.area===a?"selected":""}>${a}</option>`).join("")}</optgroup>`).join("")}</select>`) : "";
  if (S.type==="ct") return `<h3>Write your ad</h3>${areaF}${help}${docF}${kb}
  ${S.items.some(i=>i.paper==="Gujarat Samachar")?`<ul class="notes"><li>Kindly give appropriate spacing between words, or your ad will not be accepted.</li><li>Gujarat Samachar accepts at most 50 words in a classified ad.</li></ul>`:""}
  ${adSamples(S.cat,S.sub).length?`<details data-keep="_smpOpen" ${S._smpOpen?"open":""}><summary class="btn sm">See ad samples</summary><ul class="samples">${adSamples(S.cat,S.sub).map((s,i)=>`<li><span data-noi18n>${esc(s)}</span><button class="btn sm" type="button" data-sample="${i}">Copy</button></li>`).join("")}</ul></details>`:""}
  ${F("text","Ad text",`<textarea id="text" maxlength="800" placeholder="e.g. FOR RENT 2BHK flat, Satellite, near BRTS, semi-furnished. Call 98xxxxxxxx">${esc(S.text)}</textarea>`,`<span id="wc">${wordCount(S.text)}</span> words written.${mn?` You pay for at least ${mn} words.`:""} A phone number counts as one word, and so does each symbol (+ ★ ✓). Our desk can write it for you free.`)}
  ${KB_NAMES[S.kb]?`<div class="sugg" id="sugg" aria-live="polite"><div class="sg-head"><span>Change to · ${KB_NAMES[S.kb][1]}</span><span id="sgTyped"></span></div><div class="sg-row" id="sgRow"><span class="hint">Start typing a word in English letters</span></div><div class="hint">Tap a spelling to use it, or keep typing</div></div>`:""}
  ${vkHTML()}
  ${tr}
  <details data-keep="_enhOpen" ${S._enhOpen||S.enh.length?"open":""}><summary class="f">Add extras (optional)</summary><div class="checks">${ENH.filter(([k])=>S.items.some(i=>offers(i.paper,k))).map(([k,n,pc])=>`<label><input type="checkbox" data-enh="${k}" ${S.enh.includes(k)?"checked":""}> ${n} <span class="muted">${enhLabel(k,pc)}</span></label>`).join("")}</div></details>
  <label class="f">Preview</label><div class="preview ${S.text?"":"empty"}" id="pv" style="color:#1c1917;${S.enh.includes("bold")?"font-weight:700;":""}${S.enh.includes("bg")?"background:#fde8e6;":""}${S.enh.includes("border")?"border:2px solid #1c1917;":""}">${S.enh.includes("tick")?"&#10003; ":""}${esc(S.text)||"Start typing to see your ad as it will print."}</div>`;
  const PK=S.type==="cd"?pkgSize(S.items,S.cat):null; if(PK&&!PK.conflict){S.w=PK.w;S.h=PK.h;}
  const LK=S.type==="cd"?cdSize(S.items,S.cat):null; if(LK&&!LK.conflict){if(LK.w)S.w=LK.w;S.h=Math.max(+S.h||0,LK.minH);}
  return `<h3>Size and artwork</h3>
  <div class="mockwrap"><p class="sm"><b>Rough preview</b> <span class="beta">Beta</span> <span class="muted">The newspaper's fonts and layout will differ.</span></p><div id="mock"></div></div>
  <div class="row2">${F("w","Width (cm)",`<input id="w" type="number" min="2" max="33" step="1" value="${S.w}"${(LK&&!LK.conflict&&LK.w)||(PK&&!PK.conflict)?" readonly":""}>`,PK&&!PK.conflict?`Fixed size ${PK.w} × ${PK.h} cm`:LK&&!LK.conflict&&LK.w?`Fixed at ${LK.w} cm for this newspaper`:"A standard column is about 4 cm")}${F("h","Height (cm)",`<input id="h" type="number" min="${LK&&!LK.conflict?LK.minH:2}" max="52" step="1" value="${S.h}"${PK&&!PK.conflict?" readonly":""}>`,LK&&!LK.conflict?`Minimum ${LK.minH} cm`:"")}</div>
  <div class="row2">${S.type==="da"?F("page","Page",`<select id="page">${Object.entries(PAGES).map(([k,v])=>`<option value="${k}" ${S.page===k?"selected":""}>${v}</option>`).join("")}</select>`,"Front +100%, last +50%, third +25% on most papers"):"<div></div>"}<div class="checks" style="align-self:center"><label><input type="checkbox" id="color" ${S.color?"checked":""}> Colour ad</label></div></div>
  ${F("file","Artwork (JPG, PNG or PDF, up to 10 MB)",`<label class="drop" style="display:block;cursor:pointer"><svg class="i"><use href="#i-upload"/></svg><br><span id="fn">${S.file?esc(S.file):"Click to upload your artwork"}</span><input id="file" type="file" accept=".jpg,.jpeg,.png,.pdf" class="sr"></label>`)}
  ${areaF}${help}${docF}${kb}${F("text","Or describe the ad and our desk designs it",`<textarea id="text" maxlength="1200" placeholder="Headline, details, contact, and any logo or colours you want">${esc(S.text)}</textarea>`)}${vkHTML()}${tr}`; }
 case 3: { const m=viewMonth, md=minDate(); const days=new Date(m.getFullYear(),m.getMonth()+1,0).getDate(); const lead=(m.getDay()+6)%7;
  let cells=["Mo","Tu","We","Th","Fr","Sa","Su"].map(d=>`<span class="dh">${d}</span>`).join("")+"<span></span>".repeat(lead);
  for(let d=1;d<=days;d++){const dt=new Date(m.getFullYear(),m.getMonth(),d), k=iso(dt); const bl=S.items.map(it=>blockedOn(it.paper,k)).find(Boolean); cells+=`<button data-date="${k}" ${dt<md||bl?"disabled":""} ${bl?`title="${esc(bl.note||"No publishing")}"`:""} aria-pressed="${S.dates.includes(k)}" aria-label="${fmt(k)}${bl?", no publishing"+(bl.note?": "+esc(bl.note):""):""}">${d}</button>`;}
  const canPrev = m > new Date(md.getFullYear(),md.getMonth(),1);
  return `<h3>Pick publishing dates</h3><p class="muted sm">Book by 4 pm to run in tomorrow's paper. Earliest date now: ${fmt(iso(md))}. Every date you pick runs in all ${S.items.length} selected edition${S.items.length>1?"s":""}.</p>
  <div class="calhd"><button class="btn sm" data-mon="-1" ${canPrev?"":"disabled"} aria-label="Previous month"><svg class="i"><use href="#i-chevl"/></svg></button><strong>${m.toLocaleDateString(LOCALE,{month:"long",year:"numeric"})}</strong><button class="btn sm" data-mon="1" aria-label="Next month"><svg class="i"><use href="#i-chev"/></svg></button></div>
  <div class="cal">${cells}</div><p class="err" id="e-dates"></p>
  ${S.dates.length?`<p class="sm"><b>Selected:</b> ${[...S.dates].sort().map(fmt).join(", ")}</p>`:""}`; }
 case 4: { const q=quoteAll(S); return `<h3>Review and pay</h3>
  <div class="tbl"><table><tbody>
  <tr><th>Format</th><td>${TYPES[S.type].n} · ${esc(S.cat)}${S.sub?" · "+esc(S.sub):""}${S.child?" · "+esc(S.child):""}${areasFor(S.cat,S.items).includes(S.area)?" · "+esc(S.area):""}</td><td><button class="btn sm" data-go="0">Edit</button></td></tr>
  <tr><th>Editions</th><td>${S.items.map(it=>`${esc(it.paper)}, ${esc(it.city)}`).join("<br>")}</td><td><button class="btn sm" data-go="1">Edit</button></td></tr>
  <tr><th>${S.type==="ct"?"Ad text":"Size"}</th><td>${S.type==="ct"?esc(S.text):`${S.w} × ${S.h} cm${S.color?", colour":""}${S.file?"<br>"+esc(S.file):""}`}</td><td><button class="btn sm" data-go="2">Edit</button></td></tr>
  ${S.doc?`<tr><th>Document</th><td>${esc(S.doc)}</td><td><button class="btn sm" data-go="2">Edit</button></td></tr>`:""}
  <tr><th>Dates</th><td>${[...S.dates].sort().map(fmt).join(", ")}</td><td><button class="btn sm" data-go="3">Edit</button></td></tr>
  </tbody></table></div>
  <div class="row2">${F("name","Full name",`<input id="name" autocomplete="name" value="${esc(S.name)}">`)}${F("phone","Mobile",`<input id="phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" value="${esc(S.phone)}" placeholder="10-digit mobile">`)}</div>
  <label style="display:flex;gap:10px;align-items:center;margin-top:12px;font-size:14px"><input type="checkbox" id="waSame" style="width:auto;min-height:auto" ${S.waSame?"checked":""}> My WhatsApp number is the same as my mobile</label>
  <div id="waFld" ${S.waSame?"hidden":""}>${F("whatsapp","WhatsApp number",`<input id="whatsapp" type="tel" inputmode="numeric" maxlength="10" value="${esc(S.whatsapp)}" placeholder="10-digit number">`)}</div>
  ${F("email","Email (for tracking your booking)",`<input id="email" type="email" autocomplete="email" value="${esc(S.email)}">`)}
  ${OTP_ON&&!NO_SERVER?`${F("otp","Email code",`<input id="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" value="${esc(S.otp||"")}" placeholder="6-digit code">`)}<p class="sm"><button type="button" class="btn sm" id="otpSend">Send code to my email</button> <span id="otpMsg" role="status"></span></p>`:""}
  ${NO_SERVER?"":`${F("coupon","Coupon code (optional)",`<input id="coupon" autocomplete="off" maxlength="20" style="text-transform:uppercase" value="${esc(S.couponText||(S.coupon?S.coupon.code:""))}">`)}<p class="sm"><button type="button" class="btn sm" id="cpApply">Apply code</button> <span id="cpMsg" role="status">${S.coupon?esc("Code "+S.coupon.code+" applied: "+(S.coupon.pct?S.coupon.pct+"% off":"₹"+S.coupon.flat+" off")):""}</span></p>`}
  ${F("gstin","GSTIN (optional, for business invoice)",`<input id="gstin" maxlength="15" style="text-transform:uppercase" value="${esc(S.gstin)}">`)}
  <label style="display:flex;gap:10px;align-items:start;margin-top:12px;font-size:14px"><input type="checkbox" id="terms" style="width:auto;min-height:auto;margin-top:4px" ${S.terms?"checked":""}> I confirm the ad content is lawful and accept the terms, refund and privacy policies.</label><p class="sm" style="margin:4px 0 0;display:flex;gap:16px;flex-wrap:wrap"><a href="/terms.html" target="_blank" rel="noopener">Terms and conditions</a><a href="/refund-policy.html" target="_blank" rel="noopener">Refund policy</a><a href="/privacy-policy.html" target="_blank" rel="noopener">Privacy policy</a></p><p class="err" id="e-terms"></p>
  ${NO_SERVER?`<p class="muted sm">Online payment isn't available yet. Send your booking on WhatsApp and our desk will confirm the price and payment.</p>`:q.req?`<p class="muted sm">Some editions you picked don't publish an online rate. We'll send you a quote for the whole order before you pay. Nothing is charged now.</p>`:`<p class="muted sm">Total ${inr(q.total)} for ${q.n} date${q.n>1?"s":""} × ${S.items.length} edition${S.items.length>1?"s":""}. You'll pay on the secure Razorpay page with UPI, card or netbanking.</p>`}`; }
 case 5: return `<div class="done"><div class="skel" style="width:60px;height:60px;border-radius:50%;margin:0 auto 18px;background:linear-gradient(90deg,var(--color-paper-3),var(--color-pop),var(--color-paper-3));background-size:200% 100%"></div><h3>Confirming your payment</h3><p class="muted">We're checking with the bank and reserving your space with the newspapers. This takes a few seconds.</p><p><b>Hang on. Don't close this tab.</b></p></div>`;
 case 6: return `<div class="done"><div class="ico"><svg class="i" style="stroke:currentColor"><use href="#i-check"/></svg></div><h3>${S.quote?"Quote request received":"Booking received"}</h3><p class="muted">Your booking ID</p><p class="bid">${S.id}</p><p class="muted">Keep this ID: with your email it shows your booking status. Our desk verifies the ad and releases it to ${S.items.length>1?S.items.length+" editions":esc(S.items[0].paper)}.</p>${S.invoiceUrl?`<p><a class="btn primary" href="${esc(S.invoiceUrl)}" target="_blank" rel="noopener">View invoice</a> <a class="btn" href="https://wa.me/?text=${encodeURIComponent("Booking "+S.id+" invoice: "+location.origin+S.invoiceUrl)}" target="_blank" rel="noopener">Share on WhatsApp</a></p>`:""}</div>`;
 }
}
function sideHTML(){
 const q = quoteAll(S), L=(k,v)=>`<div class="ln"><span>${k}</span><b>${v}</b></div>`;
 return `<strong>Your selection</strong>
  ${L("Format",TYPES[S.type].n)}${L("Category",esc(S.cat)||"-")}
  ${S.items.length?`<hr style="border:none;border-top:1px solid var(--line)">`+(q.qs.map(x=>L(`${esc(x.paper)}<br><small>${esc(x.city)}</small>`,x.q?(x.q.deal?`<s>${inr(x.q.list)}</s> `:"")+inr(x.q.per):"On request")).join("")):L("Editions","-")}
  ${q?`<hr style="border:none;border-top:1px solid var(--line)">${q.deals.length?L("Offer",esc(q.deals.join(", "))):""}${q.couponOff?L("Coupon "+esc(S.coupon.code),"-"+inr(q.couponOff)):""}${L("Total / insertion",(q.deals.length?`<s>${inr(q.listPerGst)}</s> `:"")+inr(q.perGst))}${L("Dates",S.dates.length||"-")}${L("Subtotal",inr(q.sub))}${L("GST 5%",inr(q.gst))}<div class="ln tot"><span>Total</span><span>${inr(q.total)}</span></div>${step<1?`<p class="hint">Shown for a minimum-length ad. The final price is set once you write the ad.</p>`:""}`:`<p class="muted sm" style="margin-top:10px">Pick an edition to see the price.</p>`}
  <div class="help"><a href="tel:+919879207132"><svg class="i"><use href="#i-phone"/></svg>Call us</a><a href="https://wa.me/919879207132"><svg class="i"><use href="#i-chat"/></svg>WhatsApp</a></div>`;
}
function render(){
 if (BOX_ONLY.includes(S.cat) && S.type==="ct") { S.type="cd"; S.enh=[]; S._boxNote=true; }
 const fin = step>=5;
 $("#prog").innerHTML = STEPS.map((s,i)=>`<span class="${i<=step?"on":""}">${i+1}. ${s}</span>`).join("");
 $("#prog").style.display = fin?"none":"";
 const q = quoteAll(S);
 $("#selbar").innerHTML = fin||step===0?"":`<span>${S.items.length?`<b>${S.items.length}</b> edition${S.items.length>1?"s":""} selected`:"No edition selected yet"}</span><span>Total / insertion <b>${!q?"-":q.req&&!q.per?"On request":(q.deals.length?`<s>${inr(q.listPerGst)}</s> `:"")+inr(q.perGst)+(q.req?" + quote":"")}</b></span>`;
 const box=$("#stepBox"), moved=box.dataset.step!==String(step); box.classList.toggle("enter", moved); box.dataset.step=step; box.innerHTML = stepHTML(); if(moved) $(".wz-body").scrollTop=0; $("#side").innerHTML = sideHTML();
 $("#side").style.display = fin||step===0?"none":"";
 { const sg=$("#sugg"), tx=$("#text"); if (sg && tx && tx.parentNode) tx.after(sg); const vk=$(".vkb",$("#stepBox")); if (tx && vk.parentNode) { tx.after(vk); tx.inputMode = S.vk && KB_NAMES[S.kb] ? "none" : "text"; } } // word bar right under the text box
 $(".wz-body").classList.toggle("solo",fin||step===0);
 $("#back").style.visibility = step===0||fin?"hidden":"visible";
 $("#next").style.display = step===5?"none":"";
 $("#next").innerHTML = step===4&&NO_SERVER?"Send on WhatsApp":step===4?(q.req?"Request quote":`Pay ${inr(q.total)}`):step===6?"Done":`Continue<svg class="i"><use href="#i-chev"/></svg>`;
 if (step<5) history.replaceState(null,"",`#book/step-${step+1}`);
 saveDraft();
}
function showErrors(e){ $$(".err",$("#stepBox")).forEach(x=>x.textContent=""); $$("[aria-invalid]",$("#stepBox")).forEach(x=>x.removeAttribute("aria-invalid"));
 for (const [k,m] of Object.entries(e)){ const el=$("#e-"+k); if(el){ el.textContent=m; el.setAttribute("role","alert"); } const field=$("#"+k); field?.setAttribute("aria-invalid","true"); if(el) field?.setAttribute("aria-describedby","e-"+k); }
 const f = Object.keys(e)[0]; if (!f) return; ($("#"+f)||$("#e-"+f))?.focus?.({preventScroll:true}); ($("#e-"+f)||$("#"+f))?.scrollIntoView({block:"center"}); }
const refreshSide = ()=>{ $("#side").innerHTML = sideHTML(); const q=quoteAll(S); if(step===4&&q&&!NO_SERVER) $("#next").textContent=q.req?"Request quote":`Pay ${inr(q.total)}`; };

$("#stepBox").addEventListener("toggle",e=>{ const d=e.target; if(d.dataset&&d.dataset.keep) S[d.dataset.keep]=d.open; },true);
$("#stepBox").addEventListener("click",e=>{
 const t = e.target.closest("[data-set]"); if (t){ S[t.dataset.set]=t.dataset.v; if(t.dataset.set==="type") S.enh=[]; render(); return; }
 const op = e.target.closest("[data-open-paper]"); if (op){ const n=op.dataset.openPaper; S._open = S._open===n?"":n;
  const p=P.find(x=>x.name===n); if(S._open && !S.items.some(i=>i.paper===n)){ const c = p.cities.includes(S._cityF)?S._cityF:(p.cities.length===1?p.cities[0]:""); if(c) S.items.push({paper:n,city:c}); }
  render(); $(".eds")?.scrollIntoView({block:"nearest",behavior:"smooth"}); return; }
 const al = e.target.closest("[data-all]"); if (al){ const p=P.find(x=>x.name===S._open); S.items=S.items.filter(i=>i.paper!==p.name); if(al.dataset.all==="1") S.items.push(...p.cities.map(c=>({paper:p.name,city:c}))); render(); return; }
 const rm = e.target.closest("[data-rm]"); if (rm){ S.items=S.items.filter(i=>key(i)!==rm.dataset.rm); render(); return; }
 const d = e.target.closest("[data-date]"); if (d){ const k=d.dataset.date; S.dates = S.dates.includes(k)?S.dates.filter(x=>x!==k):[...S.dates,k]; render(); return; }
 const m = e.target.closest("[data-mon]"); if (m){ viewMonth.setMonth(viewMonth.getMonth()+ +m.dataset.mon); render(); return; }
 const g = e.target.closest("[data-go]"); if (g){ step=+g.dataset.go; render(); return; }
 const pc = e.target.closest("[data-pickcat]"); if (pc){ const c=pc.dataset.pickcat; if (S.cat!==c){ S.cat=c; S.sub=""; S.child=""; } S._q=""; render(); if(!SUBCATS[c]) setTimeout(()=>go(1),150); else $(".cpanel")?.scrollIntoView({block:"nearest",behavior:"smooth"}); return; }
 const sp = e.target.closest("[data-subpick]"); if (sp){ S.sub=sp.dataset.subpick; S.child=""; render(); if(!CHILDCATS[S.cat+"|"+S.sub]) setTimeout(()=>go(1),150); return; }
 const ch = e.target.closest("[data-child]"); if (ch){ S.child=ch.dataset.child; render(); setTimeout(()=>go(1),150); return; }
 const pa = e.target.closest("[data-path]"); if (pa){ const [c,sb,k]=pa.dataset.path.split("|"); S.cat=c; S.sub=sb; S.child=k; S._q=""; render();
  if ((!SUBCATS[c]||sb) && (!CHILDCATS[c+"|"+sb]||k)) setTimeout(()=>go(1),150); return; }
 if (e.target.closest("[data-back-sub]")){ S.sub=""; S.child=""; render(); return; }
 if (e.target.closest("[data-clear-cat]")){ S.cat=""; S.sub=""; S.child=""; render(); return; }
 const sg = e.target.closest("[data-sg]"); if (sg){ swapWord(+sg.dataset.at, sg.dataset.cur, sg.dataset.sg, sg.dataset.latin==="1"); return; }
 const tr = e.target.closest("[data-translate]"); if (tr){ translateAd(tr.dataset.translate); return; }
 const vk = e.target.closest("[data-vk]"); if (vk){ vkType(vk.dataset.vk); return; }
 if (e.target.closest("[data-vk-del]")){ vkType(null); return; }
 if (e.target.closest("[data-vk-toggle]")){ S.vk=!S.vk; render(); $("#text")?.focus(); return; }
 const kbb = e.target.closest("[data-kb]"); if (kbb){ S.kb=kbb.dataset.kb; render(); $("#text")?.focus(); return; }
 const sm = e.target.closest("[data-sample]"); if (sm){ if (S.text && !confirm("Replace the ad you have written with this sample?")) return;
  S.text = adSamples(S.cat,S.sub)[+sm.dataset.sample]; S.kb="en"; S._smpOpen=false; render(); const t=$("#text"), at=t.value.indexOf("98XXXXXXXX"); t.focus(); t.setSelectionRange(at, at+10); return; }
 const tp = e.target.closest("[data-tpl]"); if (tp){ S.text = sampleAd(S.cat,S.sub,tp.dataset.tpl); if (tp.dataset.tpl==="gu") S.kb="gu"; render(); const t=$("#text"); t.focus(); t.setSelectionRange(t.value.indexOf("["), t.value.indexOf("]")+1); }
});
// the last word has no space after it, so convert it when the customer leaves the text box (not when tapping a suggestion)
$("#stepBox").addEventListener("focusout",e=>{ const t=e.target;
 if (t.id!=="text" || !KB_NAMES[S.kb] || e.relatedTarget?.closest?.("#sugg,[data-kb]")) return;
 const m=t.value.match(/(^|\s)([A-Za-z]+)$/); if (!m) return;
 t.value = t.value.slice(0,-m[2].length) + (GCACHE.get(S.kb+m[2])?.[0] || localSpell(m[2])); S.text=t.value; saveDraft();
});
$("#stepBox").addEventListener("keydown",e=>{ const t=e.target;
 if (t.id!=="text" || !e.ctrlKey || e.key.toLowerCase()!=="x" || t.selectionStart!==t.selectionEnd) return;
 e.preventDefault(); const at=t.selectionStart; if (KB_NAMES[S.kb]) { S.kbLast=S.kb; S.kb="en"; } else S.kb=S.kbLast||"gu"; render(); const n=$("#text"); n.focus(); n.setSelectionRange(at,at);
});
$("#stepBox").addEventListener("input",e=>{
 const t=e.target, id=t.id;
 if (id) { const er=$("#e-"+id); if (er && er.textContent) { er.textContent=""; t.removeAttribute("aria-invalid"); } }
 if (id==="catQ"){ S._q=t.value; const tmp=document.createElement("div"); tmp.innerHTML=stepHTML(); $("#cpanelBody").innerHTML=tmp.querySelector("#cpanelBody").innerHTML; return; }
 if (id==="wPaperQ"){ S._paperQ=t.value; const tmp=document.createElement("div"); tmp.innerHTML=stepHTML(); $(".pick").innerHTML=$(".pick",tmp).innerHTML; return; } // redraw the list only, so typing keeps focus
 if (id==="wLang"){S._lang=t.value; render(); return;} if (id==="wCityF"){S._cityF=t.value; render(); return;}
 if (id==="cat"){S.cat=t.value; S.sub=""; S.child=""; render(); return;}
 if (id==="sub"){S.sub=t.value; S.child=""; render(); return;}
 if (id==="child"){S.child=t.value; saveDraft(); return;}
 if (id==="area"){S.area=t.value; saveDraft(); return;}
 if (t.dataset.ed){ const it={paper:S._open,city:t.dataset.ed}; S.items = t.checked?[...S.items,it]:S.items.filter(i=>key(i)!==key(it)); render(); return; }
 if (e.isTrusted && id==="text" && KB_NAMES[S.kb] && /[\s.,;:!?)\-\/]$/.test(t.value.slice(0, t.selectionStart))){
  const pos=t.selectionStart, before=t.value.slice(0,pos), m=before.match(/([A-Za-z]+)([\s.,;:!?)\-\/])$/);
  if (m){ const known=GCACHE.get(S.kb+m[1]), g=(known&&known[0])||localSpell(m[1]), start=before.length-m[0].length; const nb=before.slice(0,start)+g+m[2]; t.value=nb+t.value.slice(pos); t.setSelectionRange(nb.length,nb.length);
   if (known) showSugg(m[1], known, start, g); else googleWord(t, m[1], g, start); }
 }
 if (id==="text" && KB_NAMES[S.kb]) liveSugg(t);
 if (id==="text"){ S.text=t.value; const pv=$("#pv"); if(pv){ pv.textContent=(S.enh.includes("tick")?"✓ ":"")+(S.text||"Start typing to see your ad as it will print."); pv.classList.toggle("empty",!S.text);} if($("#wc")) $("#wc").textContent=wordCount(S.text); }
 if (t.dataset.enh){ S.enh = t.checked?[...S.enh,t.dataset.enh]:S.enh.filter(x=>x!==t.dataset.enh); render(); return; }
 if (id==="w"||id==="h") S[id]=+t.value;
 if (id==="color") S.color=t.checked;
 if (id==="page") S.page=t.value;
 if (id==="doc"){ upload(t, "doc", "dn", "Upload PDF or photo (up to 10 MB)"); return; }
 if (id==="file"){ upload(t, "file", "fn", "Click to upload your artwork"); return; }
 if (["name","email"].includes(id)) S[id]=t.value.trim();
 if (id==="phone"){ t.value=t.value.replace(/\D/g,""); S.phone=t.value; }
 if (id==="whatsapp"){ t.value=t.value.replace(/\D/g,""); S.whatsapp=t.value; }
 if (id==="waSame"){ S.waSame=t.checked; $("#waFld").hidden=t.checked; }
 if (id==="otp"){ t.value=t.value.replace(/\D/g,""); S.otp=t.value; }
 if (id==="coupon"){ S.couponText=t.value.toUpperCase().trim(); return; }
 if (id==="gstin"){ S.gstin=t.value.toUpperCase().trim(); }
 if (id==="terms") S.terms=t.checked;
 refreshSide(); saveDraft();
});
async function go(dir){
 if (dir>0){ const e=validate(); if(Object.keys(e).length) return showErrors(e); }
 if (step===6){ closeWizard(); return; }
 if (step===4 && dir>0 && NO_SERVER){ window.open(waBooking(), "_blank", "noopener"); return; }
 if (step===4 && dir>0){
  step=5; render(); history.replaceState(null,"","#book/processing");
  try { const id = await pay(); finishBooking(id); }
  catch (err) { step=4; render(); $("#e-terms").textContent = err.message || "Payment didn't go through. You haven't been charged. Try again."; }
  return;
 }
 step = Math.max(0,Math.min(4,step+dir)); render(); $(".wz-body").scrollTop=0; $(".wz").scrollTop=0;
}

// the running offers, as a banner above every page
(()=>{ const on = liveOffers(); if(!on.length) return; const fmt = d => new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"Asia/Kolkata"});
 const el = document.createElement("div"); el.className = "offerbar"; el.setAttribute("role","note");
 el.innerHTML = on.map(c=>`<b>${esc(c.name)}:</b> ${c.pct}% off ${(c.papers||[]).length?"on "+esc(c.papers.join(", ")):"on every newspaper"} until ${fmt(c.to)}`).join(" &nbsp; ");
 document.body.prepend(el); })();

document.addEventListener("click", async e => {
 if (e.target.id==="cpApply"){ // the server checks the code; the price shown here is only a preview of what the server will charge
  const btn=e.target, say=m=>{ const el=$("#cpMsg"); if(el) el.textContent=m; }, code=(S.couponText||"").trim();
  if (!code){ S.coupon=null; render(); return; }
  btn.disabled=true;
  try { const c=await api("/api/coupon",{code,phone:S.phone,email:S.email}); S.coupon={code:c.code,pct:c.pct,flat:c.flat}; S.couponText=""; saveDraft(); render(); }
  catch (err) { S.coupon=null; say(err.message); }
  btn.disabled=false; return;
 }
 if (e.target.id!=="otpSend") return;
 const btn=e.target, say=m=>{ const el=$("#otpMsg"); if(el) el.textContent=m; };
 if (!/^\S+@\S+\.\S+$/.test(S.email)) return say("Enter a valid email address.");
 btn.disabled=true;
 try { S.otpToken=(await api("/api/otp",{email:S.email})).token; saveDraft(); say("Code sent. Check your inbox and spam folder."); }
 catch (err) { say(err.message); }
 btn.disabled=false;
});

/* ---------- payment: server creates the Razorpay order and verifies the signature ---------- */
const api = async (url, body) => { const r = await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}); const j = await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||"Something went wrong. Please try again."); return j; };
const loadScript = src => new Promise((ok,no)=>{ const s=document.createElement("script"); s.src=src; s.onload=ok; s.onerror=()=>no(new Error("Couldn't load the payment page. Check your connection.")); document.head.append(s); });
async function pay(){
 if (location.protocol==="file:"){ await new Promise(r=>setTimeout(r,1800)); return localDemo(); } // opened without server.js
 const body = {...S, _lang:undefined, _cityF:undefined, _open:undefined, _paperQ:undefined, _order:undefined, _art:undefined, invoiceUrl:undefined};
 const key = JSON.stringify(body), kept = S._order?.key===key && Date.now()-S._order.at < 30*60e3; // same ad, same details, within half an hour
 const o = kept ? S._order.o : await api("/api/order", body);
 if (o.order_id) { S._order = {key, o, at: kept ? S._order.at : Date.now()}; store.set("a2r_draft",{S:{...S,file:""},step:4}); }
 S.invoiceUrl = o.invoice_url || "";
 if (o.demo || o.quote) { S.quote = !!o.quote; return o.booking_id; }
 if (!window.Razorpay) await loadScript("https://checkout.razorpay.com/v1/checkout.js");
 const res = await new Promise((ok,no)=>{
  const rz = new Razorpay({ key:o.key_id, order_id:o.order_id, amount:o.amount, currency:"INR", name:"A & M Associates", description:`Ads2AM booking ${o.booking_id}`, prefill:o.prefill, config:{display:{hide:[{method:"paylater"}],preferences:{show_default_blocks:true}}}, theme:{color:getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()},
   handler: ok, modal:{ ondismiss:()=>no(new Error("Payment cancelled. You haven't been charged.")) } });
  // no "payment.failed" reject: the popup stays open for a retry, and a successful retry must still reach the handler
  $("#wiz").close(); // a modal <dialog> sits above every z-index and would cover Razorpay's popup
  rz.open();
 }).finally(()=>{ if(!$("#wiz").open) $("#wiz").showModal(); });
 try { S.invoiceUrl = (await api("/api/verify", {booking_id:o.booking_id, ...res})).invoice_url || ""; } // money has moved: never tell them it hasn't
 catch { throw new Error(`Your payment went through but we couldn't confirm it yet. Don't pay again. Contact us with booking ${o.booking_id}, payment ${res.razorpay_payment_id}.`); }
 return o.booking_id;
}
function localDemo(){
 S.quote = quoteAll(S).req;
 const id = String(Math.floor(10000+Math.random()*89999)), all = store.get("a2r_bookings",{});
 all[id] = {items:S.items,dates:S.dates,total:quoteAll(S).total,status:"DEMO",email:S.email}; store.set("a2r_bookings",all); return id;
}
function finishBooking(id){
 S.id=id; try{localStorage.removeItem("a2r_draft")}catch{}
 { const all=store.get("a2r_bookings",{}), q=quoteAll(S); all[id]={items:S.items,dates:S.dates,total:q.total,status:S.quote?"QUOTE":"PAID",email:S.email}; store.set("a2r_bookings",all); }
 step=6; render(); history.replaceState(null,"","#book/confirmed");
}

/* ---------- rough preview of a boxed or display ad, in proportion (beta) ---------- */
function drawMock(){
 const el=$("#mock"); if(!el) return;
 const w=Math.min(33,Math.max(2,+S.w||2)), h=Math.min(52,Math.max(2,+S.h||2)), px=Math.min(280/w, 340/h, 40);
 const box=document.createElement("div"); box.className="adbox"+(S.color?"":" bw"); box.style.width=w*px+"px"; box.style.height=h*px+"px";
 if (S._art) { const img=new Image(); img.alt="Your artwork"; img.src=S._art; img.onerror=()=>{ S._art=""; drawMock(); }; box.append(img); }
 else { const p=document.createElement("p"); p.textContent=S.text || "Your words or artwork appear here."; box.append(p); }
 const cap=document.createElement("p"); cap.className="sm muted"; cap.textContent=`${w} × ${h} cm`; el.replaceChildren(box,cap);
 const p=box.querySelector("p"); if(p){ let size=22; do { p.style.fontSize=size+"px"; size--; } while(size>6 && p.scrollHeight>box.clientHeight); }
}
new MutationObserver(()=>{ if($("#mock") && !$("#mock").firstChild) drawMock(); }).observe($("#stepBox"),{childList:true});
$("#stepBox").addEventListener("input",e=>{ if(["w","h","text","color"].includes(e.target.id)) setTimeout(drawMock); });
$("#stepBox").addEventListener("change",e=>{ if(e.target.id!=="file") return; const f=e.target.files[0]; if(S._art) URL.revokeObjectURL(S._art); S._art = f && /^image\//.test(f.type) ? URL.createObjectURL(f) : ""; drawMock(); },true);

/* ---------- uploads: server signs a slot, the file goes straight to storage (Google Cloud Storage in production) ---------- */
const UP_OK = ["application/pdf","image/jpeg","image/png"];
async function upload(input, field, labelId, emptyText){
 const f = input.files[0], err = $("#e-"+field), lbl = $("#"+labelId);
 S[field] = ""; S[field+"Key"] = ""; err.textContent = "";
 if (!f) { lbl.textContent = emptyText; return; }
 if (!UP_OK.includes(f.type)) { err.textContent = "Upload a PDF, JPG or PNG file."; input.value=""; lbl.textContent = emptyText; return; }
 if (!f.size) { err.textContent = "This file is empty. Choose the document again."; input.value=""; lbl.textContent = emptyText; return; }
 if (f.size > 10*1024*1024) { err.textContent = "File must be 10 MB or smaller."; input.value=""; lbl.textContent = emptyText; return; }
 if (location.protocol === "file:" || NO_SERVER) { S[field] = f.name; S[field+"Key"] = "local"; lbl.textContent = NO_SERVER ? "Send this file on WhatsApp: " + f.name : "Attached: " + f.name; return; } // opened without server.js
 S._uploading = (S._uploading||0) + 1; lbl.textContent = "Uploading " + f.name + "...";
 try {
  const slot = await api("/api/upload-url", { type: f.type, size: f.size });
  const r = await fetch(slot.url, { method: "PUT", headers: slot.headers, body: f });
  if (!r.ok) throw new Error();
  S[field] = f.name; S[field+"Key"] = slot.key; lbl.textContent = "Uploaded: " + f.name;
 } catch (x) { err.textContent = (x && x.message && !/fetch|network/i.test(x.message)) ? x.message : "Upload didn't go through. Check your connection and try again."; input.value=""; lbl.textContent = emptyText; }
 finally { S._uploading--; refreshSide(); saveDraft(); }
}



/* live word bar: suggestions for the word being typed, before the space */
const GCACHE = new Map(); let sgTimer = 0, TR_ON = false;
const KB_NAMES = { gu:["Gujarati","ગુજરાતી","makan → મકાન, lagna → લગ્ન, sampark → સંપર્ક"], hi:["Hindi","हिन्दी","makan → मकान, vivah → विवाह, sampark → संपर्क"] };
// on-screen keyboard: one Gujarati layout; the Hindi one is the same letters shifted into Devanagari
const VK_ROWS = [
 "અ આ ઇ ઈ ઉ ઊ ઋ એ ઐ ઓ ઔ",
 "ા િ ી ુ ૂ ૃ ે ૈ ો",
 "ૌ ૅ ૉ ં ઃ ઁ ્ ઼",
 "ક ખ ગ ઘ ઙ ચ છ જ ઝ ઞ",
 "ટ ઠ ડ ઢ ણ ત થ દ ધ ન",
 "પ ફ બ ભ મ ય ર લ વ ળ",
 "શ ષ સ હ ક્ષ જ્ઞ શ્ર",
 "૦ ૧ ૨ ૩ ૪ ૫ ૬ ૭ ૮ ૯",
 "0 1 2 3 4 5 6 7 8 9",
 ". , - / ( ) :"];
const toDeva = s => s.replace(/[\u0A80-\u0AFF]/g, c=>String.fromCharCode(c.charCodeAt(0)-0x180));
// a vowel sign is drawn on a dotted circle so its button isn't blank
const vkKey = k => `<button type="button" data-vk="${k}" aria-label="${k}">${/^\p{M}$/u.test(k)?"◌":""}${k}</button>`;
function vkHTML(){
 const name = KB_NAMES[S.kb]; if (!name) return "";
 const toggle = `<button type="button" class="btn sm" data-vk-toggle aria-expanded="${!!S.vk}">${S.vk?"Hide":"Show"} ${name[0]} keyboard</button>`;
 if (!S.vk) return `<div class="vkb">${toggle}</div>`;
 const rows = VK_ROWS.map(r=>(S.kb==="hi"?toDeva(r)+(r.startsWith(".")?" ।":""):r).split(" "));
 return `<div class="vkb" role="group" aria-label="${name[0]} keyboard" lang="${S.kb}">${toggle}${rows.map(r=>`<div class="vk-row">${r.map(vkKey).join("")}</div>`).join("")}
  <div class="vk-row"><button type="button" class="vk-wide" data-vk=" ">Space</button><button type="button" class="vk-wide" data-vk-del>Delete</button></div></div>`;
}
// types at the cursor, or deletes the character before it
function vkType(text){
 const t=$("#text"); if (!t) return; let a=t.selectionStart, b=t.selectionEnd;
 if (text===null) { if (a===b) { if (!a) return; a -= Array.from(t.value.slice(0,a)).pop().length; } text=""; }
 else if (t.value.length-(b-a)+text.length > t.maxLength) return;
 t.setRangeText(text,a,b,"end"); t.focus(); t.dispatchEvent(new Event("input",{bubbles:true}));
}
// pressing a key must not move the cursor out of the text box
$("#stepBox").addEventListener("mousedown",e=>{ if (e.target.closest(".vkb")) e.preventDefault(); });
// offline fallback; Devanagari sits 0x180 below Gujarati in Unicode
const localSpell = w => S.kb==="hi" ? toDeva(toGujarati(w)) : toGujarati(w);
async function fetchSugg(word){
 const lang = S.kb, ck = lang+word;
 if (GCACHE.has(ck)) return GCACHE.get(ck);
 if (location.protocol==="file:") return [localSpell(word)];
 try { const { options } = await api("/api/transliterate", { word, lang }); const o = options && options.length ? options : [localSpell(word)]; GCACHE.set(ck, o); return o; }
 catch { return [localSpell(word)]; }
}
function liveSugg(t){
 const before = t.value.slice(0, t.selectionStart), m = before.match(/([A-Za-z]+)$/);
 clearTimeout(sgTimer);
 if (!m) return;
 const word = m[1], start = before.length - word.length;
 sgTimer = setTimeout(async () => {
  const opts = await fetchSugg(word);
  // still typing the same word?
  const nb = t.value.slice(0, t.selectionStart);
  if (nb.endsWith(word) && !/[A-Za-z]/.test(nb.slice(-word.length-1, -word.length))) showSugg(word, opts, start, null);
 }, 120);
}
// cur = the Gujarati already in the text (after space), or null while the English word is still being typed
function showSugg(latin, opts, at, cur){
 const row = $("#sgRow"), typed = $("#sgTyped"); if (!row) return;
 typed.textContent = `you typed "${latin}"`;
 row.innerHTML = [...new Set([...opts.slice(0,5), ...(cur?[latin]:[])])].map((o,i)=>`<button type="button" class="chip${(cur?o===cur:i===0)?" on":""}" data-sg="${esc(o)}" data-at="${at}" data-cur="${esc(cur||latin)}" data-latin="${cur?"":"1"}" lang="${o===latin?"en":S.kb}">${esc(o)}</button>`).join("");
}

/* ---------- Google: word spelling while typing, and whole-ad translation (both proxied by server.js) ---------- */
// put Google's best spelling in place of the quick local guess, and offer the alternatives as chips
async function googleWord(t, latin, guess, at){
 if (location.protocol==="file:") return;
 try {
  const options = await fetchSugg(latin);
  if (!options || !options.length) return;
  if (t.value.slice(at, at+guess.length) === guess && options[0] !== guess) {
   const caret = t.selectionStart, d = options[0].length - guess.length;
   t.value = t.value.slice(0,at) + options[0] + t.value.slice(at+guess.length);
   t.setSelectionRange(caret + (caret > at ? d : 0), caret + (caret > at ? d : 0));
   t.dispatchEvent(new Event("input",{bubbles:true}));
  }
  showSugg(latin, options, at, options[0]);
 } catch { /* keep the local spelling */ }
}
function swapWord(at, cur, pick, latin){
 const t=$("#text"); if (!t || t.value.slice(at, at+cur.length) !== cur) return;
 if (latin) { const rest = t.value.slice(at+cur.length); t.value = t.value.slice(0,at) + pick + " " + rest.replace(/^ /,""); const c = at + pick.length + 1; t.setSelectionRange(c,c); t.focus(); t.dispatchEvent(new Event("input",{bubbles:true})); $("#sgRow").innerHTML = `<span class="hint">Used ${esc(pick)}. Keep typing.</span>`; return; }
 t.value = t.value.slice(0,at) + pick + t.value.slice(at+cur.length);
 t.dispatchEvent(new Event("input",{bubbles:true}));
 $$("#sugg [data-sg]").forEach(b=>{ b.dataset.cur = pick; b.classList.toggle("on", b.dataset.sg===pick); });
 t.focus();
}
let lastEnglish = "";
async function translateAd(lang){
 const t=$("#text"), msg=$("#trMsg"); if (!t) return;
 if (!/[A-Za-z]/.test(t.value)) { msg.textContent = "Write the ad in English first."; return; }
 msg.textContent = "Translating...";
 try {
  const { text, by } = await api("/api/translate", { text: t.value, lang });
  lastEnglish = t.value; t.value = text; t.dispatchEvent(new Event("input",{bubbles:true}));
  msg.innerHTML = `Translated by ${esc(by)}. Please check names and numbers. <button type="button" class="btn sm ghost" data-undo-tr>Undo</button>`;
 } catch (x) { msg.textContent = x.message || "Translation failed. Please try again."; }
}
document.addEventListener("click", e => { if (e.target.closest("[data-undo-tr]") && lastEnglish) { const t=$("#text"); t.value=lastEnglish; lastEnglish=""; t.dispatchEvent(new Event("input",{bubbles:true})); $("#trMsg").textContent=""; } });

/* ---------- phonetic English → Gujarati (no keyboard setup needed) ---------- */
// ponytail: simple phonetic scheme (like most Gujarati typing tools); upgrade to a dictionary-backed IME if customers need exact spellings
const GU_V = [["aa","આ","ા"],["ai","ઐ","ૈ"],["au","ઔ","ૌ"],["ee","ઈ","ી"],["ii","ઈ","ી"],["oo","ઊ","ૂ"],["uu","ઊ","ૂ"],["ru","ઋ","ૃ"],["a","અ",""],["i","ઇ","િ"],["u","ઉ","ુ"],["e","એ","ે"],["o","ઓ","ો"],["A","આ","ા"],["I","ઈ","ી"],["U","ઊ","ૂ"]];
const GU_C = [["ksh","ક્ષ"],["chh","છ"],["Sh","ષ"],["sh","શ"],["kh","ખ"],["gh","ઘ"],["ch","ચ"],["jh","ઝ"],["Th","ઠ"],["Dh","ઢ"],["th","થ"],["dh","ધ"],["ph","ફ"],["bh","ભ"],["jn","જ્ઞ"],["ny","ઞ"],["k","ક"],["g","ગ"],["c","ક"],["j","જ"],["T","ટ"],["D","ડ"],["N","ણ"],["t","ત"],["d","દ"],["n","ન"],["p","પ"],["f","ફ"],["b","બ"],["m","મ"],["y","ય"],["r","ર"],["l","લ"],["L","ળ"],["v","વ"],["w","વ"],["s","સ"],["h","હ"],["z","ઝ"],["q","ક"],["x","ક્સ"]];
function toGujarati(word){
 let out="", i=0, cons=false;
 const match = list => list.find(([k]) => word.startsWith(k, i) || (k.length>1 && k===k.toLowerCase() && word.slice(i, i+k.length).toLowerCase()===k && !/[A-Z]/.test(word.slice(i, i+k.length).slice(1))));
 while (i < word.length) {
  // anusvara: capital M, or n/m after a vowel and before a consonant of the same family (sampark → સંપર્ક)
  if (word[i]==="M" || (i>0 && !cons && ((word[i]==="n" && /[kgcjtdTD]/.test(word[i+1]||"")) || (word[i]==="m" && /[pb]/.test(word[i+1]||""))))) { out+="ં"; i++; continue; }
  const v = GU_V.find(([k]) => word.startsWith(k, i)) || GU_V.find(([k]) => k.length>1 && word.slice(i,i+k.length).toLowerCase()===k);
  if (v) { out += cons ? v[2] : v[1]; cons=false; i+=v[0].length; continue; }
  const c = GU_C.find(([k]) => word.startsWith(k, i)) || GU_C.find(([k]) => word.slice(i,i+k.length).toLowerCase()===k.toLowerCase() && k===k.toLowerCase());
  if (c) { if (cons) out += "્"; out += c[1]; cons=true; i+=c[0].length; continue; }
  out += word[i]; cons=false; i++;
 }
 return out;
}
function closeWizard(){ $("#wiz").close(); }
if (location.protocol!=="file:") fetch("/api/features",{method:"POST"}).then(r=>{ if(r.status===404){ NO_SERVER=true; if($("#wiz").open) render(); } return r.json(); }).then(f=>{ OTP_ON=!!f.otp; TR_ON=!!f.translate; }).catch(()=>{});
$("#wiz").addEventListener("close",()=>history.replaceState(null,"",location.pathname+location.search));
$("#wiz").addEventListener("cancel",e=>{ if(step===5) e.preventDefault(); });
$("#next").onclick=()=>go(1); $("#back").onclick=()=>go(-1); $("#wzClose").onclick=()=>{ if(step!==5) closeWizard(); };

function openWizardAt(pre={}){
 // editions that are no longer on the card are dropped
 const it = pre.items ? pre.items.filter(i=>bookable(i.paper)&&P.some(p=>p.name===i.paper && p.cities.includes(i.city))) : pre.paper && pre.city ? [{paper:pre.paper,city:pre.city}] : [];
 S = fresh({...pre, items:it, _open: pre.paper||""}); delete S.paper; delete S.city;
 viewMonth=minDate(); viewMonth.setDate(1); step = 0;
 render(); $("#wiz").showModal();
}
/* global triggers */
document.addEventListener("click",e=>{
 const b = e.target.closest("[data-book],[data-paper],[data-cat],[data-city],[data-open],[data-close]");
 if (!b || b.closest("#wiz")) return;
 if (b.dataset.close!==undefined){ b.closest("dialog").close(); return; }
 if (b.dataset.open){ e.preventDefault(); $("#"+b.dataset.open).showModal(); return; }
 e.preventDefault();
 if (b.dataset.paper && !bookable(b.dataset.paper)) return;
 const pre = {};
 if (b.dataset.book) pre.type=b.dataset.book;
 if (b.dataset.type) pre.type=b.dataset.type;
 if (b.dataset.cat) pre.cat=b.dataset.cat;
 if (b.dataset.paper) pre.paper=b.dataset.paper;
 if (b.dataset.city) { pre._cityF=b.dataset.city; const p=P.find(x=>x.name===pre.paper); if(p&&p.cities.includes(b.dataset.city)) pre.city=b.dataset.city; }
 if (pre.paper && !pre.city){ const p=P.find(x=>x.name===pre.paper); if(p.cities.length===1) pre.city=p.cities[0]; }
 openWizardAt(pre);
});
$("#heroSearch").addEventListener("submit",e=>{ e.preventDefault(); const paper=$("#hsPaper").value, city=$("#hsCity").value, p=P.find(x=>x.name===paper);
 // show prices, not a form: the rate finder below, with the chosen paper first
 const offered = $$("#fCity option").map(o=>o.value);
 if (city) $("#fCity").value = city;
 else if (p && !p.cities.includes($("#fCity").value)) $("#fCity").value = p.cities.find(c=>offered.includes(c)) || $("#fCity").value;
 finderPick = paper; runFinder();
 const missing = p && !p.cities.includes($("#fCity").value);
 $("#fNote").hidden = !missing; $("#fNote").textContent = missing ? `${paper} has no ${$("#fCity").value} edition. These papers do.` : "";
 $(".finder").scrollIntoView({block:"start"}); $("#fCat").focus({preventScroll:true}); });
// resume a draft when the page is opened (or reloaded) at #book/step-N
if (location.hash.startsWith("#book")){
 const d = store.get("a2r_draft",null); if(d?.S?.items) d.S.items=d.S.items.filter(i=>bookable(i.paper)&&P.some(p=>p.name===i.paper&&p.cities.includes(i.city)));
 S = fresh(d?.S||{}); viewMonth=minDate(); viewMonth.setDate(1);
 S.dates = S.dates.filter(k=>new Date(k+"T00:00")>=minDate());
 const want = Math.min(4, (+(location.hash.match(/step-(\d)/)||[])[1]||1)-1);
 step = 0; while(step<want && !Object.keys(validate()).length) step++;
 render(); $("#wiz").showModal();
}

/* track + login */
/* ---------- display ad sizes (newspaper-display-booking.html) ---------- */
const SIZES = [["Small strip","8 × 5 cm",8,5],["Quarter column","8 × 12 cm",8,12],["Eighth page","16 × 13 cm",16,13],["Quarter page","16 × 25 cm",16,25],["Half page","33 × 25 cm",33,25],["Full page","33 × 50 cm",33,50]];
if (document.getElementById("dsPaper")){
 const DP=P.filter(p=>bookable(p.name)&&p.cities.some(c=>boxRate(p,c,"da","")!=null)); $("#dsPaper").append(...DP.map(p=>opt(p.name)));
 const fillDs=()=>{ const p=P.find(x=>x.name===$("#dsPaper").value); $("#dsCity").replaceChildren(...p.cities.map(c=>opt(c))); };
 const drawDs=()=>{ const p=$("#dsPaper").value, city=$("#dsCity").value;
  $("#dsTable").innerHTML = SIZES.map(([n,lbl],i)=>`<tr style="--d:${i}"><td><b>${n}</b><br><small class="muted">${lbl}</small></td><td><button class="btn sm primary" data-book="da" data-paper="${esc(p)}" data-city="${esc(city)}" data-cat="Business">Get a quote</button></td></tr>`).join("");
 };
 $("#dsPaper").addEventListener("change",()=>{fillDs();drawDs();}); $("#dsCity").addEventListener("change",drawDs);
 fillDs(); drawDs();
}

/* ---------- manage booking (my/sign-in.html) ---------- */
const STATUS={QUOTE:"Quote requested. We'll call you.",CREATED:"Awaiting payment",PAID:"Paid. Our desk is reviewing your ad.",APPROVED:"Approved. Waiting for the publish date.",REJECTED:"Not accepted. We'll contact you.",REFUNDED:"Refunded",DEMO:"Demo booking",PUBLISHED:"Published",EXTRA:"Extra amount paid",EXPIRED:"Expired: the payment was not completed. Start a new booking."};
const clipLinks = b => (b.clippings||[]).map(c=>`<a class="btn sm" href="${esc(c.url)}" target="_blank" rel="noopener">Clipping ${esc(fmt(c.date))}</a>`).join(" ");
async function findBooking(id,email){
 try{ const r=await fetch(`/api/booking/${encodeURIComponent(id)}?email=${encodeURIComponent(email)}`); if(r.ok) return {id,...(await r.json())}; }catch{}
 const b=store.get("a2r_bookings",{})[id]; // browser-only copy (demo mode / static hosting)
 return b && (!b.email || b.email.toLowerCase()===email.toLowerCase()) ? {id,...b} : null;
}
const TONE={PAID:"good",APPROVED:"good",PUBLISHED:"good",CREATED:"wait",QUOTE:"wait",REJECTED:"bad"};
var NO_SERVER = false; // var: render() may read it before this line runs
var OTP_ON = false; // true when the server can email codes
function waBooking(){
 const q = quoteAll(S);
 return "https://wa.me/919879207132?text=" + encodeURIComponent(["New ad booking",
  [TYPES[S.type].n, S.cat, S.sub, S.child, areasFor(S.cat,S.items).includes(S.area)?S.area:""].filter(Boolean).join(" / "),
  "Editions: " + S.items.map(i=>i.paper+", "+i.city).join("; "),
  "Dates: " + [...S.dates].sort().join(", "),
  S.type==="ct" ? "" : `Size: ${S.w} x ${S.h} cm${S.color?", colour":""}`,
  S.enh.length ? "Extras: " + S.enh.map(k=>(ENH.find(x=>x[0]===k)||[k,k])[1]).join(", ") : "",
  S.text ? "Ad text: " + S.text : "",
  q.req ? "Rate: please quote" : "Estimate: " + inr(q.total) + " incl. GST",
  [S.name, S.phone, S.email, S.gstin].filter(Boolean).join(" | "),
  S.waSame ? "" : "WhatsApp: " + S.whatsapp,
  S.file || S.doc ? "I will attach: " + [S.file, S.doc].filter(Boolean).join(", ") : ""].filter(Boolean).join("\n"));
}
const waAbout = (what,id) => `https://wa.me/919879207132?text=${encodeURIComponent(what+" "+id)}`;
function showBookings(list,who){
 $("#siWho").textContent=who; $("#siOut").hidden=false;
 $("#siList").innerHTML = list.length ? list.map(b=>`<article class="box bk">
  <div class="bk-head"><h3>${esc(b.id)}</h3><span class="st ${TONE[b.status]||""}">${esc(STATUS[b.status]||b.status)}</span></div>
  <p class="muted sm">${(b.items||[]).map(i=>esc(i.paper)+", "+esc(i.city)).join("; ")}<br>${(b.dates||[]).map(fmt).join(", ")}</p>
  <p class="bk-total">${b.total?inr(b.total):"Price to be quoted"}</p>
  ${b.reason?`<p class="sm"><b>Reason</b>: <span data-noi18n>${esc(b.reason)}</span></p>`:""}
  ${b.status==="CREATED"?`<p class="sm">Payment not received yet. Message us to pay for this booking.</p>`:""}
  <div class="bk-acts">${b.status==="CREATED"?`<a class="btn sm primary" href="${waAbout("Payment for booking",b.id)}">Help with payment</a>`:""}
   ${b.invoice_url?`<a class="btn sm primary" href="${esc(b.invoice_url)}" target="_blank" rel="noopener">Invoice</a>`:""} ${clipLinks(b)}
   ${b.ad?`<button class="btn sm" type="button" data-again="${esc(b.id)}">Book again <span class="beta">Beta</span></button>`:""}
   <a class="btn sm" href="${waAbout("Change release date for",b.id)}">Change date</a>
   <a class="btn sm" href="${waAbout("Documents for booking",b.id)}">Send documents</a></div></article>`).join("")
  : `<div class="box" style="text-align:center"><h3>No bookings yet</h3><p class="muted">Your newspaper ads appear here after you book.</p><button class="btn primary" data-book>Book an ad</button></div>`;
 $("#siOut").scrollIntoView({behavior:"smooth",block:"start"});
 // the same ad in the same papers; the customer picks new dates (files are asked for again)
 $$("[data-again]",$("#siList")).forEach(btn=>btn.addEventListener("click",()=>{ const b=list.find(x=>x.id===btn.dataset.again);
  openWizardAt({...b.ad, items:b.items, email:$("#siEmail").value.trim()});
  step = !S.items.length ? 1 : S.type!=="ct" || REQUIRED_DOCS[S.cat] ? 2 : 3; render(); }));
}
if (document.getElementById("lookForm")){
 $("#lookForm").addEventListener("submit",async e=>{ e.preventDefault();
  const id=$("#siId").value.trim().toUpperCase(), em=$("#siEmail").value.trim(), err=$("#lookErr"), go=$("#lookForm button");
  if(!id){err.textContent="Enter the Ad ID from your confirmation.";return $("#siId").focus();}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){err.textContent="Enter the email you used while booking.";return $("#siEmail").focus();}
  err.textContent=""; go.disabled=true;
  const b=await findBooking(id,em); go.disabled=false;
  if(!b){$("#siOut").hidden=true; err.textContent="We couldn't find a booking with that ID and email. Check both, or message us on WhatsApp."; return;}
  showBookings([b],`Booking ${id}`);
 });
}

/* ---------- inner-page widgets ---------- */
// these pages are built ahead of time; a rate changed in the admin panel is filled in here
$$("[data-quote]").forEach(el=>{ const [paper,city,cat]=el.dataset.quote.split("|"), q=quote({paper,city,cat,type:"ct",text:"w ".repeat(10),enh:[],dates:[1]}); if(q) el.textContent=inr(q.sub); });
$$("[data-rate-label]").forEach(el=>{ const [name,city,cat]=el.dataset.rateLabel.split("|"), p=P.find(x=>x.name===name); if(p) el.textContent=rateLabel(p,city,"ct",cat||""); });
// city x category: sort table
document.querySelector("[data-sort]") && document.addEventListener("click",e=>{
 const b=e.target.closest("[data-sort]"); if(!b) return;
 $$("[data-sort]").forEach(x=>x.setAttribute("aria-pressed",x===b));
 const rows=$$("#ccTable tr"), en=r=>r.dataset.lang==="English"?0:1;
 rows.sort((a,c)=> b.dataset.sort==="price" ? a.dataset.price-c.dataset.price : en(a)-en(c) || a.dataset.price-c.dataset.price).forEach(r=>$("#ccTable").append(r));
});
// display: size tabs filter the table
let dsFmt="all";
if (document.getElementById("dsTabs")){
 const show={all:()=>true,full:n=>n==="Full page",half:n=>n==="Half page",quarter:n=>/Quarter|Eighth/.test(n),strip:n=>/strip|column/i.test(n)};
 const apply=()=>$$("#dsTable tr").forEach(r=>r.hidden=!show[dsFmt](r.querySelector("b").textContent));
 $("#dsTabs").addEventListener("click",e=>{const b=e.target.closest("[data-fmt]"); if(!b) return; dsFmt=b.dataset.fmt; $$("#dsTabs [data-fmt]").forEach(x=>x.setAttribute("aria-pressed",x===b)); apply();});
 new MutationObserver(apply).observe($("#dsTable"),{childList:true});
}
// display: hero quote form opens booking prefilled
if (document.getElementById("dqForm")){
 $("#dqPaper").append(...P.filter(p=>bookable(p.name)).map(p=>opt(p.name)));
 const f=()=>$("#dqCity").replaceChildren(...P.find(x=>x.name===$("#dqPaper").value).cities.map(c=>opt(c)));
 $("#dqPaper").addEventListener("change",f); f();
 $("#dqSame").addEventListener("change",e=>{ $("#dqWaFld").hidden=e.target.checked; $("#dqWa").required=!e.target.checked; });
 $("#dqForm").addEventListener("submit",async e=>{ e.preventDefault(); const btn=e.target.querySelector("button"), out=$("#dqDone"); btn.disabled=true; out.textContent="";
  try { const r = await api("/api/enquiry", {name:$("#dqName").value, phone:$("#dqPhone").value, whatsapp:$("#dqSame").checked?"":$("#dqWa").value, paper:$("#dqPaper").value, city:$("#dqCity").value, text:`Section: ${$("#dqSec").value}. ${$("#dqMsg").value}`});
   out.textContent = `Thank you. We will call you soon. Your enquiry number is ${r.booking_id}.`; $("#dqName").value=$("#dqPhone").value=$("#dqMsg").value=""; }
  catch { out.textContent = "Couldn't send. Please call or WhatsApp +91 98792 07132."; }
  btn.disabled=false; });
}

// Lead clicks for Google Tag Manager: call, WhatsApp and booking starts. GTM turns these into GA4 events.
document.addEventListener("click", e => {
  const el = e.target.closest("a,button"); if (!el) return;
  const href = el.getAttribute("href") || "";
  const ev = href.startsWith("tel:") ? "call_click" : /wa\.me|whatsapp\.com/.test(href) ? "whatsapp_click" : (el.dataset.cat || el.dataset.paper || el.dataset.book !== undefined) ? "start_booking" : "";
  if (ev) (window.dataLayer = window.dataLayer || []).push({ event: ev, paper: el.dataset.paper || "", city: el.dataset.city || "", category: el.dataset.cat || "" });
});
