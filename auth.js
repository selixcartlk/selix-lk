let currentSelixUser = null;
let pendingAuthCallback = null;

const SELIX_FB_URL = "https://www.facebook.com/share/1CiwQdXoK1/";
const SELIX_IG_URL = "https://www.instagram.com/selix.lk/";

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
  if (typeof firebase !== "undefined" && firebase.apps.length) return firebase.auth();
  return null;
}

function getDbInstance() {
  if (typeof db !== "undefined" && db) return db;
  if (typeof firebase !== "undefined" && firebase.apps.length) return firebase.firestore();
  return null;
}

function getBillDataParts(orderData, fallbackDocId) {
  const d = orderData || {};
  const rawCode = String(
    d.orderId || (fallbackDocId ? fallbackDocId.slice(0, 8).toUpperCase() : "ORD001")
  ).replace(/[^A-Za-z0-9_-]/g, "");
  const orderCode = escapeAuthHtml(rawCode || "ORD001");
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

  const rowsHtml = items
    .map((it, idx) => {
      const itemId = escapeAuthHtml(it.itemId || it.id || "P" + String(idx + 1).padStart(3, "0"));
      const name = escapeAuthHtml(it.name || it.title || "Untitled Item");
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitPrice = Number(it.price ?? it.Price) || 0;
      const lineSubtotal = qty * unitPrice;
      calcSubtotal += lineSubtotal;

      return `
        <tr>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;"><span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:2px 6px; border-radius:6px; font-size:11px; font-weight:700;">${itemId}</span></td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;">
            <div style="font-weight:700; color:#0f172a; font-size:12.5px;">${name}</div>
            <div style="font-size:11px; color:#64748b;">Unit: ${formatAuthRs(unitPrice)}</div>
          </td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:center; font-size:12.5px;">${qty}</td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:800; color:#0f172a; font-size:12.5px;">${formatAuthRs(lineSubtotal)}</td>
        </tr>
      `;
    })
    .join("");

  const subtotal = Number(d.subtotal ?? calcSubtotal) || calcSubtotal;
  const deliveryFee = Number(d.deliveryFee) || 0;
  const discount = Number(d.discountAmount) || 0;
  const grandTotal = Math.max(0, Number(d.total ?? d.totalAmount ?? subtotal + deliveryFee - discount));

  return {
    orderCode,
    rawOrderCode: rawCode || "ORD001",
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
    discount,
    promoCode: escapeAuthHtml(d.promoCode || ""),
    grandTotal
  };
}

