# ad2release: responsive QA report

**Date:** 29 November 2026. **Build:** local working copy (commit `ac66938` plus uncommitted keyboard changes).
**Do not commit this folder to the public repository until QA-02 is finished.**

## Summary

| | Count |
|---|---|
| Total defects | 11 |
| Critical | 1 |
| Major | 4 |
| Minor | 6 |

The defect entries below describe the site before the fixes.

## Status after fixes (29 November 2026)

| ID | Status |
|---|---|
| QA-01 | Fixed: code sign-in removed |
| QA-02 | **Partly fixed**: the local server now returns 404; the folders are still in git, on disk and on the old Vercel copy (see below) |
| QA-03 to QA-09 | Fixed and retested (QA-09 not verified on a real iPhone) |
| QA-10 | Fixed for header and footer links, chip button and keyboard keys on touch screens; the terms checkbox keeps its label as the tap area |
| QA-11 | Fixed: the button shrinks on phones and hides while a form control is on screen |

Retest: 117 targeted checks passed across 9 phone, tablet and landscape sizes; the full device scan was rerun. Remaining scan flags are expected: small controls on desktop (mouse) sizes, the visually hidden table heading, content scrolled under a footer, and the decorative divider.

**To finish QA-02** (run yourself in the project folder, then commit and push):

```
git rm -r -q --cached -- 'cdp-*' 'site/cdp-*'
rm -rf -- cdp-?????? site/cdp-??????
```

Old commits still contain the folders.

## How it was tested

- Chromium emulation (Playwright) on a test copy with its own file storage. **Not** real devices, Safari or Firefox.
- All 186 pages at 360 px wide. Eight representative pages at 320, 390, 768 and 1024 px and at every size below.
- Menu, booking steps 1-5, on-screen keyboard, tracking window, admin list and details, receipt.
- Not covered: Razorpay popup (tested in earlier sessions), screen reader, colour contrast, keyboard-only use.

| Class | Device | Portrait | Landscape |
|---|---|---|---|
| Desktop | 1920x1080, 1600x900, 1440x900, 1366x768, 1280x720 | - | tested |
| Tablet | iPad Pro 12.9 / iPad Air / Galaxy Tab S8 | 1024x1366 / 820x1180 / 800x1280 | yes |
| Phone | iPhone SE / 14-15 / Pro Max | 375x667 / 390x844 / 430x932 | yes |
| Phone | Galaxy S / Pixel | 360x800 / 412x915 | yes |

## Layout comparison

| Check | Desktop | Tablet | Phone portrait | Phone landscape |
|---|---|---|---|---|
| Sideways scroll on pages | none | none | sign-in, receipt | receipt not affected at 667 px and wider |
| Navigation | full from 1181 px | menu button (iPad Pro landscape: full) | menu button | menu can be cut off (QA-08) |
| Booking window content height | 435-626 px | 515-995 px | 439-704 px | **75-162 px** (QA-04) |
| Admin table columns off screen | 0 | 1-3 in portrait | 5 | 2-4 |
| Sticky header | 68 px | 68 px | 68 px | 68 px |

---

## Defects

### QA-01
- **Title:** "Email me a code" sign-in is not real
- **Severity:** Critical  **Priority:** P1
- **Device / Resolution:** all (functional defect found during layout review)
- **Steps:** 1. Open `/my/sign-in.html`. 2. Enter any email, press **Send me a code**. 3. Enter any six digits.
- **Expected:** A code is emailed and checked.
- **Actual:** The page says "We've emailed a 6-digit code" but nothing is sent. Any six digits are accepted, then bookings saved in this browser are listed.
- **Screenshot:** none (code review: `site/app.js` lines 674-687)
- **Root cause:** Placeholder logic with no server route.
- **Suggested fix:** Remove the form until real codes exist: delete the `codeForm` block in `build.js` (near line 169) and `site/my/sign-in.html` (line 105). "Find my booking" already works.
- **Developer notes:** On a shared computer this shows an earlier user's bookings without proof of identity.

### QA-02
- **Title:** Browser profile folders are publicly downloadable
- **Severity:** Major  **Priority:** P1
- **Device / Resolution:** all (found during performance review)
- **Steps:** Request `/<cdp-folder>/Default/History` on the running site.
- **Expected:** 404.
- **Actual:** 200; the file downloads.
- **Screenshot:** none
- **Root cause:** Temporary `cdp-*` folders in `site/` and the project root are committed to git; the server serves every file under `site/`.
- **Suggested fix:** `git rm -r --cached 'cdp-*' 'site/cdp-*' && rm -rf cdp-* site/cdp-*`, then add `cdp-*/` to `.gitignore`.
- **Developer notes:** An earlier scan found no saved cookies, passwords or autofill entries, only local test addresses. Git history still holds the files.

