"""Responsive check. Run from the repo root after any layout change:

    uv run --with playwright python qa/responsive.py            # all sizes
    uv run --with playwright python qa/responsive.py --quick    # 4 sizes, for a fast look

Starts its own server on a scratch folder (no real data), opens the public pages, the booking form (every step),
the sign-in page and every admin screen at each size, and fails (exit 1) on: sideways scrolling, content past the
screen edge, buttons covered by something else or smaller than 24px, broken images, text under 12px.
Touch targets under 44px are listed as warnings. Screenshots of failures go to qa/out/ (git-ignored)."""
import subprocess, os, sys, time, tempfile, json, datetime, collections, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, "qa", "out"); os.makedirs(OUT, exist_ok=True)
PORT, PW = "4590", "qa-local-only"; BASE = f"http://localhost:{PORT}"
DESKTOP = [("1920x1080", 1920, 1080), ("1600x900", 1600, 900), ("1440x900", 1440, 900), ("1366x768", 1366, 768), ("1280x720", 1280, 720)]
TABLET = [("iPad Pro", 1024, 1366), ("iPad Air", 820, 1180), ("Galaxy Tab", 800, 1280)]
MOBILE = [("iPhone SE", 375, 667), ("iPhone 14", 390, 844), ("iPhone Pro Max", 430, 932), ("Galaxy S", 360, 800), ("Pixel", 412, 915)]
VPS = [(n, w, h, "landscape") for n, w, h in DESKTOP]
for n, w, h in TABLET + MOBILE: VPS += [(n, w, h, "portrait"), (n, h, w, "landscape")]
if "--quick" in sys.argv: VPS = [v for v in VPS if (v[0], v[3]) in {("1366x768", "landscape"), ("iPad Air", "portrait"), ("iPhone SE", "portrait"), ("Galaxy S", "landscape")}]
PAGES = ["/", "/about.html", "/contact.html", "/privacy-policy.html", "/newspaper-display-booking.html", "/newspaper/city/ahmedabad/business.html", "/gu/besnu.html", "/my/sign-in.html", "/newspaper/gujarat-samachar.html", "/guides/name-change-process.html", "/guides/lost-share-certificate-notice.html", "/book-now.html"]
ADMIN_TABS = ["publishers", "rates", "offers", "blocked", "reports", "customers", "reminders", "history", "agencies", "staff", "gst"]