function buildSelixBillHtml(orderData, fallbackDocId) {
  const p = getBillDataParts(orderData, fallbackDocId);
  const discountHtml = p.discount > 0
    ? `<div><span>Discount${p.promoCode ? ` (${p.promoCode})` : ""}:</span><span>- ${formatAuthRs(p.discount)}</span></div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${p.orderCode} — SELIX.LK</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 20px 12px; background: #eef2f6; color: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
    .card { max-width: 740px; margin: 0 auto; background: #fff; border-radius: 14px; overflow: hidden; border: 1px solid #e2e8f0; }
    .banner { background: linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%); color: #fff; padding: 20px 24px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .body { padding: 22px 24px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; font-size: 13px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: #f1f5f9; padding: 9px 8px; font-size: 12px; text-align: left; border-bottom: 1px solid #cbd5e1; }
    .sum { margin-left: auto; max-width: 300px; font-size: 13.5px; }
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
            <th style="text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>${p.rowsHtml}</tbody>
      </table>
      <div class="sum">
        <div><span>Subtotal:</span><span>${formatAuthRs(p.subtotal)}</span></div>
        <div><span>Delivery Fee:</span><span>${p.deliveryFee > 0 ? formatAuthRs(p.deliveryFee) : "Free"}</span></div>
        ${discountHtml}
        <div class="grand"><span>Grand Total:</span><span>${formatAuthRs(p.grandTotal)}</span></div>
      </div>
      <div class="wa-note">One of our officers will contact you shortly via WhatsApp.</div>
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
    display:none; position:fixed; inset:0; background:rgba(15,33,55,0.65);
    z-index:9999; align-items:center; justify-content:center; padding:16px;
  `;
  modal.innerHTML = `
    <div style="background:#fff; width:100%; max-width:410px; border-radius:12px; padding:24px; box-shadow:0 16px 40px rgba(0,0,0,0.2); position:relative;">
      <button type="button" id="closeAuthModalBtn" style="position:absolute; top:12px; right:14px; border:none; background:none; font-size:20px; cursor:pointer; color:#5F6C7B;">&times;</button>
      <h2 style="color:#0F2137; font-size:20px; margin:0 0 6px;">SELIX.LK Account</h2>
      <p style="color:#5F6C7B; font-size:13px; margin:0 0 16px;">Sign in or create an account to get your SELIX.LK ID (e.g. S001) and place orders.</p>
      <button type="button" id="googleSignInBtn" style="width:100%; padding:10px; border:1.5px solid #0F2137; border-radius:8px; background:#fff; color:#0F2137; font-weight:600; cursor:pointer; margin-bottom:14px;">Continue with Google</button>
      <div style="text-align:center; font-size:12px; color:#5F6C7B; margin-bottom:12px;">— OR Email —</div>
      <form id="emailAuthForm" style="display:flex; flex-direction:column; gap:10px;">
        <input type="text" id="authNameInput" placeholder="Full Name (for new account)" style="padding:10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px;" />
        <input type="email" id="authEmailInput" placeholder="Email address" required style="padding:10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px;" />
        <input type="password" id="authPasswordInput" placeholder="Password (min 6 chars)" required minlength="6" style="padding:10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px;" />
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

async function assignNextCounterId(docName, prefix) {
  const dbInst = getDbInstance();
  const counterRef = dbInst.collection("counters").doc(docName);
  return dbInst.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const cur = snap.exists ? (Number(snap.data().lastNumber) || 0) : 0;
    const next = cur + 1;
    tx.set(counterRef, { lastNumber: next }, { merge: true });
    return prefix + String(next).padStart(3, "0");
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
      const assignedId = await assignNextCounterId("customerCounter", "S");
      await userRef.set({ selixId: assignedId }, { merge: true });
      return { ...data, selixId: assignedId };
    }
    return data;
  }

  const newSelixId = await assignNextCounterId("customerCounter", "S");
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

async function finishLoginFlow(user, customName) {
  currentSelixUser = await getOrCreateSelixProfile(user, customName);
  updateAuthHeaderUI();
  closeAuthModal();
  if (typeof checkAdminAccess === "function") checkAdminAccess(user);
  if (pendingAuthCallback) {
    const cb = pendingAuthCallback;
    pendingAuthCallback = null;
    cb(currentSelixUser);
  }
}

async function handleGoogleLogin() {
  const authInst = getAuthInstance();
  const statusEl = document.getElementById("authStatusMsg");
  if (!authInst) return;
  statusEl.textContent = "Signing in with Google...";
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    const cred = await authInst.signInWithPopup(provider);
    await finishLoginFlow(cred.user);
  } catch (err) {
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
    await finishLoginFlow(cred.user, nameVal);
  } catch (err) {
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

  let cart = [];
  try {
    cart = JSON.parse(localStorage.getItem("selix_cart") || "[]");
  } catch {}
  const totalQty = Array.isArray(cart) ? cart.reduce((s, e) => s + (Number(e.qty) || 1), 0) : 0;

  if (currentSelixUser) {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <a href="profile.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Profile &amp; Orders</a>
      <span style="font-size:11px; font-weight:700; color:#0F2137; background:#EAF8FF; padding:6px 9px; border-radius:999px; white-space:nowrap;">${escapeAuthHtml(currentSelixUser.selixId)}</span>
      <button type="button" class="btn-outline" id="logoutHeaderBtn" style="padding:7px 10px; font-size:12px; white-space:nowrap;">Sign Out</button>
    `;
    const outBtn = document.getElementById("logoutHeaderBtn");
    if (outBtn) outBtn.addEventListener("click", handleLogout);
  } else {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <a href="profile.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Profile</a>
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
      } catch {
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
