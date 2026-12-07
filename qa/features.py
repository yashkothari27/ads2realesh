"""Feature check for the admin tools and the coupon / offer / blocked-date / payment rules, through the real pages and API.

    uv run --with playwright python qa/features.py

Runs its own server on a scratch copy of the local data, then puts your data back. Exits 1 on the first wrong result."""
import subprocess, os, sys, time, json, datetime, shutil, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT, PW = "4591", "qa" + os.urandom(6).hex(); BASE = f"http://localhost:{PORT}"
PW2 = "st" + os.urandom(8).hex()  # throwaway staff login for the local test server
fails = []
def check(name, ok, got=""):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f"  -> {got}"), flush=True)
    if not ok: fails.append(name)

def main():
    data = os.path.join(ROOT, "data"); keep = tempfile.mkdtemp(); had = os.path.isdir(data)
    if had: shutil.copytree(data, os.path.join(keep, "data"))
    shutil.rmtree(data, ignore_errors=True)
    srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env={"PATH": os.environ["PATH"], "PORT": PORT, "ADMIN_PASSWORD": PW}, stdout=subprocess.DEVNULL); time.sleep(1.5)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(); a = b.new_page(viewport={"width": 1280, "height": 900}); errs = []; a.on("pageerror", lambda e: errs.append(str(e)))
            a.on("dialog", lambda d: d.accept())
            a.goto(BASE + "/admin"); a.fill("#user", "admin"); a.fill("#pass", PW); a.click("#go"); a.wait_for_url("**/admin"); a.wait_for_timeout(1000)
            adm = lambda url, body=None: a.evaluate("""async ([u, b]) => { const r = await fetch(u, b === null ? {} : {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(b)}); return [r.status, await r.json().catch(() => ({}))]; }""", [url, body])
            cust = b.new_page(); api = lambda url, body: cust.evaluate("""async ([u, b]) => { const r = await fetch(u, {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(b)}); return [r.status, await r.json().catch(() => ({}))]; }""", [url, body])
            cust.goto(BASE + "/"); cust.wait_for_timeout(500)
            day = (datetime.date.today() + datetime.timedelta(days=20)).isoformat(); day2 = (datetime.date.today() + datetime.timedelta(days=21)).isoformat()
            def order(phone="9000000001", email="a@example.com", dates=None, coupon=None, paper="Sandesh"):
                body = cust.evaluate("""([d, p, e, paper]) => { openWizardAt({cat:"Business",items:[{paper,city:"Ahmedabad"}],dates:d,text:"Shop for sale in Navrangpura Ahmedabad contact owner today",name:"Test Person",phone:p,email:e,terms:true}); S.sub=(SUBCATS[S.cat]||[])[0]||""; S.child=(CHILDCATS[S.cat+"|"+S.sub]||[])[0]||""; return JSON.parse(JSON.stringify({...S, _lang:undefined, _cityF:undefined, _open:undefined, _paperQ:undefined, _order:undefined, _art:undefined})); }""", [dates or [day], phone, email, paper])
                if coupon: body["coupon"] = {"code": coupon}
                return api("/api/order", body)
            for city in ["Bhavnagar", "Bhuj"]:
                sub = cust.evaluate("c => quoteAll({type:'ct',cat:'Property',items:[{paper:'Gujarat Samachar',city:c}],dates:['2030-01-07'],text:'Flat for rent'}).sub", city)
                check(f"Gujarat Samachar {city} bills at least 25 words", sub == 150, sub)
            # ---- coupons
            st, j = adm("/api/admin/coupon", {"code": "newyear10", "pct": 10, "once": True, "max": 2}); check("owner can add a coupon", st == 200, j)
            st, j = adm("/api/admin/coupon", {"code": "NEWYEAR10", "flat": 50}); check("duplicate code refused", st == 400 and "already exists" in j.get("error", ""), j)
            st, j = adm("/api/admin/coupon", {"code": "BAD", "pct": 10, "flat": 10}); check("percent and flat together refused", st == 400, j)
            st, j = adm("/api/admin/coupon", {"code": "BAD", "pct": 95}); check("over 90% refused", st == 400, j)
            plain = order()[1]["amount"]; check("order without a code has a price", plain > 10000, plain)
            st, j = order(coupon="NEWYEAR10"); check("a valid code takes 10% off before GST", st == 200 and abs(j.get("amount") - plain * 0.9) <= 1, (j, plain))
            st, j = order(coupon="WRONG"); check("a wrong code is refused", st == 400, j)
            st, j = order(coupon="NEWYEAR10", phone="9000000002", email="b@example.com"); check("a different customer can use it too", st == 200, j)
            st, j = order(coupon="NEWYEAR10", phone="9000000003", email="c@example.com"); check("limit of 2 holds while two orders are in progress", st == 400 and "used up" in j.get("error", ""), j)
            adm("/api/admin/coupon", {"code": "OPEN5", "pct": 5}); st, j = api("/api/coupon", {"code": "OPEN5", "phone": "9000000001", "email": "a@example.com"}); st2, j2 = api("/api/coupon", {"code": "OPEN5", "phone": "9000000001", "email": "a@example.com"}); check("checking a code twice doesn't use it up", st == 200 and st2 == 200 and j["pct"] == 5, (j, j2))
            forged = cust.evaluate("""async () => { const r = await fetch('/api/order', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({...S, coupon:{code:'FAKE50', pct:90}})}); return [r.status, await r.json()]; }""")
            check("a made-up coupon object is refused, not trusted", forged[0] == 400 or forged[1].get("amount") in (None,) , forged)
            st, j = api("/api/order", {**cust.evaluate("() => JSON.parse(JSON.stringify(S))"), "coupon": {"code": "OPEN5", "pct": 90, "flat": 99999}}); check("price comes from the stored coupon, not the browser's numbers", st == 200 and abs(j.get("amount") - plain * 0.95) <= 1, (j, plain))
            for i in range(11): api("/api/coupon", {"code": f"GUESS{i}", "phone": "9000000001", "email": "a@example.com"})
            st, j = api("/api/coupon", {"code": "NEWYEAR10"}); check("guessing codes gets locked out", st == 429, (st, j))
            # ---- blocked dates
            st, j = adm("/api/admin/block", {"paper": "Sandesh", "from": day, "note": "Diwali"}); check("owner can block a date", st == 200, j)
            cust.reload(); cust.wait_for_timeout(500)
            st, j = order(dates=[day]); check("an order for a blocked date is refused", st == 400 and "does not publish" in j.get("error", ""), j)
            st, j = order(dates=[day2]); check("the next day is fine", st == 200, j)
            st, j = order(dates=[day], paper="Divya Bhaskar"); check("another paper still publishes that day", st == 200, j)
            cust.evaluate("""d => { openWizardAt({cat:"Business",items:[{paper:"Sandesh",city:"Ahmedabad"}],dates:[],text:"Shop for sale in Navrangpura Ahmedabad contact owner today",name:"T",phone:"9000000001",email:"a@example.com",terms:true}); step=3; render(); }""", day)
            cust.wait_for_timeout(500); dis = cust.evaluate("(d) => { const el = document.querySelector(`[data-date='${d}']`); return el ? el.disabled : null; }", day); check("the calendar greys the blocked date out", dis is True, dis)
            # ---- rates: history and undo
            st, s = adm("/api/admin/settings", None); rate = next(r for p in s["papers"] if p["name"] == "Sandesh" for r in p["rates"]); old = rate["value"]
            st, j = adm("/api/admin/rates", {"changes": {rate["key"]: old + 5}}); check("owner can change a rate", st == 200, j)
            st, s = adm("/api/admin/settings", None); h = next((x for x in s["history"] if x["kind"] == "rate"), None); check("the change is in the history with who made it", bool(h) and h["who"] == "Owner", s["history"][:2])
            st, j = adm("/api/admin/undo", {"id": h["id"]}); st2, s = adm("/api/admin/settings", None); now = next(r for p in s["papers"] if p["name"] == "Sandesh" for r in p["rates"] if r["key"] == rate["key"])
            check("undo puts the rate back", st == 200 and now["value"] == old and not now["changed"], (j, now))
            st, j = adm("/api/admin/undo", {"id": h["id"]}); check("undo can't be used twice", st == 400, j)
            # ---- paid bookings: report, customers, reminders, backup
            for _ in range(2): order(phone="9000000005", email="e@example.com", dates=[day2])
            st, r = adm("/api/admin/report", None); check("report has 30 days, 12 months and papers", st == 200 and len(r["days"]) == 30 and len(r["months"]) == 12, r.keys())
            st, s = adm("/api/admin/settings", None); c = next((x for x in s["customers"] if x["phone"] == "9000000005"), None); check("customer list groups by mobile and spots repeat buyers", bool(c) and c["bookings"] >= 2 and c["repeat"], c)
            st, j = adm("/api/admin/note", {"phone": "9000000005", "note": "Prefers Sandesh"}); st, s = adm("/api/admin/settings", None); check("a customer note is saved", next(x for x in s["customers"] if x["phone"] == "9000000005")["note"] == "Prefers Sandesh")
            st, j = adm("/api/admin/note", {"phone": "123", "note": "x"}); check("a note for a made-up number is refused", st == 400, j)
            st, j = adm("/api/admin/options", {"expire_hours": 999999}); check("expiry hours are range-checked", st == 400, j)
            bk = a.evaluate("async () => { const r = await fetch('/api/admin/backup'); return [r.status, r.headers.get('content-disposition'), await r.text()]; }"); data_ = json.loads(bk[2])
            check("backup downloads bookings, customers and settings", bk[0] == 200 and "attachment" in bk[1] and {"bookings", "customers", "settings"} <= set(data_), bk[:2])
            check("backup contains no password hashes", "hash" not in bk[2].lower() or '"hash"' not in bk[2], "hash found")
            # ---- screens render and the stats don't break
            for tab in ["offers", "blocked", "reports", "customers", "reminders", "history"]:
                a.click(f"[data-view={tab}]"); a.wait_for_timeout(700); txt = a.inner_text("#v-other"); check(f"admin {tab} screen shows", len(txt) > 40 and "Loading" not in txt[:20], txt[:60])
            a.click("[data-view=reports]"); a.wait_for_timeout(800); check("sales chart is drawn", a.locator("#repOut svg").count() == 2)
            a.click("[data-view=history]"); a.wait_for_timeout(600); check("history lists the changes", "Undid:" in a.inner_text("#v-other"))
            check("no page errors", not errs, errs)
            # staff can't reach owner tools
            st, j = adm("/api/admin/staff", {"action": "add", "name": "Desk", "username": "desk1", "password": PW2}); check("owner adds a staff login", st == 200, j)
            sp = b.new_page(); sp.goto(BASE + "/admin"); sp.fill("#user", "desk1"); sp.fill("#pass", PW2); sp.click("#go"); sp.wait_for_url("**/admin"); sp.wait_for_timeout(800)
            for url in ["/api/admin/coupon", "/api/admin/block", "/api/admin/note", "/api/admin/options", "/api/admin/undo", "/api/admin/rates", "/api/admin/campaign"]:
                r = sp.evaluate("async (u) => { const r = await fetch(u, {method:'POST', headers:{'content-type':'application/json'}, body:'{}'}); return r.status; }", url); check(f"staff blocked from {url}", r == 403, r)
            for url in ["/api/admin/report", "/api/admin/backup", "/api/admin/settings"]:
                r = sp.evaluate("async (u) => (await fetch(u)).status", url); check(f"staff blocked from {url}", r == 403, r)
    finally:
        srv.kill(); time.sleep(0.3); shutil.rmtree(data, ignore_errors=True)
        if had: shutil.copytree(os.path.join(keep, "data"), data)
    print(f"\n{'ALL OK' if not fails else str(len(fails)) + ' FAILED: ' + ', '.join(fails)}"); sys.exit(1 if fails else 0)
main()
