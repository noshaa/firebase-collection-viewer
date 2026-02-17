import express from "express";
import fs from "fs";
import https from "https";
import path from "path";
import { fileURLToPath } from "url";
import Stripe from "stripe";
import { cert, getApps, initializeApp as initializeFirebaseAdminApp } from "firebase-admin/app";
import { FieldValue, getFirestore as getAdminFirestore } from "firebase-admin/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(__dirname, ".env"));

const app = express();
const port = Number(process.env.PORT || 5500);
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;
const stripeWebhookSecret = String(process.env.STRIPE_WEBHOOK_SECRET || "").trim();
let firebaseDb;

app.use(express.json({
  limit: "256kb",
  verify: (req, _res, buf) => {
    if (req.originalUrl === "/api/stripe/webhook") {
      req.rawBody = Buffer.from(buf);
    }
  }
}));
app.use(express.static(__dirname));

app.get("/api/health", (_, res) => {
  res.json({ ok: true });
});

function resolveBaseUrl(req) {
  const configured = String(process.env.APP_BASE_URL || "").trim();
  const fallbackOrigin = req.get("origin") || `http://localhost:${port}`;

  const candidates = [configured, fallbackOrigin].filter(Boolean);

  for (const candidate of candidates) {
    try {
      return new URL(candidate).origin;
    } catch {
      try {
        return new URL(`http://${candidate}`).origin;
      } catch {
        // Try next candidate
      }
    }
  }

  return `http://localhost:${port}`;
}

function getFirebaseDb() {
  if (firebaseDb) {
    return firebaseDb;
  }

  const serviceAccountPathRaw = String(process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "").trim();
  if (!serviceAccountPathRaw) {
    throw new Error("Missing FIREBASE_SERVICE_ACCOUNT_PATH");
  }

  const serviceAccountPath = path.isAbsolute(serviceAccountPathRaw)
    ? serviceAccountPathRaw
    : path.join(__dirname, serviceAccountPathRaw);

  const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
  const configuredBucket = String(process.env.FIREBASE_STORAGE_BUCKET || "").trim();
  const storageBucket = configuredBucket || (serviceAccount.project_id
    ? `${serviceAccount.project_id}.appspot.com`
    : undefined);

  if (getApps().length === 0) {
    initializeFirebaseAdminApp({
      credential: cert(serviceAccount),
      storageBucket
    });
  }

  firebaseDb = getAdminFirestore();
  return firebaseDb;
}
async function softDeletePaidCustomerDocument(session) {
  const customerDocId = String(session?.metadata?.customerDocId || "").trim();
  if (!customerDocId) {
    return;
  }

  const collectionName = String(session?.metadata?.collectionName || "customers").trim() || "customers";
  const db = getFirebaseDb();
  const docRef = db.collection(collectionName).doc(customerDocId);
  await docRef.set(
    {
      paid: true,
      paidAt: FieldValue.serverTimestamp(),
      paymentProvider: "stripe",
      paymentSessionId: String(session?.id || ""),
      paymentStatus: String(session?.payment_status || ""),
      isArchived: true,
      archivedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
}

app.post("/api/stripe/webhook", async (req, res) => {
  try {
    if (!stripe) {
      res.status(500).send("Stripe is not configured");
      return;
    }
    if (!stripeWebhookSecret) {
      res.status(500).send("Missing STRIPE_WEBHOOK_SECRET");
      return;
    }

    const signature = req.headers["stripe-signature"];
    if (!signature || typeof signature !== "string") {
      res.status(400).send("Missing stripe-signature header");
      return;
    }
    if (!req.rawBody) {
      res.status(400).send("Missing raw webhook body");
      return;
    }

    const event = stripe.webhooks.constructEvent(req.rawBody, signature, stripeWebhookSecret);
    const session = event.data?.object;

    const isCompletedAndPaid =
      event.type === "checkout.session.completed" && session?.payment_status === "paid";
    const isAsyncPaid = event.type === "checkout.session.async_payment_succeeded";

    if (isCompletedAndPaid || isAsyncPaid) {
      await softDeletePaidCustomerDocument(session);
    }

    res.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook error:", error);
    res.status(400).send(`Webhook Error: ${error.message}`);
  }
});

app.post("/api/stripe/create-checkout-session", async (req, res) => {
  try {
    if (!stripe) {
      res.status(500).json({ error: "Stripe is not configured. Missing STRIPE_SECRET_KEY." });
      return;
    }

    const baseUrl = resolveBaseUrl(req);
    const amountCents = Number(req.body?.amountCents || 0);
    const plateNumber = String(req.body?.plateNumber || "");
    const ticketReference = String(req.body?.ticketReference || "");
    const customerDocId = String(req.body?.customerDocId || "");
    const collectionName = String(req.body?.collectionName || "customers");

    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      res.status(400).json({ error: "amountCents must be a positive integer." });
      return;
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: new URL(
        "/index.html?payment=success&session_id={CHECKOUT_SESSION_ID}",
        baseUrl
      ).toString(),
      cancel_url: new URL("/pay.html?status=cancel", baseUrl).toString(),
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "SMP Parking Violation Payment",
              description: ticketReference
                ? `Reference: ${ticketReference}`
                : "Violation payment"
            },
            unit_amount: amountCents
          },
          quantity: 1
        }
      ],
      metadata: {
        plateNumber,
        ticketReference,
        customerDocId,
        collectionName
      }
    });

    res.json({ url: session.url, id: session.id });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    res.status(500).json({
      error: "Failed to create Stripe Checkout session.",
      details: error?.message || "Unknown Stripe error"
    });
  }
});

