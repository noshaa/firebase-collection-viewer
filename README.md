# Firebase Collection Viewer

Simple website that reads documents from a Firestore collection and displays them.

## 1) Configure Firebase

Open this file and paste your Firebase web app config values:

- `firebase-config.js`

You can get these values in Firebase Console:
`Project Settings -> Your apps -> Web app -> SDK setup and configuration`.

## 2) Firestore rules

Make sure your Firestore rules allow reads for the data you want to show.

## 3) Run locally

From this folder:

```bash
cd /Users/nashaat/Desktop/firebase-collection-viewer
npm install
npm start
```

Then open:

- http://localhost:5500

Do not open `index.html` directly (for example `file:///.../index.html`), because browsers block module/Firebase requests from `Origin: null`.

## 4) Apple Pay backend setup

Apple Pay merchant validation requires server-side certificate auth.

1. Copy `.env.example` to `.env`.
2. Fill these values in `.env`:
   - `APPLE_PAY_MERCHANT_ID`
   - `APPLE_PAY_DISPLAY_NAME`
   - `APPLE_PAY_INITIATIVE_CONTEXT` (your exact domain)
   - `APPLE_PAY_MERCHANT_CERT_PATH` (merchant identity cert PEM path)
   - `APPLE_PAY_MERCHANT_KEY_PATH` (merchant identity key PEM path)
   - `APPLE_PAY_MERCHANT_CERT_PASSPHRASE` (if needed)
3. Keep your Apple domain association file hosted at:
   - `https://<your-domain>/.well-known/apple-developer-merchantid-domain-association`
4. Use HTTPS in browser for Apple Pay testing.

## 5) Stripe setup

Stripe Checkout is used when clicking **CLICK TO CONFIRM PAYMENT**.

1. Add to `.env`:
   - `STRIPE_SECRET_KEY=sk_test_...`
   - `STRIPE_WEBHOOK_SECRET=whsec_...`
   - `APP_BASE_URL=http://localhost:5500`
   - `FIREBASE_SERVICE_ACCOUNT_PATH=./service-account.json`
2. Restart server after changing `.env`.
3. Confirm payment from `pay.html` to redirect to Stripe Checkout.
4. To delete paid documents automatically, run Stripe webhook forwarding in another terminal:
   - `stripe listen --forward-to localhost:5500/api/stripe/webhook`
   - Copy the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`.
5. Place Firebase service account JSON at `service-account.json` (or set absolute path in `FIREBASE_SERVICE_ACCOUNT_PATH`).
6. After successful Stripe webhook, backend soft-deletes the paid document by setting:
   - `paid=true`
   - `paidAt`
   - `paymentProvider`
   - `paymentSessionId`
   - `isArchived=true`

## 6) Use

1. Type your Firestore collection name (example: `items`, `products`, `orders`).
2. Click **Load Data**.
3. Documents are displayed as JSON cards.

## Notes

- The page loads up to 50 documents.
- If you see permission errors, update Firestore Security Rules.
