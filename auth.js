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
  const trackingNo = escapeAuthHtml(d.trackingNumber || "");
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

      const lineAmount = qty * unitPrice;
      const delivText = isFree ? "Free delivery" : `Delivery: ${formatAuthRs(qty * unitDeliv)}`;

      return `
        <tr>
          <td>
            <div class="item-name">${name}</div>
            <div class="item-sub">ID: ${itemId}</div>
          </td>
          <td>${delivText}</td>
          <td class="num">${qty}</td>
          <td class="num">${formatAuthRs(unitPrice)}</td>
          <td class="num strong">${formatAuthRs(lineAmount)}</td>
        </tr>
      `;
    })
    .join("");

  const subtotal = Number(d.subtotal ?? calcSubtotal) || calcSubtotal;
  const deliveryFee = Number(d.deliveryFee ?? calcDelivery) || calcDelivery;
  const discount = Number(d.discountAmount) || 0;
  const grandTotal = Math.max(
    0,
    Number(d.total ?? d.totalAmount ?? subtotal + deliveryFee - discount)
  );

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
    trackingNo,
    dateStr,
    rowsHtml:
      rowsHtml ||
      `<tr><td>Item</td><td>Order item</td><td class="num">1</td><td class="num">${formatAuthRs(subtotal)}</td><td class="num strong">${formatAuthRs(subtotal)}</td></tr>`,
    subtotal,
    deliveryFee,
    discount,
    promoCode: escapeAuthHtml(d.promoCode || ""),
    grandTotal
  };
}

