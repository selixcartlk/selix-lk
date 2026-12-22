let currentSelixUser = null;
let pendingAuthCallback = null;

function getSelixAuth() {
  if (typeof auth !== "undefined" && auth) return auth;
  if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length) {
    return firebase.auth();
  }
  return null;
}

function getSelixDb() {
  if (typeof db !== "undefined" && db) return db;
  if (typeof window !== "undefined" && window.db) return window.db;
  if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length) {
    return firebase.firestore();
  }
  return null;
}

function escapeAuthHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatAuthRs(num) {
  return "Rs. " + (Number(num) || 0).toLocaleString("en-LK");
}

function getBillDataParts(orderData, fallbackDocId) {
  const orderCode = escapeAuthHtml(
    orderData.orderId || (fallbackDocId ? fallbackDocId.slice(0, 8).toUpperCase() : "ORD001")
  );
  const rawOrderCode = String(
    orderData.orderId || (fallbackDocId ? fallbackDocId.slice(0, 8).toUpperCase() : "ORD001")
  ).replace(/[^A-Za-z0-9_-]/g, "");
  const custCode = escapeAuthHtml(orderData.selixId || "S001");
  const custName = escapeAuthHtml(orderData.customerName || "Customer");
  const phone1 = escapeAuthHtml(orderData.phone1 || orderData.phone || "—");
  const phone2 = escapeAuthHtml(orderData.phone2 || "");
  const whatsapp = escapeAuthHtml(orderData.whatsappNo || "—");
  const address = escapeAuthHtml(orderData.address || "—");
  const payment = escapeAuthHtml(orderData.paymentMethod || "Cash On Delivery");
  const status = escapeAuthHtml(orderData.status || "Pending");
  const trackingNo = escapeAuthHtml(orderData.trackingNumber || "Assigned Soon");
  const discountAmount = Number(orderData.discountAmount) || 0;
  const dateObj = orderData.createdAt ? new Date(orderData.createdAt) : new Date();
  const dateStr = escapeAuthHtml(
    dateObj.toLocaleString("en-LK", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    })
  );

  const items = Array.isArray(orderData.items) ? orderData.items : [];
  let calcSubtotal = 0;
  let calcDelivery = 0;

  const rowsHtml = items
    .map((it, idx) => {
      const itemId = escapeAuthHtml(it.itemId || it.id || "P" + String(idx + 1).padStart(3, "0"));
      const name = escapeAuthHtml(it.name || it.title || "Untitled Item");
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitPrice = Number(it.price ?? it.Price) || 0;
      const rawDeliv = Number(it.deliveryFee ?? it.DeliveryFee ?? 0) || 0;
      const isFree = Boolean(it.freeDelivery ?? it.FreeDelivery ?? false) || rawDeliv <= 0;
      const unitDeliv = isFree ? 0 : Math.max(0, rawDeliv);

      calcSubtotal += qty * unitPrice;
      calcDelivery += qty * unitDeliv;

      return `
        <tr>
          <td style="padding:10px 8px; border-bottom:1px solid #e2e8f0; font-weight:700; color:#0f172a;">${name}</td>
          <td style="padding:10px 8px; border-bottom:1px solid #e2e8f0; color:#475569; font-size:12px;">ID: ${itemId}${it.selectedColor ? " • " + escapeAuthHtml(it.selectedColor) : ""}</td>
          <td style="padding:10px 8px; border-bottom:1px solid #e2e8f0; text-align:center;">${qty}</td>
          <td style="padding:10px 8px; border-bottom:1px solid #e2e8f0; text-align:right;">${formatAuthRs(unitPrice)}</td>
          <td style="padding:10px 8px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:800; color:#0f172a;">${formatAuthRs(qty * unitPrice)}</td>
        </tr>
      `;
    })
    .join("");

  const subtotal = Number(orderData.subtotal ?? calcSubtotal) || calcSubtotal;
  const deliveryFee = Number(orderData.deliveryFee ?? calcDelivery) || calcDelivery;
  const grandTotal =
    Number(orderData.total ?? orderData.totalAmount ?? subtotal + deliveryFee - discountAmount) ||
    Math.max(0, subtotal + deliveryFee - discountAmount);

  return {
    orderCode,
    rawOrderCode,
    custCode,
    custName,
    phone1,
    phone2,
    whatsapp,
    address,
    payment,
    status,
    trackingNo,
    discountAmount,
    dateStr,
    rowsHtml,
    subtotal,
    deliveryFee,
    grandTotal
  };
}

