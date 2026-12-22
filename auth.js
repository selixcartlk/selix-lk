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
    orderCode, rawOrderCode, custCode, custName, phone1, phone2, whatsapp,
    address, payment, status, trackingNo, discountAmount, dateStr, rowsHtml,
    subtotal, deliveryFee, grandTotal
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
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px 12px; background: #e2e8f0; color: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
    .sheet { max-width: 780px; margin: 0 auto; background: #fff; border-top: 8px solid #0f2137; box-shadow: 0 14px 36px rgba(15,23,42,0.14); padding: 32px; }
    .top-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; margin-bottom: 22px; }
    .brand { font-size: 28px; font-weight: 900; color: #0f2137; }
    .brand span { color: #1d4ed8; }
    .inv-title { font-size: 32px; font-weight: 800; color: #0f172a; margin: 0; }
    .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; background: #f1f5f9; padding: 14px 16px; margin-bottom: 22px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
    th { text-align: left; padding: 10px 8px; border-bottom: 2px solid #0f2137; color: #0f2137; font-size: 12px; text-transform: uppercase; }
    .bottom-grid { display: flex; justify-content: space-between; gap: 20px; flex-wrap: wrap; }
    .msg-box { flex: 1; min-width: 240px; font-size: 13px; color: #334155; }
    .totals { width: 280px; font-size: 13.5px; }
    .totals div { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
    .totals .grand { border-top: 2px solid #0f2137; border-bottom: none; font-size: 17px; font-weight: 900; color: #0f2137; padding-top: 10px; }
    .actions { margin-top: 24px; display: flex; gap: 10px; flex-wrap: wrap; }
    button { padding: 10px 16px; border: none; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px; }
    .btn-pdf { background: #1d4ed8; color: #fff; }
    .btn-html { background: #0f2137; color: #fff; }
    @media (max-width: 640px) { .meta-grid { grid-template-columns: 1fr; } .sheet { padding: 20px; } }
    @media print { .actions { display: none; } body { background: #fff; padding: 0; } .sheet { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-row">
      <div>
        <div class="brand">SELIX<span>.LK</span></div>
        <div style="font-size:12.5px; color:#475569; margin-top:4px;">Colombo 10, Sri Lanka &bull; selix.lk &bull; Official Invoice</div>
      </div>
      <div style="text-align:right;">
        <h1 class="inv-title">Invoicing</h1>
        <div style="font-size:12.5px; color:#475569;">Status: <strong>${p.status}</strong></div>
      </div>
    </div>
    <div class="meta-grid">
      <div><strong>Bill To</strong><br/>${p.custName} (${p.custCode})<br/>${p.address}<br/>Tel: ${p.phone1}${p.phone2 ? " / " + p.phone2 : ""}</div>
      <div><strong>Ship To / WhatsApp</strong><br/>WhatsApp: ${p.whatsapp}<br/>Tracking: ${p.trackingNo}<br/>Payment: ${p.payment}</div>
      <div><strong>Invoice Details</strong><br/>Invoice #: <strong>${p.orderCode}</strong><br/>Date: ${p.dateStr}</div>
    </div>
    <table>
      <thead><tr><th>Product</th><th>Description</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Rate</th><th style="text-align:right;">Amount</th></tr></thead>
      <tbody>${p.rowsHtml}</tbody>
    </table>
    <div class="bottom-grid">
      <div class="msg-box"><strong>Customer Message</strong><p style="margin:6px 0 0;">Thank you for shopping with SELIX.LK. Our team will confirm delivery via WhatsApp.</p></div>
      <div class="totals">
        <div><span>Subtotal</span><span>${formatAuthRs(p.subtotal)}</span></div>
        <div><span>Shipping / Delivery</span><span>${p.deliveryFee > 0 ? formatAuthRs(p.deliveryFee) : "Free"}</span></div>
        ${p.discountAmount > 0 ? `<div><span>Discount / Points</span><span>- ${formatAuthRs(p.discountAmount)}</span></div>` : ""}
        <div class="grand"><span>Total</span><span>${formatAuthRs(p.grandTotal)}</span></div>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="btn-pdf" onclick="window.print()">Save as PDF / Print</button>
      <button type="button" class="btn-html" onclick="dlBill()">Save Bill (.html)</button>
    </div>
  </div>
  <script>
    function dlBill() {
      const blob = new Blob(["<!DOCTYPE html>\\n" + document.documentElement.outerHTML], { type: "text/html;charset=utf-8" });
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