### QA-03
- **Title:** Sign-in forms overflow on phones
- **Severity:** Major  **Priority:** P1
- **Device / Resolution:** Galaxy S 360x800; also 320x640
- **Steps:** Open `/my/sign-in.html` in portrait.
- **Expected:** One form per row.
- **Actual:** Two columns of about 168 px; the right form and its button are cut off.
- **Screenshot:** `screenshots/signin-360.png`
- **Root cause:** Inline `style="grid-template-columns:1fr 1fr"` overrides the `@media (max-width:40rem)` rule for `.grid2`.
- **Suggested fix:** In `build.js:169` and `site/my/sign-in.html:100` change to `<div class="grid2" style="align-items:start">`.
- **Developer notes:** Verified at 320, 360 and 390: no overflow, one column.

### QA-04
- **Title:** Booking window barely usable in phone landscape
- **Severity:** Major  **Priority:** P1
- **Device / Resolution:** all phones, landscape (667x375 to 932x430)
- **Steps:** Rotate the phone, start a booking.
- **Expected:** Enough room to read and fill each step.
- **Actual:** Header, progress, price bar and footer stay fixed, leaving 75-162 px to scroll.
- **Screenshot:** `screenshots/se-land--step3.png`
- **Root cause:** `.wz` is a grid with fixed rows around the only scrolling row (`.wz-body`); no rule for short screens.
- **Suggested fix:** add to `site/styles.css`:
```css
@media (max-height:500px){
  .wz{display:block;overflow:auto}
  .wz-body{overflow:visible}
  .wz-foot{position:sticky;bottom:0;z-index:2;padding-block:var(--space-xs)}
  .wz-top{padding-block:var(--space-2xs)}
}
```
- **Developer notes:** Visible area becomes 271-301 px; **Continue** stays on screen. Check that "Back to top of step" scrolling (`.wz-body.scrollTop=0`) is switched to `.wz` for this layout.

### QA-05
- **Title:** Admin table hides status and amount on phones and tablets
- **Severity:** Major  **Priority:** P2
- **Device / Resolution:** phones; iPad Air 820x1180; Galaxy Tab 800x1280
- **Steps:** Open `/admin`.
- **Expected:** Booking, customer, amount and status visible.
- **Actual:** Up to five columns are off screen; only sideways scrolling reveals them.
- **Screenshot:** `screenshots/ipadair--admin.png`
- **Root cause:** `th,td{white-space:nowrap}` with no small-screen layout.
- **Suggested fix:** add inside `<style>` in `admin.html`:
```css
@media (max-width:900px){
  thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  table,tbody{display:block}
  tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:12px;border-bottom:1px solid var(--line)}
  td{padding:0;border:0;white-space:normal;overflow-wrap:anywhere}
  td:nth-child(1){grid-area:1/1} td:nth-child(7){grid-area:1/2;text-align:right;font-weight:600}
  td:nth-child(2){grid-area:2/1} td:nth-child(6){grid-area:2/2}
  td:nth-child(3){grid-area:3/1/4/3} td:nth-child(4){grid-area:4/1} td:nth-child(5){grid-area:4/2;text-align:right}
  td[colspan]{grid-area:1/1/2/3}
  .bar>*{flex:1 1 140px} .bar #q{flex-basis:100%}
}
```
- **Developer notes:** Result: `screenshots/fix-admin.png`.

### QA-06
- **Title:** Long email pushes the receipt off screen
- **Severity:** Minor  **Priority:** P2
- **Device / Resolution:** phones, portrait
- **Steps:** Book with a very long email; open the receipt.
- **Expected:** Text wraps.
- **Actual:** 79-189 px sideways scroll; email cut off.
- **Screenshot:** `screenshots/se--invoice.png`
- **Root cause:** No wrapping rule for unbroken strings.
- **Suggested fix:** in `notify.js` `invoiceHTML`, add `overflow-wrap:anywhere;` to the `<body style="...">`.
- **Developer notes:** Also affects the emailed copy.