CHECK = """(touch) => {
  const vw = innerWidth, out = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0; };
  const sel = e => { let s = e.tagName.toLowerCase(); if (e.id) return s + '#' + e.id; const c = [...e.classList].slice(0, 2).join('.'); return s + (c ? '.' + c : '') + (e.textContent && e.children.length === 0 ? '"' + e.textContent.trim().slice(0, 24) + '"' : ''); };
  const scrolls = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (['auto', 'scroll', 'hidden', 'clip'].includes(o) && p.scrollWidth > p.clientWidth) return true; } return false; };
  const add = (kind, e, note) => out.push({ kind, sel: sel(e), note: note || '' });
  if (document.documentElement.scrollWidth > vw + 1) out.push({ kind: 'sideways-scroll', sel: 'html', note: document.documentElement.scrollWidth + ' > ' + vw });
  const dlg = document.querySelector('dialog[open]'), scope = dlg || document;
  const hid = e => e.closest('[aria-hidden=true],details:not([open])') && !e.matches('details:not([open]) > summary'), hidden = e => hid(e) && !e.matches('details:not([open]) > summary *');
  const all = [...scope.querySelectorAll('body *, *')].filter(e => vis(e) && !e.closest('svg') && !hid(e));
  for (const e of all) { const r = e.getBoundingClientRect(); if (r.right > vw + 1 && !scrolls(e) && getComputedStyle(e).position !== 'fixed' && !e.closest('[class*=marquee],[class*=ticker]')) { if (!all.some(p => p !== e && p.contains(e) && p.getBoundingClientRect().right > vw + 1)) add('past-edge', e, Math.round(r.right) + ' > ' + vw); } }
  const inter = scope.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[tabindex="0"]');
  for (const e of inter) { if (!vis(e) || e.disabled || hid(e) || e.matches('.skip')) continue; const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if ((s.display === 'inline' && e.tagName === 'A') || e.type === 'checkbox' || e.type === 'radio' || e.type === 'file') continue; // inline links and native boxes are exempt
    if (r.width < 24 || r.height < 24) add('tiny-target', e, Math.round(r.width) + 'x' + Math.round(r.height));
    else if (touch && (r.width < 44 || r.height < 44)) add('small-target-warn', e, Math.round(r.width) + 'x' + Math.round(r.height));
    if (r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= vw) { const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (t && !e.contains(t) && !t.contains(e) && !e.closest('label')?.contains(t) && !t.closest('.wz-foot') && !e.matches('.wa')) add('covered', e, 'under ' + sel(t)); } }
  for (const e of scope.querySelectorAll('p,span,a,li,td,th,label,button,small,b,strong,h1,h2,h3,div')) { if (!vis(e) || hid(e) || [...e.childNodes].every(n => n.nodeType !== 3 || !n.textContent.trim())) continue; const f = parseFloat(getComputedStyle(e).fontSize); if (f > 0 && f < 12) add('tiny-text', e, f + 'px'); }
  for (const i of scope.querySelectorAll('img')) { if (!vis(i) || hid(i)) continue; if (i.complete && i.naturalWidth === 0) add('broken-image', i, i.src.slice(-40)); }
  for (const e of all) { const s = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 2 && ['hidden', 'clip'].includes(s.overflowX) && s.textOverflow !== 'ellipsis' && e.children.length === 0 && e.textContent.trim() && e.clientWidth > 1 && !e.matches('.sr')) add('clipped-text', e, e.scrollWidth + ' > ' + e.clientWidth); }
  return out; }"""

TOUCH = [False]; found = collections.OrderedDict(); shots = set(); n_checks = 0
def record(page, where, vp, items, label):
    global n_checks; n_checks += 1
    for it in items:
        key = (it["kind"], where, it["sel"]); d = found.setdefault(key, {"kind": it["kind"], "where": where, "sel": it["sel"], "note": it["note"], "vps": []}); d["vps"].append(vp[0] + " " + vp[3][0])
        if it["kind"] not in ("small-target-warn",) and key not in shots:
            shots.add(key); page.screenshot(path=os.path.join(OUT, f"{len(shots):03d}-{it['kind']}-{vp[0].replace(' ', '')}-{vp[3]}.png".replace("/", "_")))
            d["shot"] = f"{len(shots):03d}"

def wizard(page, step):
    day = (datetime.date.today() + datetime.timedelta(days=20)).isoformat()
    page.evaluate("""([d, step]) => { openWizardAt({cat:"Business",items:[{paper:"Sandesh",city:"Ahmedabad"}],dates:[d],text:"Shop for sale in Navrangpura Ahmedabad contact owner today",name:"Test Person",phone:"9000000001",email:"t@example.com",terms:true});
      S.sub=(SUBCATS[S.cat]||[])[0]||""; S.child=(CHILDCATS[S.cat+"|"+S.sub]||[])[0]||""; step=step; render(); }""", [day, step]); page.wait_for_timeout(450)

