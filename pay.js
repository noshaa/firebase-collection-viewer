const cardMethodButton = document.getElementById("cardMethodButton");
const googleMethodButton = document.getElementById("googleMethodButton");
const appleMethodButton = document.getElementById("appleMethodButton");
const paypalMethodButton = document.getElementById("paypalMethodButton");
const cardDetails = document.getElementById("cardDetails");
const switchPaymentButton = document.querySelector(".switch-payment");
const googlePayDetails = document.getElementById("googlePayDetails");
const googleSwitchPaymentButton = document.getElementById("googleSwitchPayment");
const applePayDetails = document.getElementById("applePayDetails");
const appleSwitchPaymentButton = document.getElementById("appleSwitchPayment");
const paypalDetails = document.getElementById("paypalDetails");
const paypalSwitchPaymentButton = document.getElementById("paypalSwitchPayment");
const summaryViolationNumber = document.getElementById("summaryViolationNumber");
const summaryDetails = document.getElementById("summaryDetails");
const summaryImage = document.getElementById("summaryImage");
const violationsTableBody = document.getElementById("violationsTableBody");
const cardNumberInput = document.getElementById("cardNumber");
const expiryDateInput = document.getElementById("expiryDate");
const cvvInput = document.getElementById("cvv");
const cardFieldBrandIcon = document.getElementById("cardFieldBrandIcon");
const cardNumberValidationMessage = document.getElementById("cardNumberValidationMessage");
const googlePayActionButton = document.getElementById("googlePayActionButton");
const applePayActionButton = document.getElementById("applePayActionButton");
const walletActionMessage = document.getElementById("walletActionMessage");
const confirmPaymentButton = document.getElementById("confirmPaymentButton");
let currentTotalUsdAmount = "1.00";

const methodButtons = [
  cardMethodButton,
  googleMethodButton,
  appleMethodButton,
  paypalMethodButton
].filter(Boolean);

function setActiveMethod(activeButton) {
  methodButtons.forEach((button) => {
    button.classList.toggle("active", button === activeButton);
  });
}

function showCardDetails() {
  if (googlePayDetails) {
    googlePayDetails.hidden = true;
  }
  if (applePayDetails) {
    applePayDetails.hidden = true;
  }
  if (paypalDetails) {
    paypalDetails.hidden = true;
  }
  if (cardDetails) {
    cardDetails.hidden = false;
  }
  if (cardMethodButton) {
    setActiveMethod(cardMethodButton);
  }
}

function showGooglePayDetails() {
  if (cardDetails) {
    cardDetails.hidden = true;
  }
  if (applePayDetails) {
    applePayDetails.hidden = true;
  }
  if (paypalDetails) {
    paypalDetails.hidden = true;
  }
  if (googlePayDetails) {
    googlePayDetails.hidden = false;
  }
  if (googleMethodButton) {
    setActiveMethod(googleMethodButton);
  }
}

function showApplePayDetails() {
  if (cardDetails) {
    cardDetails.hidden = true;
  }
  if (googlePayDetails) {
    googlePayDetails.hidden = true;
  }
  if (applePayDetails) {
    applePayDetails.hidden = false;
  }
  if (appleMethodButton) {
    setActiveMethod(appleMethodButton);
  }
}

function showPaypalDetails() {
  if (cardDetails) {
    cardDetails.hidden = true;
  }
  if (googlePayDetails) {
    googlePayDetails.hidden = true;
  }
  if (applePayDetails) {
    applePayDetails.hidden = true;
  }
  if (paypalDetails) {
    paypalDetails.hidden = false;
  }
  if (paypalMethodButton) {
    setActiveMethod(paypalMethodButton);
  }
}

function hideCardDetails(activeButton) {
  if (cardDetails) {
    cardDetails.hidden = true;
  }
  if (googlePayDetails) {
    googlePayDetails.hidden = true;
  }
  if (applePayDetails) {
    applePayDetails.hidden = true;
  }
  if (paypalDetails) {
    paypalDetails.hidden = true;
  }
  setActiveMethod(activeButton || null);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}

function getFieldValue(data, keys, fallback = "-") {
  for (const key of keys) {
    const value = data?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value);
    }
  }
  return fallback;
}

function formatDateValue(value) {
  if (value === undefined || value === null || value === "") {
    return "-";
  }

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (typeof value === "object") {
    if (typeof value.toDate === "function") {
      return value.toDate().toLocaleString();
    }

    const seconds = value.seconds ?? value._seconds;
    if (typeof seconds === "number") {
      return new Date(seconds * 1000).toLocaleString();
    }
  }

  return String(value);
}

