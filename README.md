# Ads2AM

Newspaper ad booking site: classified, display and legal notices.

- `site/` static site (home page, 1,400+ city and category pages, booking pop-up)
- `build.js` regenerates the inner pages from `site/index.html`: `node build.js`
- `server.js` local server with Razorpay payments: `node server.js` (demo mode without keys)
- `docs/` architecture decision, SRS, project guide

## Deploy
Everything runs on one server; see [DEPLOY.md](DEPLOY.md).

## Uploads (documents and artwork) on Google Cloud Storage
Customers' files go straight from the browser to your bucket through a 15-minute signed upload link.
The server only signs the link (PDF, JPG or PNG, up to 10 MB) and stores the file's location with the booking.

1. Create a bucket, e.g. `ad2release-uploads` (region asia-south1, **not public**, uniform access).
2. Create a service account with the role **Storage Object Creator** on that bucket, and download its JSON key.
   Never commit the key; keep it outside this folder.
3. Allow the browser to upload (CORS), with your real domain:
   ```
   echo '[{"origin":["https://ads2am.com"],"method":["PUT"],"responseHeader":["Content-Type"],"maxAgeSeconds":3600}]' > cors.json
   gcloud storage buckets update gs://ad2release-uploads --cors-file=cors.json
   ```
4. Start the server with:
   ```
   GCS_BUCKET=ad2release-uploads GOOGLE_APPLICATION_CREDENTIALS=/secure/path/key.json node server.js
   ```
   (or set `GCS_CLIENT_EMAIL` and `GCS_PRIVATE_KEY` instead of the JSON file, e.g. on Vercel.)

Without these settings, uploads are saved to `data/uploads/` (fine for testing on your own computer).
Booking desk: each booking in `data/bookings.json` has `docKey` / `fileKey` = the object path in the bucket.

## Gujarati typing and translation
- **Typing (ગુજરાતી mode):** each word typed in English letters is replaced with Google's Gujarati spelling
  (Google Input Tools, no key needed), with up to 5 alternative spellings to tap. Falls back to the built-in
  converter if Google can't be reached.
- **Translating a whole ad:** done by our own AI4Bharat IndicTrans2 server (`indictrans_server.py`); set
  `INDICTRANS_URL=http://127.0.0.1:5005`.

## Admin dashboard
Open `/admin` and sign in as `admin` with the password set in `ADMIN_PASSWORD` (10+ characters). A session lasts
8 hours; "Sign out" ends it on that device, and changing the password ends all sessions. It lists every booking with customer
details, files and GST split; changes status (to review → ready to publish → published), records cash or bank payments
and downloads CSV. Serve it over HTTPS only.

### Desk tools (`ops.js`)
- **Due today:** release orders not yet sent (per newspaper cutoff, set under Publishers) and published dates without a clipping.
- **Release orders:** email one edition to its publisher with the artwork (needs email), or copy it and mark it as sent.
- **Rates:** the owner changes numbers on the rate card; the server and the website use them at once.
- **Staff:** the owner (`admin`) adds accounts. Staff can't see charges or margins, change settings or download the GST report.
- **Agencies (beta):** agreed discount, credit limit, payments and a monthly statement.

Settings live in the `settings` table (run `supabase.sql` again on an existing project) or `data/settings.json`.
Gujarati search pages (`site/gu/`) are written in `build.js`.

## Checks before every push

`sh qa/check.sh` rebuilds the pages and runs the server self-check, the admin, coupon and payment checks (`qa/features.py`) and the responsive check (`qa/responsive.py`: desktop, tablet and phone sizes, portrait and landscape). Add `--full` for all 21 sizes. It needs `uv` (it fetches Playwright itself) and leaves your local `data/` folder as it was. Rules for changing the checks are in `CLAUDE.md`.

## Invoices by email and WhatsApp
Each paid booking gets a numbered invoice at a private link. Set these to send it automatically:
- `PUBLIC_URL`, `SELLER_NAME`, `SELLER_ADDRESS`, `SELLER_PHONE`, `SELLER_EMAIL`, `SELLER_GSTIN` (without a GSTIN it is a payment receipt)
- Email: `RESEND_API_KEY`, `MAIL_FROM` (a sender on a domain verified in Resend)
- WhatsApp: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE` (Meta-approved template with four body
  values: name, booking ID, amount, invoice link)
Without WhatsApp settings the dashboard has a "Send on WhatsApp" button that opens the message ready to send.

## Published clippings
In the dashboard, approve a booking, then choose the publish date and upload the clipping (PDF, JPG or PNG). The
booking is marked published, the customer sees the clipping in booking tracking, and it is sent by email and WhatsApp
when set up (WhatsApp needs `WHATSAPP_CLIPPING_TEMPLATE`: name, booking ID, publish date, link).
