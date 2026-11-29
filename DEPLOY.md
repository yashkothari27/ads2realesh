# Run everything on one server

You need: an Ubuntu server with 4 GB memory or more (estimate) and 20 GB disk, a domain you own, and Docker.

## 1. Server and domain
1. Rent the server. Open only ports 22, 80 and 443.
2. At your domain's DNS, add an `A` record pointing to the server's IP address.
3. Install Docker: https://docs.docker.com/engine/install/ubuntu/

## 2. Code and secrets
```
git clone https://github.com/yashkothari27/ads2realesh.git && cd ads2realesh
nano .env && chmod 600 .env
```
`.env` (never commit it):
```
DOMAIN=www.your-domain.com
ADMIN_PASSWORD=a-long-new-password
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=the project's secret key (server only)
INVOICE_SECRET=a long random string; keep it, or old invoice links stop working
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=another-long-random-string
HF_TOKEN=a new Hugging Face read token (needed only for the first model download)
# optional: SELLER_NAME, SELLER_ADDRESS, SELLER_PHONE, SELLER_EMAIL, SELLER_GSTIN, RESEND_API_KEY, MAIL_FROM,
# WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE, WHATSAPP_CLIPPING_TEMPLATE
```

Run `supabase.sql` once in the Supabase SQL editor before starting (already done for the current project).

## 3. Start
```
docker compose up -d --build
docker compose logs -f translator     # wait for "IndicTrans2 on http://..."
```
The first start downloads the model (about 1.1 GB). Afterwards remove `HF_TOKEN` from `.env`, run
`docker compose up -d`, and delete the token on huggingface.co.

## 4. Check
- `https://DOMAIN` loads, translate buttons appear on the writing step, `/admin` shows the sign-in page.
- Razorpay dashboard: add webhook `https://DOMAIN/api/razorpay/webhook` with the webhook secret and the events
  `payment.captured` and `order.paid`. Make one test payment before switching to live keys.

## Update
```
git pull && docker compose up -d --build
```

## Back up
Bookings and uploaded files are in Supabase. Turn on backups there (or export the `bookings` table daily) and keep
a private copy of `.env`. Backups hold customer data.

## Before real customers
Set the real domain in `build.js` (canonical links), run `node build.js`, and replace placeholder phone numbers.
In Vercel, disconnect or delete the old project, so customers don't reach the copy that cannot take payments.
