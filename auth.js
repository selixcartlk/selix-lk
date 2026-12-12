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

function buildSelixBillHtml(orderData, fallbackDocId) {
  const orderCode = escapeAuthHtml(
    orderData.orderId || (fallbackDocId ? fallbackDocId.slice(0, 8).toUpperCase() : "ORD001")
  );
  const custCode = escapeAuthHtml(orderData.selixId || "S001");
  const custName = escapeAuthHtml(orderData.customerName || "Customer");
  const phone1 = escapeAuthHtml(orderData.phone1 || orderData.phone || "—");
  const phone2 = escapeAuthHtml(orderData.phone2 || "");
  const whatsapp = escapeAuthHtml(orderData.whatsappNo || "—");
  const address = escapeAuthHtml(orderData.address || "—");
  const payment = escapeAuthHtml(orderData.paymentMethod || "Cash On Delivery");
  const status = escapeAuthHtml(orderData.status || "Pending");
  const dateStr = escapeAuthHtml(
    orderData.createdAt
      ? new Date(orderData.createdAt).toLocaleString("en-LK", {
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit"
        })
      : new Date().toLocaleString("en-LK")
  );

  const items = Array.isArray(orderData.items) ? orderData.items : [];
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
        ? `<span class="badge-free">Free</span>`
        : `<span class="badge-paid">${formatAuthRs(qty * unitDeliv)}</span>`;

      return `
        <tr>
          <td><span class="code-chip">${itemId}</span></td>
          <td>
            <div class="item-name">${name}</div>
            <div class="item-sub">Unit: ${formatAuthRs(unitPrice)}</div>
          </td>
          <td class="num">${qty}</td>
          <td class="num">${delivBadge}</td>
          <td class="num strong">${formatAuthRs(lineTotal)}</td>
        </tr>
      `;
    })
    .join("");

  const subtotal = Number(orderData.subtotal ?? calcSubtotal) || calcSubtotal;
  const deliveryFee = Number(orderData.deliveryFee ?? calcDelivery) || calcDelivery;
  const grandTotal =
    Number(orderData.total ?? orderData.totalAmount ?? subtotal + deliveryFee) ||
    subtotal + deliveryFee;

  const reviewSection = orderData.reviewComment
    ? `
      <div class="review-box">
        <div class="review-title">Customer Feedback (${Number(orderData.reviewRating) || 5} ★)</div>
        <div class="review-text">"${escapeAuthHtml(orderData.reviewComment)}"</div>
      </div>
    `
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${orderCode} — SELIX.LK</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 14px;
      background: #eef2f6;
      color: #0f172a;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .invoice-card {
      max-width: 760px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 14px 36px rgba(15, 23, 42, 0.1);
      border: 1px solid #e2e8f0;
    }
    .invoice-banner {
      background: linear-gradient(135deg, #0f172a 0%, #172554 65%, #1d4ed8 100%);
      color: #ffffff;
      padding: 24px 28px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 900;
      letter-spacing: 0.04em;
    }
    .brand-title span {
      color: #60a5fa;
    }
    .brand-tag {
      font-size: 12px;
      color: #cbd5e1;
      margin-top: 3px;
    }
    .invoice-meta-right {
      text-align: right;
      font-size: 13px;
    }
    .invoice-id-pill {
      display: inline-block;
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.25);
      padding: 5px 12px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 13px;
      margin-bottom: 6px;
    }
    .status-chip {
      display: inline-block;
      background: #dbeafe;
      color: #1d4ed8;
      font-weight: 700;
      font-size: 11px;
      padding: 3px 10px;
      border-radius: 999px;
      text-transform: uppercase;
    }
    .invoice-body {
      padding: 24px 28px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      margin-bottom: 22px;
    }
    .info-panel {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 13px;
      line-height: 1.55;
    }
    .info-label {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #1d4ed8;
      margin-bottom: 6px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
      font-size: 13px;
    }
    th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
      text-align: left;
      padding: 10px 12px;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
      font-size: 12px;
    }
    td {
      padding: 11px 12px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
    }
    th.num, td.num {
      text-align: right;
    }
    .item-name {
      font-weight: 700;
      color: #0f172a;
    }
    .item-sub {
      font-size: 11.5px;
      color: #64748b;
      margin-top: 2px;
    }
    .code-chip {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 11.5px;
      font-weight: 700;
    }
    .badge-free {
      background: #dcfce7;
      color: #15803d;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
    }
    .badge-paid {
      background: #f1f5f9;
      color: #334155;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
    }
    .strong {
      font-weight: 800;
      color: #0f172a;
    }
    .bottom-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      flex-wrap: wrap;
    }
    .review-box {
      flex: 1;
      min-width: 220px;
      background: #f8fafc;
      border-left: 4px solid #1d4ed8;
      border-radius: 8px;
      padding: 12px 14px;
      font-size: 12.5px;
    }
    .review-title {
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .review-text {
      color: #475569;
      font-style: italic;
    }
    .summary-box {
      margin-left: auto;
      width: 100%;
      max-width: 290px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 13.5px;
    }
    .summary-line {
      display: flex;
      justify-content: space-between;
      padding: 5px 0;
      color: #334155;
    }
    .summary-grand {
      display: flex;
      justify-content: space-between;
      margin-top: 8px;
      padding-top: 10px;
      border-top: 2px solid #0f172a;
      font-size: 17px;
      font-weight: 900;
      color: #1d4ed8;
    }
    .footer-note {
      margin-top: 22px;
      padding-top: 14px;
      border-top: 1px dashed #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 12px;
      color: #64748b;
    }
    .btn-bar {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .btn {
      padding: 9px 15px;
      border-radius: 8px;
      border: none;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-primary {
      background: #1d4ed8;
      color: #ffffff;
    }
    .btn-dark {
      background: #0f172a;
      color: #ffffff;
    }
    @media (max-width: 640px) {
      .info-grid {
        grid-template-columns: 1fr;
      }
      .invoice-banner, .invoice-body {
        padding: 18px;
      }
      .invoice-meta-right {
        text-align: left;
      }
      .summary-box {
        max-width: 100%;
      }
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .invoice-card {
        box-shadow: none;
        border: none;
        border-radius: 0;
      }
      .btn-bar {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="invoice-card">
    <div class="invoice-banner">
      <div>
        <div class="brand-title">SELIX<span>.LK</span></div>
        <div class="brand-tag">Smart Shopping &bull; Order Receipt</div>
      </div>
      <div class="invoice-meta-right">
        <div class="invoice-id-pill">Order ID: ${orderCode}</div>
        <div><span class="status-chip">${status}</span></div>
        <div style="margin-top:6px; font-size:12px; color:#e2e8f0;">${dateStr}</div>
      </div>
    </div>

    <div class="invoice-body">
      <div class="info-grid">
        <div class="info-panel">
          <div class="info-label">Customer Details</div>
          <div><strong>Customer ID:</strong> <span class="code-chip">${custCode}</span></div>
          <div style="margin-top:4px;"><strong>Name:</strong> ${custName}</div>
          <div><strong>Phone 1:</strong> ${phone1}${phone2 ? ` &bull; <strong>Phone 2:</strong> ${phone2}` : ""}</div>
          <div><strong>WhatsApp:</strong> ${whatsapp}</div>
        </div>
        <div class="info-panel">
          <div class="info-label">Delivery &amp; Payment</div>
          <div><strong>Address:</strong> ${address}</div>
          <div style="margin-top:6px;"><strong>Payment Method:</strong> ${payment}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Item ID</th>
            <th>Product</th>
            <th class="num">Qty</th>
            <th class="num">Delivery</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="bottom-row">
        ${reviewSection}
        <div class="summary-box">
          <div class="summary-line">
            <span>Subtotal</span>
            <span>${formatAuthRs(subtotal)}</span>
          </div>
          <div class="summary-line">
            <span>Delivery Fee</span>
            <span>${deliveryFee > 0 ? formatAuthRs(deliveryFee) : "Rs. 0 (Free)"}</span>
          </div>
          <div class="summary-grand">
            <span>Grand Total</span>
            <span>${formatAuthRs(grandTotal)}</span>
          </div>
        </div>
      </div>

      <div class="footer-note">
        <span>Thank you for shopping with <strong>SELIX.LK</strong>!</span>
        <div class="btn-bar">
          <button type="button" class="btn btn-primary" onclick="window.print()">Save as PDF / Print</button>
          <button type="button" class="btn btn-dark" onclick="downloadHtmlBill()">Download Bill (.html)</button>
        </div>
      </div>
    </div>
  </div>

  <script>
    function downloadHtmlBill() {
      const html = "<!DOCTYPE html>\\n" + document.documentElement.outerHTML;
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "SELIX-Bill-${orderCode}.html";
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
    const code = orderData.orderId || (fallbackDocId ? fallbackDocId.slice(0, 8).toUpperCase() : "ORD001");
    const blob = new Blob([billHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SELIX-Bill-${code}.html`;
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

function ensureSelixProfileModal() {
  if (document.getElementById("selixGlobalProfileModal")) return;

  const modal = document.createElement("div");
  modal.id = "selixGlobalProfileModal";
  modal.style.cssText = `
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(15, 33, 55, 0.65);
    z-index: 10000;
    align-items: center;
    justify-content: center;
    padding: 16px;
    overflow-y: auto;
  `;

  modal.innerHTML = `
    <div style="background:#fff; width:100%; max-width:520px; border-radius:12px; padding:22px; box-shadow:0 16px 40px rgba(0,0,0,0.25); position:relative; max-height:90vh; overflow-y:auto;">
      <button type="button" id="closeSelixProfileModalBtn" style="position:absolute; top:12px; right:14px; border:none; background:none; font-size:22px; cursor:pointer; color:#5F6C7B;">&times;</button>
      <h2 style="color:#0F2137; font-size:19px; margin:0 0 6px;">My Profile &amp; Orders</h2>
      <div id="selixProfileIdBadge" style="font-size:13px; font-weight:800; color:#1d4ed8; margin-bottom:12px;">Customer ID: —</div>

      <form id="selixGlobalProfileForm" style="display:grid; gap:8px; margin-bottom:16px; padding-bottom:14px; border-bottom:1px solid #e2e8f0;">
        <div>
          <label style="display:block; font-size:12px; font-weight:600; margin-bottom:3px; color:#0F2137;">Name</label>
          <input type="text" id="gProfName" required style="width:100%; padding:8px 10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px; box-sizing:border-box;" />
        </div>
        <div>
          <label style="display:block; font-size:12px; font-weight:600; margin-bottom:3px; color:#0F2137;">Phone No 1</label>
          <input type="tel" id="gProfPhone1" required style="width:100%; padding:8px 10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px; box-sizing:border-box;" />
        </div>
        <div>
          <label style="display:block; font-size:12px; font-weight:600; margin-bottom:3px; color:#0F2137;">Phone No 2</label>
          <input type="tel" id="gProfPhone2" style="width:100%; padding:8px 10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px; box-sizing:border-box;" />
        </div>
        <div>
          <label style="display:block; font-size:12px; font-weight:600; margin-bottom:3px; color:#0F2137;">WhatsApp No</label>
          <input type="tel" id="gProfWhatsapp" required style="width:100%; padding:8px 10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px; box-sizing:border-box;" />
        </div>
        <div>
          <label style="display:block; font-size:12px; font-weight:600; margin-bottom:3px; color:#0F2137;">Address</label>
          <textarea id="gProfAddress" rows="2" required style="width:100%; padding:8px 10px; border:1px solid #CBD5E1; border-radius:7px; font-size:13px; box-sizing:border-box;"></textarea>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:4px;">
          <span id="gProfStatusMsg" style="font-size:12px; font-weight:600;"></span>
          <button type="submit" id="gProfSaveBtn" style="padding:8px 14px; border:none; border-radius:8px; background:#0F2137; color:#fff; font-weight:600; font-size:13px; cursor:pointer;">Save Profile</button>
        </div>
      </form>

      <h3 style="margin:0 0 8px; font-size:15px; color:#0F2137;">My Orders (Status, Bill &amp; Review)</h3>
      <div id="gMyOrdersList"><p style="font-size:13px; color:#64748b;">Loading orders...</p></div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById("closeSelixProfileModalBtn").addEventListener("click", () => {
    modal.style.display = "none";
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.style.display = "none";
  });

  document.getElementById("selixGlobalProfileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fbUser = auth.currentUser;
    if (!fbUser) return;

    const updated = {
      selixId: currentSelixUser?.selixId || "S001",
      name: document.getElementById("gProfName").value.trim(),
      phone: document.getElementById("gProfPhone1").value.trim(),
      phone2: document.getElementById("gProfPhone2").value.trim(),
      whatsappNo: document.getElementById("gProfWhatsapp").value.trim(),
      address: document.getElementById("gProfAddress").value.trim(),
      updatedAt: new Date().toISOString()
    };

    await db.collection("users").doc(fbUser.uid).set(updated, { merge: true });
    currentSelixUser = { ...(currentSelixUser || {}), ...updated };
    updateAuthHeaderUI();

    const msgEl = document.getElementById("gProfStatusMsg");
    msgEl.style.color = "#15803d";
    msgEl.textContent = "Profile updated!";
  });
}

async function renderGlobalMyOrders(uid) {
  const listEl = document.getElementById("gMyOrdersList");
  if (!listEl) return;
  listEl.innerHTML = "<p style='font-size:13px; color:#64748b;'>Loading your orders...</p>";

  try {
    const snap = await db.collection("Orders").where("userId", "==", uid).get();
    const docs = snap.docs
      .map((d) => ({ docId: d.id, ...d.data() }))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    if (!docs.length) {
      listEl.innerHTML = "<p style='font-size:13px; color:#64748b;'>No orders found yet.</p>";
      return;
    }

    listEl.innerHTML = docs
      .map((o, idx) => {
        const code = escapeAuthHtml(o.orderId || o.docId.slice(0, 8).toUpperCase());
        const status = escapeAuthHtml(o.status || "Pending");
        const totalText = formatAuthRs(o.total ?? o.totalAmount ?? 0);
        const ratingVal = Number(o.reviewRating) || 5;
        const commentVal = escapeAuthHtml(o.reviewComment || "");

        return `
          <div class="g-order-card" data-doc-id="${escapeAuthHtml(o.docId)}" data-order-idx="${idx}" style="border:1px solid #e2e8f0; border-radius:10px; padding:12px; margin-top:10px; background:#f8fafc; font-size:13px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <strong>Order ${code}</strong>
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; background:#dbeafe; color:#1d4ed8;">${status}</span>
                <button type="button" class="g-bill-btn" style="padding:4px 9px; border:none; border-radius:6px; background:#0F2137; color:#fff; font-size:11px; font-weight:700; cursor:pointer;">Download Bill</button>
              </div>
            </div>
            <div style="margin-top:4px; color:#334155;">Total: <strong>${totalText}</strong> &bull; Items: ${(o.items || []).length}</div>
            <div style="margin-top:8px; display:grid; gap:6px;">
              <label style="font-size:12px; font-weight:600;">Review / Rating:</label>
              <select class="g-rev-rating" style="padding:6px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;">
                <option value="5" ${ratingVal === 5 ? "selected" : ""}>5 ★ — Excellent</option>
                <option value="4" ${ratingVal === 4 ? "selected" : ""}>4 ★ — Good</option>
                <option value="3" ${ratingVal === 3 ? "selected" : ""}>3 ★ — Average</option>
                <option value="2" ${ratingVal === 2 ? "selected" : ""}>2 ★ — Poor</option>
                <option value="1" ${ratingVal === 1 ? "selected" : ""}>1 ★ — Bad</option>
              </select>
              <input type="text" class="g-rev-comment" value="${commentVal}" placeholder="Write your review..." style="padding:7px 9px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
              <button type="button" class="g-save-rev-btn" style="align-self:flex-start; padding:6px 12px; border:none; border-radius:6px; background:#1d4ed8; color:#fff; font-size:12px; font-weight:600; cursor:pointer;">Save Review</button>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll(".g-order-card").forEach((card) => {
      const docId = card.getAttribute("data-doc-id");
      const orderIdx = Number(card.getAttribute("data-order-idx")) || 0;
      const orderObj = docs[orderIdx] || {};

      const billBtn = card.querySelector(".g-bill-btn");
      if (billBtn) {
        billBtn.addEventListener("click", () => openSelixOrderBill(orderObj, docId));
      }

      const btn = card.querySelector(".g-save-rev-btn");
      btn.addEventListener("click", async () => {
        const rating = Number(card.querySelector(".g-rev-rating").value) || 5;
        const comment = card.querySelector(".g-rev-comment").value.trim();
        btn.disabled = true;
        btn.textContent = "Saving...";
        try {
          await db.collection("Orders").doc(docId).update({
            reviewRating: rating,
            reviewComment: comment,
            reviewedAt: new Date().toISOString()
          });
          btn.textContent = "Saved ✓";
        } catch (err) {
          console.error(err);
          btn.textContent = "Error";
        } finally {
          setTimeout(() => {
            btn.disabled = false;
            btn.textContent = "Save Review";
          }, 1200);
        }
      });
    });
  } catch (err) {
    console.error(err);
    listEl.innerHTML = "<p style='font-size:13px; color:#dc2626;'>Could not load orders.</p>";
  }
}

async function openSelixProfileAndOrdersModal() {
  ensureSelixProfileModal();
  const fbUser = auth.currentUser;
  if (!fbUser) {
    openAuthModal(async () => {
      await openSelixProfileAndOrdersModal();
    });
    return;
  }

  const prof = await getOrCreateSelixProfile(fbUser);
  currentSelixUser = prof;

  document.getElementById("selixProfileIdBadge").textContent = `Customer ID: ${prof.selixId || "S001"}`;
  document.getElementById("gProfName").value = prof.name || "";
  document.getElementById("gProfPhone1").value = prof.phone || "";
  document.getElementById("gProfPhone2").value = prof.phone2 || "";
  document.getElementById("gProfWhatsapp").value = prof.whatsappNo || "";
  document.getElementById("gProfAddress").value = prof.address || "";
  document.getElementById("gProfStatusMsg").textContent = "";

  document.getElementById("selixGlobalProfileModal").style.display = "flex";
  await renderGlobalMyOrders(fbUser.uid);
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
  const userRef = db.collection("users").doc(firebaseUser.uid);
  const existingDoc = await userRef.get();

  if (existingDoc.exists) {
    const data = existingDoc.data();
    if (!data.selixId) {
      const counterRef = db.collection("counters").doc("customerCounter");
      const assignedId = await db.runTransaction(async (tx) => {
        const counterDoc = await tx.get(counterRef);
        const currentNum = counterDoc.exists ? (Number(counterDoc.data().lastNumber) || 0) : 0;
        const nextNum = currentNum + 1;
        tx.set(counterRef, { lastNumber: nextNum }, { merge: true });
        return "S" + String(nextNum).padStart(3, "0");
      });
      await userRef.set({ selixId: assignedId }, { merge: true });
      return { ...data, selixId: assignedId };
    }
    return data;
  }

  const counterRef = db.collection("counters").doc("customerCounter");
  const newSelixId = await db.runTransaction(async (tx) => {
    const counterDoc = await tx.get(counterRef);
    const currentNum = counterDoc.exists ? (Number(counterDoc.data().lastNumber) || 0) : 0;
    const nextNum = currentNum + 1;
    tx.set(counterRef, { lastNumber: nextNum }, { merge: true });
    return "S" + String(nextNum).padStart(3, "0");
  });

  const profileData = {
    uid: firebaseUser.uid,
    selixId: newSelixId,
    name: customName || firebaseUser.displayName || (firebaseUser.email ? firebaseUser.email.split("@")[0] : "Customer"),
    email: firebaseUser.email || "",
    phone: "",
    phone2: "",
    whatsappNo: "",
    address: "",
    provider: firebaseUser.providerData[0]?.providerId || "password",
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  };

  await userRef.set(profileData);
  return profileData;
}

async function handleGoogleLogin() {
  const statusEl = document.getElementById("authStatusMsg");
  statusEl.textContent = "Signing in with Google...";
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    const cred = await auth.signInWithPopup(provider);
    currentSelixUser = await getOrCreateSelixProfile(cred.user);
    updateAuthHeaderUI();
    closeAuthModal();
    if (typeof checkAdminAccess === "function") {
      checkAdminAccess(cred.user);
    }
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
  const statusEl = document.getElementById("authStatusMsg");
  const nameVal = document.getElementById("authNameInput").value.trim();
  const emailVal = document.getElementById("authEmailInput").value.trim();
  const passVal = document.getElementById("authPasswordInput").value;

  statusEl.textContent = "Processing...";
  try {
    let cred;
    try {
      cred = await auth.signInWithEmailAndPassword(emailVal, passVal);
    } catch (signInErr) {
      if (signInErr.code === "auth/user-not-found" || signInErr.code === "auth/invalid-credential") {
        cred = await auth.createUserWithEmailAndPassword(emailVal, passVal);
      } else {
        throw signInErr;
      }
    }

    currentSelixUser = await getOrCreateSelixProfile(cred.user, nameVal);
    updateAuthHeaderUI();
    closeAuthModal();
    if (typeof checkAdminAccess === "function") {
      checkAdminAccess(cred.user);
    }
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
  await auth.signOut();
  currentSelixUser = null;
  updateAuthHeaderUI();
  if (typeof checkAdminAccess === "function") {
    checkAdminAccess(null);
  }
}

function updateAuthHeaderUI() {
  const headerArea = document.getElementById("authHeaderArea");
  if (!headerArea) return;

  headerArea.style.display = "flex";
  headerArea.style.flexWrap = "wrap";
  headerArea.style.alignItems = "center";
  headerArea.style.gap = "8px";

  const cart = JSON.parse(localStorage.getItem("selix_cart") || "[]");
  const totalQty = cart.reduce((sum, entry) => sum + (Number(entry.qty) || 1), 0);

  if (currentSelixUser) {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <button type="button" class="btn-outline" id="openMyProfileOrdersHeaderBtn" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Profile &amp; Orders</button>
      <span style="font-size:11px; font-weight:700; color:#0F2137; background:#EAF8FF; padding:6px 9px; border-radius:999px; white-space:nowrap;">
        ${escapeAuthHtml(currentSelixUser.selixId)}
      </span>
      <button type="button" class="btn-outline" id="logoutHeaderBtn" style="padding:7px 10px; font-size:12px; white-space:nowrap;">Sign Out</button>
    `;
    const profBtn = document.getElementById("openMyProfileOrdersHeaderBtn");
    if (profBtn) profBtn.addEventListener("click", openSelixProfileAndOrdersModal);

    const outBtn = document.getElementById("logoutHeaderBtn");
    if (outBtn) outBtn.addEventListener("click", handleLogout);
  } else {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Cart (${totalQty})</a>
      <button type="button" class="btn-outline" id="openMyProfileOrdersGuestBtn" style="padding:7px 11px; font-size:12px; white-space:nowrap;">Profile &amp; Orders</button>
      <button type="button" class="btn-primary" id="openAuthBtn" style="padding:7px 12px; font-size:12px; white-space:nowrap;">Sign In</button>
    `;
    const guestProfBtn = document.getElementById("openMyProfileOrdersGuestBtn");
    if (guestProfBtn) guestProfBtn.addEventListener("click", openSelixProfileAndOrdersModal);

    const openBtn = document.getElementById("openAuthBtn");
    if (openBtn) openBtn.addEventListener("click", () => openAuthModal());
  }
}

auth.onAuthStateChanged(async (user) => {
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
  if (typeof checkAdminAccess === "function") {
    checkAdminAccess(user);
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const openBtn = document.getElementById("openAuthBtn");
  if (openBtn) openBtn.addEventListener("click", () => openAuthModal());
});
