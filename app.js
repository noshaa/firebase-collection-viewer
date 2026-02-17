import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  query,
  limit,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const loadButton = document.getElementById("loadButton");
const clearButton = document.getElementById("clearButton");
const fieldInput = document.getElementById("fieldInput");
const searchInput = document.getElementById("searchInput");
const payNowButton = document.getElementById("payNowButton");

let db;
let lastLoadedDocs = [];
let lastLinkedDocs = [];

function persistPayData(payload) {
  try {
    sessionStorage.setItem("smpPayData", JSON.stringify(payload));
  } catch (error) {
    console.error("Failed to store pay data:", error);
  }
}

function setPayNowVisible(isVisible) {
  if (!payNowButton) {
    return;
  }

  payNowButton.hidden = !isVisible;
}

function runningFromFileProtocol() {
  return window.location.protocol === "file:";
}

function configLooksValid(config) {
  const required = ["apiKey", "authDomain", "projectId", "appId"];
  return required.every((key) => {
    const value = String(config[key] || "");
    return value.length > 0 && !value.includes("YOUR_");
  });
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? "#b42318" : "#475467";
}

function getPaymentSuccessFlagFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("payment") === "success";
}

function getStripeSessionIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return String(params.get("session_id") || "").trim();
}

function clearPaymentFlagFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("payment");
  url.searchParams.delete("session_id");
  window.history.replaceState({}, "", url.toString());
}

async function finalizeStripeSessionIfPresent() {
  const sessionId = getStripeSessionIdFromUrl();
  if (!sessionId) {
    return;
  }

  try {
    const response = await fetch("/api/stripe/finalize-session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ sessionId })
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const details = payload.details ? ` ${payload.details}` : "";
      throw new Error(`${payload.error || "Unable to finalize payment."}${details}`);
    }

    setStatus("Payment successful. Your ticket is now marked as paid.");
  } catch (error) {
    console.error(error);
    setStatus(`Payment succeeded, but update failed: ${error.message}`, true);
  } finally {
    clearPaymentFlagFromUrl();
  }
}

function normalizeCompareValue(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function clearAllElements() {
  if (fieldInput) {
    fieldInput.value = "";
  }

  if (searchInput) {
    searchInput.value = "";
  }

  resultsEl.innerHTML = "";
  lastLoadedDocs = [];
  lastLinkedDocs = [];
  persistPayData({
    collectionName: "customers",
    referenceSearch: "",
    lpNumberSearch: "",
    docs: [],
    linkedDocs: [],
    loadedAt: new Date().toISOString()
  });
  setPayNowVisible(false);
  setStatus("Cleared");
}

function renderCustomers(documents) {
  resultsEl.innerHTML = "";

  if (documents.length === 0) {
    resultsEl.innerHTML = "<div class=\"card\">No Ticket Found.</div>";
    return;
  }

  const imageFields = ["image1URL", "image2URL", "image3URL", "image4URL"];

  documents.forEach((docItem) => {
    const card = document.createElement("article");
    card.className = "card";

    const id = document.createElement("div");
    id.className = "doc-id";
    id.textContent = "315 Broadway, Nashville TN 37201";

    const grid = document.createElement("div");
    grid.className = "image-grid";

    imageFields.forEach((fieldName) => {
      const slot = document.createElement("div");
      slot.className = "image-slot";

      const rawValue = docItem.data[fieldName];
      const url = typeof rawValue === "string" ? rawValue.trim() : "";

      if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = `${fieldName} for LP ${docItem.id}`;
        img.loading = "lazy";
        slot.appendChild(img);
      } else {
        const missing = document.createElement("div");
        missing.className = "image-missing";
        missing.textContent = `${fieldName} not found`;
        slot.appendChild(missing);
      }

      grid.appendChild(slot);
    });

    card.appendChild(id);
    card.appendChild(grid);
    resultsEl.appendChild(card);
  });
}