def main():
    keep = tempfile.mkdtemp(); data = os.path.join(ROOT, 'data'); had = os.path.isdir(data)
    if had: shutil.copytree(data, os.path.join(keep, 'data'))  # the test creates bookings and offers; put your data back afterwards
    srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env={"PATH": os.environ["PATH"], "PORT": PORT, "DATA_DIR": tempfile.mkdtemp(), "ADMIN_PASSWORD": PW}, stdout=subprocess.DEVNULL); time.sleep(1.5)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(); seed = b.new_page(); seed.goto(BASE + "/admin"); seed.fill("#user", "admin"); seed.fill("#pass", PW); seed.click("#go"); seed.wait_for_url("**/admin"); seed.wait_for_timeout(800)
            iso = lambda d: (datetime.datetime.utcnow() + datetime.timedelta(days=d)).isoformat() + "Z"  # an offer, so the banner is tested too
            seed.evaluate("""async ([f, t]) => fetch('/api/admin/campaign', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({name:'Test offer', pct:10, from:f, to:t, papers:[]})})""", [iso(-1), iso(3)])
            seed.goto(BASE + "/"); seed.wait_for_timeout(500); wizard(seed, 4); seed.evaluate("go(1)"); seed.wait_for_timeout(2500)  # one demo booking for the admin screens
            for vp in VPS:
                name, w, h, ori = vp; touch = name not in dict((n, 1) for n, _, _ in DESKTOP)
                ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if touch else 1, has_touch=touch, is_mobile=touch and w < 700)
                TOUCH[0] = touch; page = ctx.new_page(); print(f"{name} {ori} {w}x{h}", flush=True)
                for path in PAGES:
                    page.goto(BASE + path); page.wait_for_timeout(350); record(page, path, vp, page.evaluate(CHECK, TOUCH[0]), path)
                    if path == "/":  # the menu, if the size has one
                        for toggle in page.query_selector_all("header button[aria-expanded], .menu-btn, #menuBtn"):
                            if toggle.is_visible(): toggle.click(); page.wait_for_timeout(250); record(page, "/ (menu open)", vp, page.evaluate(CHECK, TOUCH[0]), "menu"); toggle.click(); break
                page.goto(BASE + "/"); page.wait_for_timeout(400)
                for step in range(5):
                    wizard(page, step); record(page, f"booking form step {step + 1}", vp, page.evaluate(CHECK, TOUCH[0]), "wizard")
                page.goto(BASE + "/admin"); page.wait_for_timeout(300); record(page, "admin sign-in", vp, page.evaluate(CHECK, TOUCH[0]), "login")
                page.fill("#user", "admin"); page.fill("#pass", PW); page.click("#go"); page.wait_for_url("**/admin"); page.wait_for_timeout(1000)
                record(page, "admin bookings", vp, page.evaluate(CHECK, TOUCH[0]), "bookings")
                row = page.query_selector("[data-row] .id, tbody .id")
                if row: row.click(); page.wait_for_timeout(500); record(page, "admin booking detail", vp, page.evaluate(CHECK, TOUCH[0]), "detail"); page.keyboard.press("Escape")
                for tab in ADMIN_TABS:
                    t = page.query_selector(f"[data-view={tab}]")
                    if t: t.click(); page.wait_for_timeout(450); record(page, "admin " + tab, vp, page.evaluate(CHECK, TOUCH[0]), tab)
                ctx.close()
    finally:
        srv.kill(); time.sleep(0.3); shutil.rmtree(data, ignore_errors=True)
        if had: shutil.copytree(os.path.join(keep, 'data'), data)
    fails = [d for d in found.values() if d["kind"] != "small-target-warn" and d["kind"] != "clipped-text"]; warns = [d for d in found.values() if d not in fails]
    by = collections.Counter(d["kind"] for d in found.values())
    print(f"\n{n_checks} page checks at {len(VPS)} sizes. Failures: {len(fails)}  Warnings: {len(warns)}  {dict(by)}")
    for d in fails: print(f"FAIL {d['kind']:15} {d['where']:46} {d['sel']:40} {d['note']:20} [{len(d['vps'])} sizes: {', '.join(d['vps'][:4])}{'...' if len(d['vps']) > 4 else ''}] shot {d.get('shot', '-')}")
    for d in warns[:25]: print(f"warn {d['kind']:15} {d['where']:46} {d['sel']:40} {d['note']:20} [{len(d['vps'])} sizes]")
    json.dump(list(found.values()), open(os.path.join(OUT, "report.json"), "w"), indent=1); sys.exit(1 if fails else 0)
main()