app.post("/api/stripe/finalize-session", async (req, res) => {
  try {
    if (!stripe) {
      res.status(500).json({ error: "Stripe is not configured. Missing STRIPE_SECRET_KEY." });
      return;
    }

    const sessionId = String(req.body?.sessionId || "").trim();
    if (!sessionId) {
      res.status(400).json({ error: "sessionId is required." });
      return;
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (!session || session.mode !== "payment") {
      res.status(400).json({ error: "Invalid checkout session." });
      return;
    }

    const isPaid =
      session.payment_status === "paid" ||
      session.status === "complete";

    if (!isPaid) {
      res.status(400).json({ error: "Session is not paid yet." });
      return;
    }

    await softDeletePaidCustomerDocument(session);
    res.json({ ok: true, paymentStatus: session.payment_status });
  } catch (error) {
    console.error("Stripe finalize-session error:", error);
    res.status(500).json({
      error: "Failed to finalize Stripe session.",
      details: error?.message || "Unknown Stripe error"
    });
  }
});

function assertAppleConfig() {
  const required = [
    "APPLE_PAY_MERCHANT_ID",
    "APPLE_PAY_INITIATIVE_CONTEXT",
    "APPLE_PAY_MERCHANT_CERT_PATH",
    "APPLE_PAY_MERCHANT_KEY_PATH"
  ];

  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing Apple Pay config: ${missing.join(", ")}`);
  }
}

function isAllowedAppleValidationUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") {
      return false;
    }

    const host = parsed.hostname;
    return (
      host === "apple-pay-gateway.apple.com" ||
      host === "apple-pay-gateway-cert.apple.com" ||
      host.endsWith(".apple.com")
    );
  } catch {
    return false;
  }
}

function postJsonWithMutualTls(urlString, body, tlsOptions) {
  return new Promise((resolve, reject) => {
    const target = new URL(urlString);

    const payload = JSON.stringify(body);
    const req = https.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || 443,
        path: `${target.pathname}${target.search}`,
        method: "POST",
        cert: tlsOptions.cert,
        key: tlsOptions.key,
        passphrase: tlsOptions.passphrase,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload)
        },
        timeout: 15000
      },
      (response) => {
        let chunks = "";
        response.on("data", (chunk) => {
          chunks += chunk;
        });
        response.on("end", () => {
          const statusCode = response.statusCode || 500;

          if (statusCode < 200 || statusCode >= 300) {
            reject(new Error(`Apple validation failed with status ${statusCode}: ${chunks}`));
            return;
          }

          try {
            resolve(JSON.parse(chunks));
          } catch (error) {
            reject(new Error(`Invalid JSON from Apple: ${error.message}`));
          }
        });
      }
    );

    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy(new Error("Apple validation request timed out"));
    });
    req.write(payload);
    req.end();
  });
}

app.post("/api/apple-pay/validate-merchant", async (req, res) => {
  try {
    assertAppleConfig();

    const { validationURL } = req.body || {};
    if (!validationURL || typeof validationURL !== "string") {
      res.status(400).json({ error: "validationURL is required" });
      return;
    }

    if (!isAllowedAppleValidationUrl(validationURL)) {
      res.status(400).json({ error: "Invalid Apple validation URL" });
      return;
    }

    const certPath = process.env.APPLE_PAY_MERCHANT_CERT_PATH;
    const keyPath = process.env.APPLE_PAY_MERCHANT_KEY_PATH;

    const cert = fs.readFileSync(certPath);
    const key = fs.readFileSync(keyPath);

    const merchantSession = await postJsonWithMutualTls(
      validationURL,
      {
        merchantIdentifier: process.env.APPLE_PAY_MERCHANT_ID,
        displayName: process.env.APPLE_PAY_DISPLAY_NAME || "SMP Parking",
        initiative: "web",
        initiativeContext: process.env.APPLE_PAY_INITIATIVE_CONTEXT
      },
      {
        cert,
        key,
        passphrase: process.env.APPLE_PAY_MERCHANT_CERT_PASSPHRASE || undefined
      }
    );

    res.json(merchantSession);
  } catch (error) {
    console.error("Apple merchant validation error:", error);
    res.status(500).json({ error: "Merchant validation failed", details: error.message });
  }
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