function buildSelixBillHtml(orderData, fallbackDocId) {
  const p = getBillDataParts(orderData, fallbackDocId);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${p.orderCode} — SELIX.LK</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 12px;
      background: #eef2f7;
      color: #0f172a;
      font-family: "Segoe UI", Roboto, Arial, sans-serif;
    }
    .inv-wrap {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      box-shadow: 0 12px 32px rgba(15, 33, 55, 0.12);
    }
    .inv-accent { height: 10px; background: #0f2137; }
    .inv-body { padding: 28px 32px 32px; }
    .inv-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 18px;
      border-bottom: 2px solid #0f2137;
    }
    .inv-brand { font-size: 26px; font-weight: 900; color: #0f2137; letter-spacing: 0.03em; }
    .inv-brand span { color: #1d4ed8; }
    .inv-company-meta { font-size: 12px; color: #475569; margin-top: 4px; line-height: 1.5; }
    .inv-title-box { text-align: right; }
    .inv-title { font-size: 28px; font-weight: 900; color: #0f2137; margin: 0; text-transform: uppercase; }
    .inv-badge {
      display: inline-block;
      margin-top: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      font-size: 11px;
      font-weight: 800;
    }
    .inv-meta {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin: 18px 0 20px;
    }
    .inv-meta-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #1d4ed8;
      padding: 10px 12px;
      font-size: 12.5px;
      line-height: 1.5;
    }
    .inv-meta-card strong { color: #0f2137; display: block; margin-bottom: 3px; font-size: 11.5px; text-transform: uppercase; }
    table.inv-table { width: 100%; border-collapse: collapse; font-size: 12.8px; margin-bottom: 20px; }
    table.inv-table thead th {
      background: #0f2137;
      color: #ffffff;
      padding: 9px 10px;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      text-align: left;
    }
    table.inv-table tbody td { padding: 9px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    table.inv-table tbody tr:nth-child(even) { background: #f8fafc; }
    .num { text-align: right !important; }
    .ctr { text-align: center !important; }
    .inv-foot { display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 20px; align-items: start; }
    .inv-note {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 12px 14px;
      font-size: 12.5px;
      color: #334155;
      line-height: 1.55;
    }
    .inv-totals { border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; font-size: 13px; }
    .inv-totals-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 12px;
      border-bottom: 1px solid #e2e8f0;
      background: #ffffff;
    }
    .inv-totals-row.grand {
      background: #0f2137;
      color: #ffffff;
      font-size: 15px;
      font-weight: 900;
      border-bottom: none;
    }
    .inv-actions { margin-top: 22px; display: flex; gap: 10px; flex-wrap: wrap; }
    .inv-btn {
      border: none;
      border-radius: 6px;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .inv-btn-print { background: #1d4ed8; color: #ffffff; }
    .inv-btn-dl { background: #0f172a; color: #ffffff; }
    @media (max-width: 680px) {
      .inv-body { padding: 18px 16px 22px; }
      .inv-head { flex-direction: column; }
      .inv-title-box { text-align: left; }
      .inv-meta, .inv-foot { grid-template-columns: 1fr; }
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .inv-wrap { border: none; box-shadow: none; max-width: 100%; }
      .inv-actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="inv-wrap">
    <div class="inv-accent"></div>
    <div class="inv-body">
      <div class="inv-head">
        <div>
          <div class="inv-brand">SELIX<span>.LK</span></div>
          <div class="inv-company-meta">
            Colombo 10, Sri Lanka &bull; Official Order Invoice<br/>
            Cash on Delivery &amp; Island-wide Courier Support
          </div>
        </div>
        <div class="inv-title-box">
          <h1 class="inv-title">Invoice</h1>
          <span class="inv-badge">${p.status}</span>
        </div>
      </div>

      <div class="inv-meta">
        <div class="inv-meta-card">
          <strong>Billed To</strong>
          ${p.custName} (${p.custCode})<br/>
          ${p.address}<br/>
          Tel: ${p.phone1}${p.phone2 ? " / " + p.phone2 : ""}
        </div>
        <div class="inv-meta-card">
          <strong>Delivery &amp; Payment</strong>
          WhatsApp: ${p.whatsapp}<br/>
          Tracking: ${p.trackingNo}<br/>
          Method: ${p.payment}
        </div>
        <div class="inv-meta-card">
          <strong>Invoice Info</strong>
          Invoice #: ${p.orderCode}<br/>
          Issued: ${p.dateStr}
        </div>
      </div>

      <table class="inv-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Details</th>
            <th class="ctr">Qty</th>
            <th class="num">Unit Price</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>${p.rowsHtml}</tbody>
      </table>

      <div class="inv-foot">
        <div class="inv-note">
          <strong>Thank you for your order</strong><br/>
          Please keep this invoice for warranty and delivery verification. Our team will confirm dispatch via WhatsApp.
        </div>
        <div class="inv-totals">
          <div class="inv-totals-row"><span>Subtotal</span><span>${formatAuthRs(p.subtotal)}</span></div>
          <div class="inv-totals-row"><span>Delivery Fee</span><span>${p.deliveryFee > 0 ? formatAuthRs(p.deliveryFee) : "Free"}</span></div>
          ${p.discountAmount > 0 ? `<div class="inv-totals-row"><span>Discount / Points</span><span>- ${formatAuthRs(p.discountAmount)}</span></div>` : ""}
          <div class="inv-totals-row grand"><span>Total Due</span><span>${formatAuthRs(p.grandTotal)}</span></div>
        </div>
      </div>

      <div class="inv-actions">
        <button type="button" class="inv-btn inv-btn-print" onclick="window.print()">Print / Save PDF</button>
        <button type="button" class="inv-btn inv-btn-dl" onclick="downloadSelixInvoice()">Download Bill (.html)</button>
      </div>
    </div>
  </div>
  <script>
    function downloadSelixInvoice() {
      const html = "<!DOCTYPE html>\\n" + document.documentElement.outerHTML;
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "SELIX-Invoice-${p.rawOrderCode}.html";
      a.click();
      URL.revokeObjectURL(url);
    }
  <\/script>
</body>
</html>`;
}

function openSelixOrderBill(orderData, fallbackDocId) {
  const billHtml = buildSelixBillHtml(orderData, fallbackDocId);
  const win = window.open("", "_blank");
  if (win) {
    win.document.open();
    win.document.write(billHtml);
    win.document.close();
  } else {
    const p = getBillDataParts(orderData, fallbackDocId);
    const blob = new Blob([billHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SELIX-Invoice-${p.rawOrderCode}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

function ensureAuthModal() {
  if (document.getElementById("selixAuthModal")) return;
  const modal = document.createElement("div");
  modal.id = "selixAuthModal";
  modal.style.cssText = `
    display:none; position:fixed; inset:0; background:rgba(15,23,42,0.72);
    z-index:9999; align-items:center; justify-content:center; padding:16px;
  `;
  modal.innerHTML = `
    <div style="background:#fff; width:100%; max-width:410px; border-radius:14px; padding:24px; border-top:4px solid #1d4ed8; position:relative;">
      <button type="button" id="closeAuthModalBtn" style="position:absolute; top:12px; right:14px; border:none; background:none; font-size:22px; cursor:pointer; color:#64748b;">&times;</button>
      <h2 style="color:#0f2137; font-size:20px; margin:0 0 6px;">SELIX.LK Account</h2>
      <p style="color:#64748b; font-size:13px; margin:0 0 16px;">Sign in to access your profile, points, and order tracking.</p>
      <button type="button" id="googleSignInBtn" style="width:100%; padding:10px; border:1.5px solid #0f2137; border-radius:8px; background:#fff; color:#0f2137; font-weight:700; cursor:pointer; margin-bottom:14px;">Continue with Google</button>
      <form id="emailAuthForm" style="display:flex; flex-direction:column; gap:10px;">
        <input type="text" id="authNameInput" placeholder="Full Name (for new account)" style="padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px;" />
        <input type="email" id="authEmailInput" placeholder="Email address" required style="padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px;" />
        <input type="password" id="authPasswordInput" placeholder="Password (min 6 chars)" required minlength="6" style="padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px;" />
        <button type="submit" id="emailSubmitBtn" style="padding:10px; border:none; border-radius:8px; background:#1d4ed8; color:#fff; font-weight:700; cursor:pointer;">Sign In / Create Account</button>
      </form>
      <p id="authStatusMsg" style="margin-top:10px; font-size:12px; color:#dc2626; min-height:18px;"></p>
    </div>
  `;
  document.body.appendChild(modal);
  document.getElementById("closeAuthModalBtn").addEventListener("click", closeAuthModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeAuthModal(); });
  document.getElementById("googleSignInBtn").addEventListener("click", handleGoogleLogin);
  document.getElementById("emailAuthForm").addEventListener("submit", handleEmailLoginOrRegister);
}

function openAuthModal(onSuccess) {
  ensureAuthModal();
  pendingAuthCallback = typeof onSuccess === "function" ? onSuccess : null;
  document.getElementById("authStatusMsg").textContent = "";
  document.getElementById("selixAuthModal").style.display = "flex";
}

function closeAuthModal() {
  const modal = document.getElementById("selixAuthModal");
  if (modal) modal.style.display = "none";
}

async function getOrCreateSelixProfile(firebaseUser, customName) {
  const dbInstance = getSelixDb();
  const fallback = {
    uid: firebaseUser.uid,
    selixId: "S001",
    points: 0,
    name: customName || firebaseUser.displayName || (firebaseUser.email ? firebaseUser.email.split("@")[0] : "Customer"),
    email: firebaseUser.email || "",
    phone: "", phone2: "", whatsappNo: "", address: "",
    avatarUrl: firebaseUser.photoURL || ""
  };
  if (!dbInstance) return fallback;

  const userRef = dbInstance.collection("users").doc(firebaseUser.uid);
  const existingDoc = await userRef.get();
  if (existingDoc.exists) {
    const data = existingDoc.data() || {};
    if (!data.selixId) {
      const counterRef = dbInstance.collection("counters").doc("customerCounter");
      const assignedId = await dbInstance.runTransaction(async (tx) => {
        const counterDoc = await tx.get(counterRef);
        const nextNum = (counterDoc.exists ? Number(counterDoc.data().lastNumber) || 0 : 0) + 1;
        tx.set(counterRef, { lastNumber: nextNum }, { merge: true });
        return "S" + String(nextNum).padStart(3, "0");
      });
      await userRef.set({ selixId: assignedId, points: Number(data.points) || 0 }, { merge: true });
      return { ...data, selixId: assignedId, points: Number(data.points) || 0 };
    }
    return { ...data, points: Number(data.points) || 0 };
  }

  const counterRef = dbInstance.collection("counters").doc("customerCounter");
  const newSelixId = await dbInstance.runTransaction(async (tx) => {
    const counterDoc = await tx.get(counterRef);
    const nextNum = (counterDoc.exists ? Number(counterDoc.data().lastNumber) || 0 : 0) + 1;
    tx.set(counterRef, { lastNumber: nextNum }, { merge: true });
    return "S" + String(nextNum).padStart(3, "0");
  });

  const profileData = {
    ...fallback,
    selixId: newSelixId,
    points: 0,
    provider: firebaseUser.providerData[0]?.providerId || "password",
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  };
  await userRef.set(profileData);
  return profileData;
}

async function handleGoogleLogin() {
  const statusEl = document.getElementById("authStatusMsg");
  const authInstance = getSelixAuth();
  if (!authInstance) return;
  statusEl.textContent = "Signing in with Google...";
  try {
    const cred = await authInstance.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    currentSelixUser = await getOrCreateSelixProfile(cred.user);
    updateAuthHeaderUI();
    closeAuthModal();
    if (pendingAuthCallback) { const cb = pendingAuthCallback; pendingAuthCallback = null; cb(currentSelixUser); }
  } catch (err) {
    statusEl.textContent = err.message || "Google sign-in failed.";
  }
}

async function handleEmailLoginOrRegister(e) {
  e.preventDefault();
  const statusEl = document.getElementById("authStatusMsg");
  const authInstance = getSelixAuth();
  if (!authInstance) return;
  const nameVal = document.getElementById("authNameInput").value.trim();
  const emailVal = document.getElementById("authEmailInput").value.trim();
  const passVal = document.getElementById("authPasswordInput").value;
  statusEl.textContent = "Processing...";
  try {
    let cred;
    try {
      cred = await authInstance.signInWithEmailAndPassword(emailVal, passVal);
    } catch (signInErr) {
      if (signInErr.code === "auth/user-not-found" || signInErr.code === "auth/invalid-credential") {
        cred = await authInstance.createUserWithEmailAndPassword(emailVal, passVal);
      } else {
        throw signInErr;
      }
    }
    currentSelixUser = await getOrCreateSelixProfile(cred.user, nameVal);
    updateAuthHeaderUI();
    closeAuthModal();
    if (pendingAuthCallback) { const cb = pendingAuthCallback; pendingAuthCallback = null; cb(currentSelixUser); }
  } catch (err) {
    statusEl.textContent = err.message || "Authentication failed.";
  }
}

async function handleLogout() {
  const authInstance = getSelixAuth();
  if (authInstance) await authInstance.signOut();
  currentSelixUser = null;
  updateAuthHeaderUI();
  if (window.location.pathname.endsWith("profile.html")) window.location.href = "index.html";
}

function goToCustomerProfilePage() {
  const authInstance = getSelixAuth();
  if (!(authInstance && authInstance.currentUser)) {
    openAuthModal(() => { window.location.href = "profile.html"; });
    return;
  }
  window.location.href = "profile.html";
}

function updateAuthHeaderUI() {
  const headerArea = document.getElementById("authHeaderArea");
  if (!headerArea) return;
  headerArea.style.cssText = "display:flex; flex-wrap:wrap; align-items:center; gap:8px;";
  const cart = JSON.parse(localStorage.getItem("selix_cart") || "[]");
  const totalQty = cart.reduce((sum, entry) => sum + (Number(entry.qty) || 1), 0);

  if (currentSelixUser) {
    const pts = Number(currentSelixUser.points) || 0;
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <a href="profile.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap; border-color:#0f2137; color:#0f2137;">Profile (${escapeAuthHtml(currentSelixUser.selixId)})</a>
      <span style="font-size:11px; font-weight:800; color:#0f2137; background:#dbeafe; padding:6px 9px; border-radius:999px; white-space:nowrap;">${pts} pts</span>
    `;
  } else {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <button type="button" class="btn-outline" id="openProfilePageGuestBtn" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Profile</button>
      <button type="button" class="btn-primary" id="openAuthBtn" style="padding:7px 12px; font-size:12px; white-space:nowrap;">Sign In</button>
    `;
    document.getElementById("openProfilePageGuestBtn")?.addEventListener("click", goToCustomerProfilePage);
    document.getElementById("openAuthBtn")?.addEventListener("click", () => openAuthModal());
  }
}

const selixAuthInstance = getSelixAuth();
if (selixAuthInstance) {
  selixAuthInstance.onAuthStateChanged(async (user) => {
    if (user) {
      try { currentSelixUser = await getOrCreateSelixProfile(user); } catch { currentSelixUser = null; }
    } else {
      currentSelixUser = null;
    }
    updateAuthHeaderUI();
  });
}

const TELEGRAM_BOT_TOKEN = "9058461732:AAHGQFenM4ZO4vhRpy5tHq5u-By7RpVpMy0";
const TELEGRAM_CHAT_ID = "8522029061";

async function sendOrderTelegramAlert(orderData, orderDocId) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
  try {
    const itemsList = (orderData.items || [])
      .map((item, idx) => `${idx + 1}. ${item.name || item.title || "Item"} x${item.qty || 1}`)
      .join("\n");
    const text =
      `🛒 NEW ORDER — SELIX.LK\n` +
      `Order ID: ${orderData.orderId || orderDocId || "N/A"}\n` +
      `Customer: ${orderData.customerName || "N/A"}\n` +
      `Phone: ${orderData.phone1 || orderData.phone || "N/A"}\n` +
      `Address: ${orderData.address || "N/A"}\n` +
      `Total: ${formatAuthRs(orderData.total ?? orderData.totalAmount ?? 0)}\n` +
      (itemsList ? `Items:\n${itemsList}` : "");

    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text })
    });
  } catch (err) {
    console.warn("Telegram alert failed:", err);
  }
}
