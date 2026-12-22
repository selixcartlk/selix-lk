let currentSelixUser = null;
let pendingAuthCallback = null;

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

function getAuthInstance() {
  if (typeof auth !== "undefined" && auth) return auth;
  if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length) return firebase.auth();
  return null;
}

function getDbInstance() {
  if (typeof db !== "undefined" && db) return db;
  if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length) return firebase.firestore();
  return null;
}

function getBillDataParts(orderData, fallbackDocId) {
  const d = orderData || {};
  const rawOrderCode = String(
    d.orderId || (fallbackDocId ? fallbackDocId.slice(0, 8).toUpperCase() : "ORD001")
  ).replace(/[^A-Za-z0-9_-]/g, "");
  const orderCode = escapeAuthHtml(rawOrderCode || "ORD001");
  const custCode = escapeAuthHtml(d.selixId || "S001");
  const custName = escapeAuthHtml(d.customerName || "Customer");
  const phone1 = escapeAuthHtml(d.phone1 || d.phone || "—");
  const phone2 = escapeAuthHtml(d.phone2 || "");
  const whatsapp = escapeAuthHtml(d.whatsappNo || "—");
  const address = escapeAuthHtml(d.address || "—");
  const payment = escapeAuthHtml(d.paymentMethod || "Cash On Delivery");
  const status = escapeAuthHtml(d.status || "Pending");
  const dateStr = escapeAuthHtml(
    d.createdAt
      ? new Date(d.createdAt).toLocaleString("en-LK", {
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit"
        })
      : new Date().toLocaleString("en-LK")
  );

  const items = Array.isArray(d.items) ? d.items : [];
  let calcSubtotal = 0;
  let calcDelivery = 0;

  const rowsHtml = items
    .map((it, idx) => {
      const itemId = escapeAuthHtml(
        it.itemId || it.id || "P" + String(idx + 1).padStart(3, "0")
      );
      const name = escapeAuthHtml(it.name || it.title || "Untitled Item");
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitPrice = Number(it.price ?? it.Price) || 0;
      const rawDeliv = Number(it.deliveryFee ?? it.DeliveryFee ?? 0) || 0;
      const isFree = Boolean(it.freeDelivery ?? it.FreeDelivery ?? false) || rawDeliv <= 0;
      const unitDeliv = isFree ? 0 : Math.max(0, rawDeliv);

      calcSubtotal += qty * unitPrice;
      calcDelivery += qty * unitDeliv;

      const lineTotal = qty * unitPrice + qty * unitDeliv;
      const delivBadge = isFree
        ? `<span style="background:#dcfce7; color:#15803d; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700;">Free</span>`
        : `<span style="background:#f1f5f9; color:#334155; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600;">${formatAuthRs(qty * unitDeliv)}</span>`;

      return `
        <tr>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;"><span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:2px 6px; border-radius:6px; font-size:11px; font-weight:700;">${itemId}</span></td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;">
            <div style="font-weight:700; color:#0f172a; font-size:12.5px;">${name}</div>
            <div style="font-size:11px; color:#64748b;">Unit: ${formatAuthRs(unitPrice)}</div>
          </td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:center; font-size:12.5px;">${qty}</td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:right;">${delivBadge}</td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:800; color:#0f172a; font-size:12.5px;">${formatAuthRs(lineTotal)}</td>
        </tr>
      `;
    })
    .join("");

  const subtotal = Number(d.subtotal ?? calcSubtotal) || calcSubtotal;
  const deliveryFee = Number(d.deliveryFee ?? calcDelivery) || calcDelivery;
  const grandTotal =
    Number(d.total ?? d.totalAmount ?? subtotal + deliveryFee) ||
    subtotal + deliveryFee;

  return {
    orderCode,
    rawOrderCode: rawOrderCode || "ORD001",
    custCode,
    custName,
    phone1,
    phone2,
    whatsapp,
    address,
    payment,
    status,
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
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; padding: 20px 12px; background: #eef2f6; color: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
    .card { max-width: 740px; margin: 0 auto; background: #fff; border-radius: 14px; overflow: hidden; border: 1px solid #e2e8f0; }
    .banner { background: linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%); color: #fff; padding: 20px 24px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .body { padding: 22px 24px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; font-size: 13px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: #f1f5f9; padding: 9px 8px; font-size: 12px; text-align: left; border-bottom: 1px solid #cbd5e1; }
    .sum { margin-left: auto; max-width: 280px; font-size: 13.5px; }
    .sum div { display: flex; justify-content: space-between; padding: 4px 0; }
    .sum .grand { font-size: 16px; font-weight: 900; color: #1d4ed8; border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 8px; }
    .wa-note { margin-top: 16px; background: #eff6ff; border: 1px solid #bfdbfe; border-left: 4px solid #1d4ed8; border-radius: 10px; padding: 11px 14px; font-size: 13px; color: #0f172a; font-weight: 600; }
    .btns { margin-top: 16px; display: flex; gap: 10px; flex-wrap: wrap; }
    button { padding: 9px 14px; border-radius: 8px; border: none; font-weight: 700; cursor: pointer; font-size: 12.5px; }
    .b1 { background: #1d4ed8; color: #fff; }
    .b2 { background: #0f172a; color: #fff; }
    @media (max-width: 600px) { .grid { grid-template-columns: 1fr; } }
    @media print { .btns { display: none; } body { background: #fff; padding: 0; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="banner">
      <div>
        <div style="font-size:22px; font-weight:900;">SELIX<span style="color:#93c5fd;">.LK</span></div>
        <div style="font-size:12px; color:#e2e8f0;">Official Customer Order Invoice</div>
      </div>
      <div style="text-align:right; font-size:12.5px;">
        <div><strong>Order ID:</strong> ${p.orderCode}</div>
        <div><strong>Status:</strong> ${p.status}</div>
        <div>${p.dateStr}</div>
      </div>
    </div>
    <div class="body">
      <div class="grid">
        <div class="box">
          <div><strong>Customer ID:</strong> ${p.custCode}</div>
          <div><strong>Name:</strong> ${p.custName}</div>
          <div><strong>Phone 1:</strong> ${p.phone1}${p.phone2 ? " / " + p.phone2 : ""}</div>
          <div><strong>WhatsApp:</strong> ${p.whatsapp}</div>
        </div>
        <div class="box">
          <div><strong>Address:</strong> ${p.address}</div>
          <div style="margin-top:6px;"><strong>Payment:</strong> ${p.payment}</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Item ID</th>
            <th>Product</th>
            <th style="text-align:center;">Qty</th>
            <th style="text-align:right;">Delivery</th>
            <th style="text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>${p.rowsHtml}</tbody>
      </table>
      <div class="sum">
        <div><span>Subtotal:</span><span>${formatAuthRs(p.subtotal)}</span></div>
        <div><span>Delivery Fee:</span><span>${p.deliveryFee > 0 ? formatAuthRs(p.deliveryFee) : "Rs. 0 (Free)"}</span></div>
        <div class="grand"><span>Grand Total:</span><span>${formatAuthRs(p.grandTotal)}</span></div>
      </div>
      <div class="wa-note">
        One of our officers will contact you shortly via WhatsApp.
      </div>
      <div class="btns">
        <button type="button" class="b1" onclick="window.print()">Save as PDF / Print</button>
        <button type="button" class="b2" onclick="dlBill()">Download Bill (.html)</button>
      </div>
    </div>
  </div>
  <script>
    function dlBill() {
      const html = "<!DOCTYPE html>\\n" + document.documentElement.outerHTML;
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "SELIX-Bill-${p.rawOrderCode}.html";
      a.click();
      URL.revokeObjectURL(url);
    }
  <\/script>
</body>
</html>`;
}

function renderSelixBillIntoElement(targetEl, orderData, fallbackDocId) {
  if (!targetEl) return;
  const p = getBillDataParts(orderData, fallbackDocId);
  const fullHtml = buildSelixBillHtml(orderData, fallbackDocId);

  targetEl.innerHTML = `
    <div style="border:1px solid #cbd5e1; border-radius:12px; overflow:hidden; background:#fff;">
      <div style="background:linear-gradient(135deg,#0f172a 0%,#1d4ed8 100%); color:#fff; padding:14px 16px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <div style="font-weight:900; font-size:16px;">SELIX.LK — Order Bill</div>
          <div style="font-size:11.5px; color:#dbeafe;">Order ID: <strong>${p.orderCode}</strong> &bull; Customer: <strong>${p.custCode}</strong></div>
        </div>
        <span style="background:#dbeafe; color:#1d4ed8; font-size:11px; font-weight:700; padding:3px 9px; border-radius:999px;">${p.status}</span>
      </div>

      <div style="padding:14px 16px; font-size:12.5px;">
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px; margin-bottom:12px; line-height:1.5;">
          <div><strong>Name:</strong> ${p.custName} &bull; <strong>WhatsApp:</strong> ${p.whatsapp}</div>
          <div><strong>Phone:</strong> ${p.phone1}${p.phone2 ? " / " + p.phone2 : ""}</div>
          <div><strong>Address:</strong> ${p.address}</div>
          <div><strong>Payment:</strong> ${p.payment}</div>
        </div>

        <div style="overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; margin-bottom:10px;">
            <thead>
              <tr style="background:#f1f5f9; font-size:11.5px;">
                <th style="padding:7px; text-align:left;">ID</th>
                <th style="padding:7px; text-align:left;">Item</th>
                <th style="padding:7px; text-align:center;">Qty</th>
                <th style="padding:7px; text-align:right;">Deliv.</th>
                <th style="padding:7px; text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>${p.rowsHtml}</tbody>
          </table>
        </div>

        <div style="display:flex; flex-direction:column; gap:3px; align-items:flex-end; font-size:12.5px; margin-bottom:12px;">
          <div>Subtotal: <strong>${formatAuthRs(p.subtotal)}</strong></div>
          <div>Delivery Fee: <strong>${p.deliveryFee > 0 ? formatAuthRs(p.deliveryFee) : "Rs. 0 (Free)"}</strong></div>
          <div style="font-size:15px; font-weight:900; color:#1d4ed8; margin-top:2px;">Grand Total: ${formatAuthRs(p.grandTotal)}</div>
        </div>

        <div style="background:#eff6ff; border:1px solid #bfdbfe; border-left:4px solid #1d4ed8; border-radius:8px; padding:10px 12px; font-size:12px; font-weight:600; color:#0f172a; margin-bottom:12px;">
          One of our officers will contact you shortly via WhatsApp.
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="selix-inline-pdf-btn" style="padding:8px 12px; border:none; border-radius:8px; background:#1d4ed8; color:#fff; font-weight:700; font-size:12px; cursor:pointer;">Save as PDF / Print</button>
          <button type="button" class="selix-inline-dl-btn" style="padding:8px 12px; border:none; border-radius:8px; background:#0f172a; color:#fff; font-weight:700; font-size:12px; cursor:pointer;">Download Bill (.html)</button>
        </div>
      </div>
    </div>
  `;

  const pdfBtn = targetEl.querySelector(".selix-inline-pdf-btn");
  if (pdfBtn) {
    pdfBtn.addEventListener("click", () => {
      const w = window.open("", "_blank");
      if (w) {
        w.document.open();
        w.document.write(fullHtml);
        w.document.close();
        setTimeout(() => w.print(), 250);
      } else {
        window.print();
      }
    });
  }

  const dlBtn = targetEl.querySelector(".selix-inline-dl-btn");
  if (dlBtn) {
    dlBtn.addEventListener("click", () => {
      const blob = new Blob([fullHtml], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SELIX-Bill-${p.rawOrderCode}.html`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }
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
    a.download = `SELIX-Bill-${p.rawOrderCode}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

function ensureAuthModal() {
  if (document.getElementById("selixAuthModal")) return;

  const modal = document.createElement("div");
  modal.id = "selixAuthModal";
  modal.style.cssText = `
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(15, 33, 55, 0.65);
    z-index: 9999;
    align-items: center;
    justify-content: center;
    padding: 16px;
  `;

  modal.innerHTML = `
    <div style="background:#fff; width:100%; max-width:410px; border-radius:12px; padding:24px; box-shadow:0 16px 40px rgba(0,0,0,0.2); position:relative;">
      <button type="button" id="closeAuthModalBtn" style="position:absolute; top:12px; right:14px; border:none; background:none; font-size:20px; cursor:pointer; color:#5F6C7B;">&times;</button>
      <h2 id="authModalTitle" style="color:#0F2137; font-size:20px; margin-bottom:6px;">SELIX.LK Account</h2>
      <p style="color:#5F6C7B; font-size:13px; margin-bottom:16px;">Sign in or create an account to get your SELIX.LK ID (e.g. S001) and place orders.</p>

      <button type="button" id="googleSignInBtn" style="width:100%; padding:10px; border:1.5px solid #0F2137; border-radius:8px; background:#fff; color:#0F2137; font-weight:600; cursor:pointer; margin-bottom:14px;">
        Continue with Google
      </button>

      <div style="text-align:center; font-size:12px; color:#5F6C7B; margin-bottom:12px;">— OR Email —</div>

      <form id="emailAuthForm" style="display:flex; flex-direction:column; gap:10px;">
        <input type="text" id="authNameInput" placeholder="Full Name (for new account)" style="padding:10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px;" />
        <input type="email" id="authEmailInput" placeholder="Email address" required style="padding:10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px;" />
        <input type="password" id="authPasswordInput" placeholder="Password (min 6 chars)" required minlength="6" style="padding:10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px;" />
        <button type="submit" id="emailSubmitBtn" style="padding:10px; border:none; border-radius:8px; background:#F37021; color:#fff; font-weight:700; cursor:pointer;">Sign In / Create Account</button>
      </form>

      <p id="authStatusMsg" style="margin-top:10px; font-size:12px; color:#D9534F; min-height:18px;"></p>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById("closeAuthModalBtn").addEventListener("click", closeAuthModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeAuthModal();
  });

  document.getElementById("googleSignInBtn").addEventListener("click", handleGoogleLogin);
  document.getElementById("emailAuthForm").addEventListener("submit", handleEmailLoginOrRegister);
}

function openSelixProfileAndOrdersModal() {
  window.location.href = "profile.html";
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

async function assignNextSelixId() {
  const dbInst = getDbInstance();
  const counterRef = dbInst.collection("counters").doc("customerCounter");
  return dbInst.runTransaction(async (tx) => {
    const counterDoc = await tx.get(counterRef);
    const currentNum = counterDoc.exists ? (Number(counterDoc.data().lastNumber) || 0) : 0;
    const nextNum = currentNum + 1;
    tx.set(counterRef, { lastNumber: nextNum }, { merge: true });
    return "S" + String(nextNum).padStart(3, "0");
  });
}

async function getOrCreateSelixProfile(firebaseUser, customName) {
  const dbInst = getDbInstance();
  if (!dbInst || !firebaseUser) return null;

  const userRef = dbInst.collection("users").doc(firebaseUser.uid);
  const existingDoc = await userRef.get();

  if (existingDoc.exists) {
    const data = existingDoc.data() || {};
    if (!data.selixId) {
      const assignedId = await assignNextSelixId();
      await userRef.set({ selixId: assignedId }, { merge: true });
      return { ...data, selixId: assignedId };
    }
    return data;
  }

  const newSelixId = await assignNextSelixId();
  const profileData = {
    uid: firebaseUser.uid,
    selixId: newSelixId,
    name: customName || firebaseUser.displayName || (firebaseUser.email ? firebaseUser.email.split("@")[0] : "Customer"),
    email: firebaseUser.email || "",
    phone: "",
    phone2: "",
    whatsappNo: "",
    address: "",
    provider: firebaseUser.providerData?.[0]?.providerId || "password",
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  };

  await userRef.set(profileData);
  return profileData;
}

async function handleGoogleLogin() {
  const authInst = getAuthInstance();
  const statusEl = document.getElementById("authStatusMsg");
  if (!authInst) return;
  statusEl.textContent = "Signing in with Google...";
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    const cred = await authInst.signInWithPopup(provider);
    currentSelixUser = await getOrCreateSelixProfile(cred.user);
    updateAuthHeaderUI();
    closeAuthModal();
    if (typeof checkAdminAccess === "function") checkAdminAccess(cred.user);
    if (pendingAuthCallback) {
      const cb = pendingAuthCallback;
      pendingAuthCallback = null;
      cb(currentSelixUser);
    }
  } catch (err) {
    console.error(err);
    statusEl.textContent = err.message || "Google sign-in failed.";
  }
}

async function handleEmailLoginOrRegister(e) {
  e.preventDefault();
  const authInst = getAuthInstance();
  const statusEl = document.getElementById("authStatusMsg");
  if (!authInst) return;
  const nameVal = document.getElementById("authNameInput").value.trim();
  const emailVal = document.getElementById("authEmailInput").value.trim();
  const passVal = document.getElementById("authPasswordInput").value;

  statusEl.textContent = "Processing...";
  try {
    let cred;
    try {
      cred = await authInst.signInWithEmailAndPassword(emailVal, passVal);
    } catch (signInErr) {
      if (signInErr.code === "auth/user-not-found" || signInErr.code === "auth/invalid-credential") {
        cred = await authInst.createUserWithEmailAndPassword(emailVal, passVal);
      } else {
        throw signInErr;
      }
    }

    currentSelixUser = await getOrCreateSelixProfile(cred.user, nameVal);
    updateAuthHeaderUI();
    closeAuthModal();
    if (typeof checkAdminAccess === "function") checkAdminAccess(cred.user);
    if (pendingAuthCallback) {
      const cb = pendingAuthCallback;
      pendingAuthCallback = null;
      cb(currentSelixUser);
    }
  } catch (err) {
    console.error(err);
    statusEl.textContent = err.message || "Authentication failed.";
  }
}

async function handleLogout() {
  const authInst = getAuthInstance();
  if (authInst) await authInst.signOut();
  currentSelixUser = null;
  updateAuthHeaderUI();
  if (typeof checkAdminAccess === "function") checkAdminAccess(null);
}

function updateAuthHeaderUI() {
  const headerArea = document.getElementById("authHeaderArea");
  if (!headerArea) return;

  headerArea.style.display = "flex";
  headerArea.style.flexWrap = "wrap";
  headerArea.style.alignItems = "center";
  headerArea.style.gap = "8px";

  let cart = [];
  try {
    cart = JSON.parse(localStorage.getItem("selix_cart") || "[]");
  } catch {
    cart = [];
  }
  const totalQty = Array.isArray(cart)
    ? cart.reduce((sum, entry) => sum + (Number(entry.qty) || 1), 0)
    : 0;

  if (currentSelixUser) {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <a href="profile.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Profile &amp; Orders</a>
      <span style="font-size:11px; font-weight:700; color:#0F2137; background:#EAF8FF; padding:6px 9px; border-radius:999px; white-space:nowrap;">
        ${escapeAuthHtml(currentSelixUser.selixId)}
      </span>
      <button type="button" class="btn-outline" id="logoutHeaderBtn" style="padding:7px 10px; font-size:12px; white-space:nowrap;">Sign Out</button>
    `;
    const outBtn = document.getElementById("logoutHeaderBtn");
    if (outBtn) outBtn.addEventListener("click", handleLogout);
  } else {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <a href="profile.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Profile &amp; Orders</a>
      <button type="button" class="btn-primary" id="openAuthBtn" style="padding:7px 12px; font-size:12px; white-space:nowrap;">Sign In</button>
    `;
    const openBtn = document.getElementById("openAuthBtn");
    if (openBtn) openBtn.addEventListener("click", () => openAuthModal());
  }
}

const authInstGlobal = getAuthInstance();
if (authInstGlobal) {
  authInstGlobal.onAuthStateChanged(async (user) => {
    if (user) {
      try {
        currentSelixUser = await getOrCreateSelixProfile(user);
      } catch (err) {
        console.error(err);
        currentSelixUser = null;
      }
    } else {
      currentSelixUser = null;
    }
    updateAuthHeaderUI();
    if (typeof checkAdminAccess === "function") checkAdminAccess(user);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  updateAuthHeaderUI();
});

const TELEGRAM_BOT_TOKEN = "9058461732:AAHGQFenM4ZO4vhRpy5tHq5u-By7RpVpMy0";
const TELEGRAM_CHAT_ID = "8522029061";

async function sendOrderTelegramAlert(orderData, orderDocId) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
  if (TELEGRAM_BOT_TOKEN.startsWith("YOUR_") || TELEGRAM_CHAT_ID.startsWith("YOUR_")) return;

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
      `Payment: ${orderData.paymentMethod || "N/A"}\n` +
      `Total: ${formatAuthRs(orderData.total ?? orderData.totalAmount ?? 0)}\n` +
      (itemsList ? `Items:\n${itemsList}` : "");

    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text
      })
    });
  } catch (err) {
    console.warn("Telegram order alert failed:", err);
  }
}