async function loadCollection() {
  const collectionName = "customers";
  const referenceSearch = String(fieldInput?.value || "").trim();
  const lpNumberSearch = String(searchInput?.value || "").trim();

  if (!referenceSearch || !lpNumberSearch) {
    setStatus("Please fill both Ticket Number and LP Number before loading data.", true);
    resultsEl.innerHTML = "";
    setPayNowVisible(false);
    return;
  }

  if (!db) {
    setStatus("Firebase is not connected. Update firebase-config.js first.", true);
    setPayNowVisible(false);
    return;
  }

  try {
    setStatus(`Loading \"${collectionName}\"...`);
    resultsEl.innerHTML = "";
    setPayNowVisible(false);

    const q = query(collection(db, collectionName), limit(50));
    const snapshot = await getDocs(q);

    const allDocs = snapshot.docs.map((d) => ({
      id: d.id,
      data: d.data()
    }));

    const referenceNeedle = normalizeCompareValue(referenceSearch);
    const lpNumberNeedle = normalizeCompareValue(lpNumberSearch);

    const docs = allDocs.filter((docItem) => {
      if (docItem.data.paid === true) {
        return false;
      }

      if (!referenceNeedle && !lpNumberNeedle) {
        return true;
      }

      const referenceValue = normalizeCompareValue(docItem.data.reference);
      const lpNumberValue = normalizeCompareValue(docItem.data.lpNumber);

      if (referenceNeedle) {
        if (!referenceValue || !referenceValue.includes(referenceNeedle)) {
          return false;
        }
      }

      if (lpNumberNeedle) {
        if (!lpNumberValue || !lpNumberValue.includes(lpNumberNeedle)) {
          return false;
        }
      }

      return true;
    });

    let linkedDocs = [];
    if (lpNumberSearch) {
      const linkedQuery = query(
        collection(db, collectionName),
        where("lpNumber", "==", lpNumberSearch),
        limit(200)
      );
      const linkedSnapshot = await getDocs(linkedQuery);
      linkedDocs = linkedSnapshot.docs.map((d) => ({
        id: d.id,
        data: d.data()
      }));
    }

    if (linkedDocs.length === 0) {
      linkedDocs = allDocs.filter((docItem) => {
        if (docItem.data.paid === true) {
          return false;
        }

        const lpNumberValue = normalizeCompareValue(docItem.data.lpNumber);
        if (!lpNumberNeedle) {
          return false;
        }
        return Boolean(lpNumberValue && lpNumberValue.includes(lpNumberNeedle));
      });
    }

    renderCustomers(docs);
    lastLoadedDocs = docs;
    lastLinkedDocs = linkedDocs;
    persistPayData({
      collectionName,
      referenceSearch,
      lpNumberSearch,
      docs,
      linkedDocs,
      loadedAt: new Date().toISOString()
    });
    setPayNowVisible(docs.length > 0);
    setStatus(
      `We found ${docs.length} tickets for the LP ${lpNumberSearch}.`
    );
  } catch (error) {
    console.error(error);
    setPayNowVisible(false);
    setStatus(`Failed to load collection: ${error.message}`, true);
  }
}

function init() {
  loadButton.addEventListener("click", loadCollection);
  clearButton?.addEventListener("click", clearAllElements);
  payNowButton?.addEventListener("click", () => {
    persistPayData({
      collectionName: "customers",
      referenceSearch: String(fieldInput?.value || "").trim(),
      lpNumberSearch: String(searchInput?.value || "").trim(),
      docs: lastLoadedDocs,
      linkedDocs: lastLinkedDocs,
      loadedAt: new Date().toISOString()
    });
    window.location.href = "./pay.html";
  });

  if (runningFromFileProtocol()) {
    setStatus(
      "This page must run from http://localhost (not file://). Start a local server, e.g. python3 -m http.server 5500.",
      true
    );
    loadButton.disabled = true;
    setPayNowVisible(false);
    return;
  }

  try {
    if (!configLooksValid(firebaseConfig)) {
      setStatus(
        "Update firebase-config.js with your real Firebase project values first.",
        true
      );
      setPayNowVisible(false);
      return;
    }

    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    setPayNowVisible(false);
    if (getPaymentSuccessFlagFromUrl()) {
      setStatus("Payment received. Finalizing...");
      finalizeStripeSessionIfPresent();
    } else {
      setStatus("Connected. Click Load Data.");
    }
  } catch (error) {
    console.error(error);
    setPayNowVisible(false);
    setStatus("Failed to initialize Firebase. Check firebase-config.js values.", true);
  }
}

init();