function buildSelixBillHtml(orderData, fallbackDocId) {
  const p = getBillDataParts(orderData, fallbackDocId);
  const discountRow =
    p.discount > 0
      ? `<div class="sum-row"><span>Discount${p.promoCode ? ` (${p.promoCode})` : ""}</span><span>- ${formatAuthRs(p.discount)}</span></div>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${p.orderCode} — SELIX.LK</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; padding: 24px 12px; background: #e2e8f0; color: #1e293b; font-family: "Segoe UI", Arial, sans-serif; }
    .sheet { max-width: 780px; margin: 0 auto; background: #ffffff; border-top: 8px solid #1d4ed8; box-shadow: 0 12px 30px rgba(15, 23, 42, 0.12); padding: 34px 38px; }
    .top-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 24px; }
    .logo-mark { font-size: 26px; font-weight: 900; letter-spacing: -0.5px; color: #0f172a; line-height: 1.05; }
    .logo-mark span { color: #1d4ed8; }
    .logo-sub { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.08em; margin-top: 2px; }
    .invoice-title { font-size: 30px; font-weight: 400; color: #334155; letter-spacing: 0.3px; }
    .company-row { display: flex; justify-content: space-between; gap: 24px; flex-wrap: wrap; font-size: 12.5px; color: #475569; margin-bottom: 24px; line-height: 1.55; }
    .company-name { font-weight: 700; color: #0f172a; font-size: 13.5px; }
    .meta-band { background: #f1f5f9; padding: 16px 18px; display: grid; grid-template-columns: 1fr 1fr 1.15fr; gap: 18px; font-size: 12.5px; margin-bottom: 26px; }
    .meta-label { font-weight: 700; color: #0f172a; margin-bottom: 5px; }
    .meta-line { color: #334155; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 12.5px; }
    th { text-align: left; font-weight: 700; color: #0f172a; padding: 10px 8px; border-bottom: 2px solid #cbd5e1; }
    td { padding: 11px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; color: #334155; }
    th.num, td.num { text-align: right; white-space: nowrap; }
    .item-name { font-weight: 600; color: #0f172a; }
    .item-sub { font-size: 11px; color: #64748b; margin-top: 2px; }
    .strong { font-weight: 700; color: #0f172a; }
    .bottom-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 28px; align-items: start; }
    .msg-title { font-weight: 700; font-size: 12.5px; color: #0f172a; margin-bottom: 6px; }
    .msg-text { font-size: 12.5px; color: #475569; line-height: 1.6; }
    .sum-box { font-size: 13px; }
    .sum-row { display: flex; justify-content: space-between; padding: 6px 0; color: #334155; }
    .sum-total { display: flex; justify-content: space-between; padding: 12px 0 4px; margin-top: 8px; border-top: 2px solid #0f172a; font-size: 18px; font-weight: 800; color: #0f172a; }
    .actions { margin-top: 28px; display: flex; gap: 10px; flex-wrap: wrap; }
    .btn { padding: 9px 15px; border-radius: 6px; border: none; font-weight: 700; font-size: 12.5px; cursor: pointer; }
    .btn-blue { background: #1d4ed8; color: #fff; }
    .btn-dark { background: #0f172a; color: #fff; }
    @media (max-width: 680px) {
      .sheet { padding: 22px 18px; }
      .meta-band, .bottom-grid { grid-template-columns: 1fr; }
      .invoice-title { font-size: 24px; }
    }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { box-shadow: none; max-width: 100%; padding: 16px; }
      .actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-head">
      <div>
        <div class="logo-mark">SELIX<span>.LK</span></div>
        <div class="logo-sub">Online Store &bull; Sri Lanka</div>
      </div>
      <div class="invoice-title">Invoicing</div>
    </div>

    <div class="company-row">
      <div>
        <div class="company-name">SELIX.LK</div>
        <div>Sri Lanka</div>
        <div>Islandwide Delivery</div>
      </div>
      <div class="meta-line">
        <div><strong>Web:</strong> selixcartlk.github.io/selix-lk/</div>
        <div><strong>Instagram:</strong> @selix.lk</div>
        <div><strong>Customer ID:</strong> ${p.custCode}</div>
      </div>
    </div>

    <div class="meta-band">
      <div>
        <div class="meta-label">Bill to</div>
        <div class="meta-line">
          <div>${p.custName}</div>
          <div>Phone: ${p.phone1}${p.phone2 ? " / " + p.phone2 : ""}</div>
          <div>WhatsApp: ${p.whatsapp}</div>
        </div>
      </div>
      <div>
        <div class="meta-label">Ship to</div>
        <div class="meta-line">
          <div>${p.custName}</div>
          <div>${p.address}</div>
        </div>
      </div>
      <div>
        <div class="meta-label">Details</div>
        <div class="meta-line">
          <div><strong>Invoice #:</strong> ${p.orderCode}</div>
          <div><strong>Date:</strong> ${p.dateStr}</div>
          <div><strong>Payment:</strong> ${p.payment}</div>
          <div><strong>Status:</strong> ${p.status}</div>
          ${p.trackingNo ? `<div><strong>Tracking:</strong> ${p.trackingNo}</div>` : ""}
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Product / Service</th>
          <th>Description</th>
          <th class="num">Qty</th>
          <th class="num">Rate</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${p.rowsHtml}</tbody>
    </table>

    <div class="bottom-grid">
      <div>
        <div class="msg-title">Customer message</div>
        <div class="msg-text">
          Hello ${p.custName},<br />
          Thank you for shopping with SELIX.LK. One of our officers will contact you shortly via WhatsApp.
        </div>
      </div>
      <div class="sum-box">
        <div class="sum-row"><span>Subtotal</span><span>${formatAuthRs(p.subtotal)}</span></div>
        <div class="sum-row"><span>Shipping</span><span>${p.deliveryFee > 0 ? formatAuthRs(p.deliveryFee) : "Free"}</span></div>
        ${discountRow}
        <div class="sum-total"><span>Total</span><span>${formatAuthRs(p.grandTotal)}</span></div>
      </div>
    </div>

    <div class="actions">
      <button type="button" class="btn btn-blue" onclick="window.print()">Save as PDF / Print</button>
      <button type="button" class="btn btn-dark" onclick="dlBill()">Download Bill (.html)</button>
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