function parseMoneyValue(value) {
  if (value === undefined || value === null) {
    return 0;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  const cleaned = String(value).replace(/[^0-9.-]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getAmountValue(data) {
  const raw = getFieldValue(
    data,
    ["amountDue", "amount", "fee", "violationFee", "total"],
    ""
  );
  if (!raw) {
    return "-";
  }
  const parsed = Number(raw);
  if (!Number.isNaN(parsed)) {
    return parsed.toFixed(2);
  }
  return raw;
}

function getTotalUsdAmount(data) {
  const fee = getFieldValue(
    data,
    ["Fee", "fee", "amountDue", "amount", "violationFee", "total"],
    "0"
  );
  const overdue2 = getFieldValue(
    data,
    ["Overdue Fee 2nd", "overdueFee2ndNotice", "overdueSecondNoticeFee"],
    "0"
  );
  const overdue3 = getFieldValue(
    data,
    ["Overdue Fee 3rd", "overdueFee3rdNotice", "overdueThirdNoticeFee"],
    "0"
  );

  const totalAmount = parseMoneyValue(fee) + parseMoneyValue(overdue2) + parseMoneyValue(overdue3);
  return totalAmount.toFixed(2);
}

function setSummaryImage(data) {
  if (!summaryImage) {
    return;
  }

  const imageUrl = getFieldValue(
    data,
    ["image1URL", "imageURL", "image", "photo", "violationPictureUrl"],
    ""
  );

  if (!imageUrl || imageUrl === "-") {
    summaryImage.hidden = true;
    return;
  }

  summaryImage.src = imageUrl;
  summaryImage.hidden = false;
}

function renderSummary(data, docId, payload) {
  const violationReference = getFieldValue(data, ["reference"], docId || "-");
  if (summaryViolationNumber) {
    summaryViolationNumber.textContent = violationReference;
  }

  if (!summaryDetails) {
    return;
  }

  const issuedRaw = data?.createdAt ?? data?.issued ?? data?.issuedAt ?? data?.dateIssued;
  const issued = formatDateValue(issuedRaw);
  const plate = getFieldValue(data, ["lpNumber", "plateNumber", "plate", "licensePlate"]);
  const location = getFieldValue(data, ["location", "state", "city"]);
  const reason = getFieldValue(data, ["Reason", "reason", "violationReason"]);
  const fee = getFieldValue(
    data,
    ["Fee", "fee", "amountDue", "amount", "violationFee", "total"],
    "-"
  );
  const overdue2 = getFieldValue(
    data,
    ["Overdue Fee 2nd", "overdueFee2ndNotice", "overdueSecondNoticeFee"],
    "-"
  );
  const overdue3 = getFieldValue(
    data,
    ["Overdue Fee 3rd", "overdueFee3rdNotice", "overdueThirdNoticeFee"],
    "-"
  );
  const tax = getFieldValue(data, ["salesTax", "tax"], "0.00");
  const totalAmount = parseMoneyValue(fee) + parseMoneyValue(overdue2) + parseMoneyValue(overdue3);
  const total = totalAmount.toFixed(2);
  currentTotalUsdAmount = total;
  const status = getFieldValue(data, ["status", "violationStatus"], "Notified");

  summaryDetails.innerHTML = `
    <p>Date Issued: ${escapeHtml(issued)}</p>
    <p>License Plate Number: ${escapeHtml(plate)}</p>
    <p>Location: ${escapeHtml(location)}</p>
    <p>Violation Reason: ${escapeHtml(reason)}</p>
    <p>Fee: ${escapeHtml(fee)}</p>
    <p>Overdue Fee 2nd: ${escapeHtml(overdue2)}</p>
    <p>Overdue Fee 3rd: ${escapeHtml(overdue3)}</p>
    <p>Sales Tax: USD ${escapeHtml(tax)}</p>
    <p><strong>Total: USD ${escapeHtml(total)}</strong></p>
    <p>Violation Status: ${escapeHtml(status)}</p>
    <p>Ticket Reference: ${escapeHtml(payload.referenceSearch || "-")}</p>
    <p>Searched LP: ${escapeHtml(payload.lpNumberSearch || "-")}</p>
  `;

  setSummaryImage(data);
}

function renderTableRows(docs) {
  if (!violationsTableBody) {
    return;
  }

  if (!Array.isArray(docs) || docs.length === 0) {
    violationsTableBody.innerHTML = `
      <tr>
        <td><input type="checkbox" disabled /></td>
        <td>-</td>
        <td>-</td>
        <td>-</td>
        <td>No data from Firebase</td>
        <td>-</td>
      </tr>
    `;
    return;
  }

  violationsTableBody.innerHTML = docs
    .map((docItem) => {
      const data = docItem.data || {};
      const ticket = getFieldValue(data, ["reference", "ticketNumber", "ticketId"], docItem.id || "-");
      const plate = getFieldValue(data, ["lpNumber", "plateNumber", "plate", "licensePlate"]);
      const amount = getTotalUsdAmount(data);
      const reason = getFieldValue(data, ["Reason", "reason", "violationReason"]);
      const issuedRaw = data?.createdAt ?? data?.issued ?? data?.issuedAt ?? data?.dateIssued;
      const issued = formatDateValue(issuedRaw);

      return `
        <tr>
          <td><input type="checkbox" /></td>
          <td>${escapeHtml(ticket)}</td>
          <td>${escapeHtml(plate)}</td>
          <td>USD ${escapeHtml(amount)}</td>
          <td>${escapeHtml(reason)}</td>
          <td>${escapeHtml(issued)}</td>
        </tr>
      `;
    })
    .join("");
}

function loadPayData() {
  try {
    const raw = sessionStorage.getItem("smpPayData");
    if (!raw) {
      renderTableRows([]);
      return;
    }

    const payload = JSON.parse(raw);
    const docs = Array.isArray(payload.docs) ? payload.docs : [];
    const linkedDocs = Array.isArray(payload.linkedDocs) ? payload.linkedDocs : docs;
    const first = docs[0] || { id: "-", data: {} };

    renderSummary(first.data || {}, first.id || "-", payload);
    renderTableRows(linkedDocs);
  } catch (error) {
    console.error("Failed to load pay data:", error);
    renderTableRows([]);
  }
}

function formatCardNumber(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 16);
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join(" ") : "";
}

function formatExpiry(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function formatCvv(value) {
  return String(value || "").replace(/\D/g, "").slice(0, 3);
}

function detectCardBrand(digits) {
  if (!digits) {
    return "generic";
  }

  if (/^4/.test(digits)) {
    return "visa";
  }
  if (/^(5[1-5]|2(2[2-9]|[3-6][0-9]|7[01]|720))/.test(digits)) {
    return "mastercard";
  }
  if (/^3[47]/.test(digits)) {
    return "amex";
  }
  if (/^(6011|65|64[4-9])/.test(digits)) {
    return "discover";
  }
  if (/^35/.test(digits)) {
    return "jcb";
  }
  if (/^62/.test(digits)) {
    return "unionpay";
  }

  return "generic";
}

function isLuhnValid(digits) {
  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (Number.isNaN(digit)) {
      return false;
    }

    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

function setCardValidationMessageVisible(isVisible) {
  if (!cardNumberValidationMessage) {
    return;
  }
  cardNumberValidationMessage.hidden = !isVisible;
}

function isCardNumberValidFor16Digits(digits, brand) {
  if (digits.length !== 16) {
    return true;
  }

  if (brand === "generic" || brand === "amex") {
    return false;
  }

  return isLuhnValid(digits);
}

function handleCardNumberValidation(rawValue) {
  const digits = String(rawValue || "").replace(/\D/g, "").slice(0, 16);
  const brand = detectCardBrand(digits);
  updateCardBrandIcon(digits);
  setCardValidationMessageVisible(!isCardNumberValidFor16Digits(digits, brand));
}

function setWalletActionMessage(message, isError = false) {
  if (!walletActionMessage) {
    return;
  }
  walletActionMessage.hidden = !message;
  walletActionMessage.textContent = message || "";
  walletActionMessage.style.color = isError ? "#d22" : "#0b3f8f";
}

function getApplePayTotalFromSummary() {
  return currentTotalUsdAmount || "1.00";
}

function getCheckoutContext() {
  const total = getApplePayTotalFromSummary();
  const amountCents = Math.max(1, Math.round(Number(total || 0) * 100));

  let plateNumber = "";
  let ticketReference = "";
  let customerDocId = "";
  let collectionName = "customers";

  try {
    const raw = sessionStorage.getItem("smpPayData");
    if (raw) {
      const payload = JSON.parse(raw);
      const docs = Array.isArray(payload.docs) ? payload.docs : [];
      const first = docs[0]?.data || {};
      customerDocId = String(docs[0]?.id || "").trim();
      collectionName = String(payload.collectionName || "customers").trim() || "customers";
      plateNumber = String(first.lpNumber || first.plateNumber || "").trim();
      ticketReference = String(first.reference || payload.referenceSearch || "").trim();
    }
  } catch (error) {
    console.error("Failed to read payment context:", error);
  }

  return { amountCents, plateNumber, ticketReference, customerDocId, collectionName };
}

function updateCardBrandIcon(digits) {
  if (!cardFieldBrandIcon) {
    return;
  }

  const brand = detectCardBrand(digits);
  cardFieldBrandIcon.src = `./icons/cards/card-${brand}.svg`;
  cardFieldBrandIcon.alt = `${brand} card`;
}

cardMethodButton?.addEventListener("click", (event) => {
  event.preventDefault();
  showCardDetails();
});
googleMethodButton?.addEventListener("click", (event) => {
  event.preventDefault();
  showGooglePayDetails();
});
appleMethodButton?.addEventListener("click", (event) => {
  event.preventDefault();
  showApplePayDetails();
});
paypalMethodButton?.addEventListener("click", (event) => {
  event.preventDefault();
  showPaypalDetails();
});
switchPaymentButton?.addEventListener("click", (event) => {
  event.preventDefault();
  hideCardDetails(null);
});
googleSwitchPaymentButton?.addEventListener("click", (event) => {
  event.preventDefault();
  hideCardDetails(null);
});
appleSwitchPaymentButton?.addEventListener("click", (event) => {
  event.preventDefault();
  hideCardDetails(null);
});
paypalSwitchPaymentButton?.addEventListener("click", (event) => {
  event.preventDefault();
  hideCardDetails(null);
});

if (cardMethodButton) {
  cardMethodButton.onclick = () => {
    showCardDetails();
    return false;
  };
}
if (googleMethodButton) {
  googleMethodButton.onclick = () => {
    showGooglePayDetails();
    return false;
  };
}
if (appleMethodButton) {
  appleMethodButton.onclick = () => {
    showApplePayDetails();
    return false;
  };
}
if (paypalMethodButton) {
  paypalMethodButton.onclick = () => {
    showPaypalDetails();
    return false;
  };
}
cardNumberInput?.addEventListener("input", (event) => {
  const digits = String(event.target.value || "").replace(/\D/g, "").slice(0, 16);
  event.target.value = formatCardNumber(digits);
  handleCardNumberValidation(event.target.value);
});
cardNumberInput?.addEventListener("change", (event) => {
  handleCardNumberValidation(event.target.value);
});
cardNumberInput?.addEventListener("blur", (event) => {
  handleCardNumberValidation(event.target.value);
});
cardNumberInput?.addEventListener("keyup", (event) => {
  handleCardNumberValidation(event.target.value);
});
expiryDateInput?.addEventListener("input", (event) => {
  event.target.value = formatExpiry(event.target.value);
});
cvvInput?.addEventListener("input", (event) => {
  event.target.value = formatCvv(event.target.value);
});
googlePayActionButton?.addEventListener("click", () => {
  window.open("https://pay.google.com", "_blank", "noopener,noreferrer");
});
applePayActionButton?.addEventListener("click", () => {
  const applePaySessionSupported = typeof window.ApplePaySession !== "undefined";

  if (!applePaySessionSupported) {
    setWalletActionMessage("Apple Pay is not supported on this browser/device.", true);
    return;
  }

  if (!window.ApplePaySession.canMakePayments()) {
    setWalletActionMessage("Apple Pay is available but no active card is set up in Wallet.", true);
    return;
  }

  const paymentRequest = {
    countryCode: "US",
    currencyCode: "USD",
    merchantCapabilities: ["supports3DS"],
    supportedNetworks: ["visa", "masterCard", "amex", "discover"],
    total: {
      label: "SMP Parking",
      amount: getApplePayTotalFromSummary()
    }
  };

  const session = new window.ApplePaySession(3, paymentRequest);

  session.onvalidatemerchant = async (event) => {
    try {
      const response = await fetch("/api/apple-pay/validate-merchant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ validationURL: event.validationURL })
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Validation endpoint failed (${response.status}): ${errorBody}`);
      }

      const merchantSession = await response.json();
      session.completeMerchantValidation(merchantSession);
      setWalletActionMessage("");
    } catch (error) {
      console.error(error);
      session.abort();
      setWalletActionMessage("Apple Pay merchant validation failed. Check backend config.", true);
    }
  };

  session.onpaymentauthorized = (event) => {
    console.log("Apple Pay authorized payment token:", event.payment?.token);
    session.completePayment(window.ApplePaySession.STATUS_SUCCESS);
    setWalletActionMessage("Apple Pay payment authorized.", false);
  };

  session.oncancel = () => {
    setWalletActionMessage("Apple Pay flow was canceled.", true);
  };

  session.begin();
});
confirmPaymentButton?.addEventListener("click", async () => {
  try {
    setWalletActionMessage("Redirecting to Stripe Checkout...");

    const context = getCheckoutContext();
    const response = await fetch("/api/stripe/create-checkout-session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(context)
    });

    const payload = await response.json();
    if (!response.ok || !payload.url) {
      const messageParts = [payload.error || "Unable to create Stripe checkout session."];
      if (payload.details) {
        messageParts.push(payload.details);
      }
      throw new Error(messageParts.join(" "));
    }

    window.location.href = payload.url;
  } catch (error) {
    console.error(error);
    setWalletActionMessage(
      `Stripe checkout failed: ${error.message || "Unknown error"}`,
      true
    );
  }
});

updateCardBrandIcon("");
setCardValidationMessageVisible(false);
setWalletActionMessage("");

loadPayData();
