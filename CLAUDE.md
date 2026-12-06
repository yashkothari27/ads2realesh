# Ads2AM: rules for every change

Before saying a change is done or pushing, run `sh qa/check.sh` from the repo root. It must end with "all checks passed".

- It rebuilds the pages, runs the server self-check, the feature and payment checks (`qa/features.py`) and the responsive check (`qa/responsive.py --quick`).
- Layout, CSS, form or admin-screen changes: run `sh qa/check.sh --full` once (21 screen sizes, portrait and landscape).
- A failure means sideways scrolling, content past the screen edge, a button covered or under 24px, a broken image or text under 12px. Fix the cause. Never loosen `qa/responsive.py` to make it pass; only exempt something people can't see or tap, and say why in a comment.
- New admin screen: add its tab name to `ADMIN_TABS` in `qa/responsive.py`. New public page: add its path to `PAGES`. New money, coupon or booking rule: add a check to `qa/features.py` and to the self-check in `server.js`.
- Prices are always worked out on the server (`checkBooking` in `server.js`). Never trust an amount, coupon or discount sent by the browser.
- Never commit secrets (`env.vercel`, Razorpay keys, Resend keys). Push only when the user asks.