### QA-07
- **Title:** Admin details window: Close is only at the very bottom
- **Severity:** Minor  **Priority:** P2
- **Device / Resolution:** phones, small laptops (1366x768, 1280x720)
- **Steps:** Open a booking in `/admin`.
- **Expected:** Close always reachable.
- **Actual:** Requires scrolling 870-1890 px; touch users have no Escape key.
- **Screenshot:** `screenshots/ip15--admin_detail.png`
- **Root cause:** `#close` is the last item of a scrolling `<dialog>`.
- **Suggested fix:** `#dlg>#close{position:sticky;bottom:-20px;width:100%;justify-content:center}`
- **Developer notes:** Verified visible on open.

### QA-08
- **Title:** Menu cut off in landscape
- **Severity:** Minor  **Priority:** P2
- **Device / Resolution:** 667x375, 844x390, 800x360
- **Steps:** Rotate, open the menu.
- **Expected:** Every link reachable.
- **Actual:** The last link runs past the screen and the menu does not scroll.
- **Screenshot:** `screenshots/se-land--menu.png`
- **Root cause:** Absolutely positioned `.nav ul.open` has no maximum height.
- **Suggested fix:**
```css
@media (max-width:1180px){ .nav ul.open{max-height:calc(100dvh - 148px);overflow-y:auto;overscroll-behavior:contain} }
```

### QA-09
- **Title:** Small form text is likely to zoom the page on iPhone
- **Severity:** Minor  **Priority:** P3
- **Device / Resolution:** iPhone (not verified on a real device)
- **Steps:** Tap the language list or category search.
- **Expected:** No zoom.
- **Actual:** Text is 14 px (`#langSel`) and 15 px (`#catQ`); iOS zooms below 16 px.
- **Screenshot:** none
- **Root cause:** `.csearch input{font-size:15px}` and the header select size.
- **Suggested fix:** `@media (pointer:coarse){input,select,textarea,.csearch input,.top select{font-size:16px}}`

### QA-10
- **Title:** Some touch targets are small
- **Severity:** Minor  **Priority:** P3
- **Device / Resolution:** phones and tablets
- **Steps:** Inspect header links, breadcrumbs, edition chips, keyboard.
- **Expected:** About 44x44 px.
- **Actual:** Header links 30-32 px high; breadcrumbs 28 px; chip remove button 26x26; keyboard keys about 23 px wide at 320 px. Most pass the WCAG 2.2 AA minimum of 24 px; the 23 px keys do not.
- **Screenshot:** none
- **Root cause:** `.top a{min-height:32px}`, `.crumbs a{min-height:28px}`, `.selchip button{width:26px;height:26px}`.
- **Suggested fix:** raise the three to 44 px on `(pointer:coarse)`; below 360 px split keyboard rows into five keys each.

### QA-11
- **Title:** WhatsApp button covers form controls
- **Severity:** Minor  **Priority:** P3
- **Device / Resolution:** phones, portrait
- **Steps:** Open the home or sign-in page on a small phone.
- **Expected:** Floating button does not cover controls.
- **Actual:** It sits over the city list and the "Send me a code" button until scrolled.
- **Screenshot:** `screenshots/se--index_html.png`, `screenshots/signin-360.png`
- **Root cause:** `.wa` is fixed at bottom right with no reserved space.
- **Suggested fix:** shrink to 48 px on phones, or hide it while a form field is on screen or focused.

---

## Checked and not defects

- Inputs reported "covered" by the booking footer were scrolled beneath it, which is normal.
- Zero-size step labels in the booking progress bar are intentionally hidden on phones.
- The torn-paper divider image stretches by design (decorative, empty alt text).
- No page script errors or broken images were found.

## UI improvement suggestions

- On 375x667 and in landscape, the "See rates" button is below the first screen; shorten the hero text on small screens.
- Replace the placeholder phone number shown in the header and footer.
- Admin: the search box is narrow at tablet width; give it a full row.

## Accessibility recommendations

- Passed: no images without `alt`, no unlabelled home-page fields, one `h1`, page language set, zoom allowed.
- Still to test: screen reader (VoiceOver, TalkBack), contrast in light and dark themes, keyboard-only booking, focus return when windows close.

## Performance recommendations

Home page, phone size, local server: 12 requests, about 430 KB uncompressed, load event 319 ms. This says nothing about mobile network speed.

- The Node server sends no compression or `cache-control`. Caddy's `encode gzip` covers compression in the server setup; add caching headers for images, CSS and scripts.
- `i18n-text.js` (144 KB) loads for every visitor; load it only when Hindi or Gujarati is chosen.
- Remove the `cdp-*` folders (QA-02).
- Run Lighthouse and test on a real mid-range Android phone after hosting.
