(function () {
  const dbRef =
    window.db ||
    (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length
      ? firebase.firestore()
      : null);

  const authRef =
    typeof firebase !== "undefined" && firebase.apps && firebase.apps.length && firebase.auth
      ? firebase.auth()
      : null;

  const CART_STORAGE_KEY = "selix_cart";
  const PROFILE_STORAGE_KEY = "selix_customer_profile";

  function getSavedProfile() {
    try {
      return JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || "null") || {};
    } catch {
      return {};
    }
  }

  function saveLocalProfile(profile) {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile || {}));
    } catch {}
  }

  function getCartItems() {
    try {
      const raw = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function clearCartItems() {
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
    } catch {}
  }

  function formatRs(num) {
    return "Rs. " + (Number(num) || 0).toLocaleString("en-LK");
  }

  function generateOrderId() {
    const now = new Date();
    const ymd =
      now.getFullYear().toString().slice(-2) +
      String(now.getMonth() + 1).padStart(2, "0") +
      String(now.getDate()).padStart(2, "0");
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `SLX-${ymd}-${rand}`;
  }

  async function safeGetUserOrders(userOrProfile) {
    if (!dbRef) return [];
    const results = [];
    const seenIds = new Set();

    const phone = String(userOrProfile?.phone1 || userOrProfile?.phone || "").trim();
    const selixId = String(userOrProfile?.selixId || "").trim();
    const uid = String(userOrProfile?.uid || "").trim();

    const queries = [];
    if (uid) queries.push(dbRef.collection("Orders").where("userId", "==", uid).get());
    if (selixId) queries.push(dbRef.collection("Orders").where("selixId", "==", selixId).get());
    if (phone) queries.push(dbRef.collection("Orders").where("phone1", "==", phone).get());

    if (!queries.length) {
      try {
        const recentSnap = await dbRef.collection("Orders").limit(20).get();
        recentSnap.forEach((doc) => {
          const d = doc.data() || {};
          const key = d.orderId || doc.id;
          if (!seenIds.has(key)) {
            seenIds.add(key);
            results.push({ docId: doc.id, ...d });
          }
        });
      } catch (err) {
        console.warn("Orders fallback read skipped:", err.message || err);
      }
      return results;
    }

    for (const q of queries) {
      try {
        const snap = await q;
        snap.forEach((doc) => {
          const d = doc.data() || {};
          const key = d.orderId || doc.id;
          if (!seenIds.has(key)) {
            seenIds.add(key);
            results.push({ docId: doc.id, ...d });
          }
        });
      } catch (err) {
        console.warn("Order query skipped:", err.message || err);
      }
    }

    return results.sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
  }

  async function syncCustomerAndOrderArchive(orderPayload) {
    if (!dbRef || !orderPayload) return;

    const archOrderId = String(orderPayload.orderId || Date.now());
    try {
      await dbRef
        .collection("OrdersArchive")
        .doc(archOrderId)
        .set({ ...orderPayload, archivedAt: new Date().toISOString() }, { merge: true });
    } catch (err) {
      console.warn("OrdersArchive write warning:", err.message || err);
    }

    const custKey = String(
      orderPayload.selixId || orderPayload.phone1 || orderPayload.customerName || "guest"
    )
      .replace(/[.#$/[\]]/g, "_")
      .trim();

    if (custKey) {
      try {
        await dbRef
          .collection("CustomersArchive")
          .doc(custKey)
          .set(
            {
              customerName: orderPayload.customerName || "Customer",
              selixId: orderPayload.selixId || "",
              phone1: orderPayload.phone1 || "",
              whatsappNo: orderPayload.whatsappNo || "",
              address: orderPayload.address || "",
              lastOrderId: orderPayload.orderId || "",
              lastOrderAt: orderPayload.createdAt || new Date().toISOString()
            },
            { merge: true }
          );
      } catch (err) {
        console.warn("CustomersArchive write warning:", err.message || err);
      }
    }
  }

  async function placeCustomerOrder(customerInput = {}) {
    if (!dbRef) {
      throw new Error("Firestore database is not initialized.");
    }

    const items = getCartItems();
    if (!items.length) {
      throw new Error("Your cart is empty.");
    }

    const saved = getSavedProfile();
    const currentUser = authRef && authRef.currentUser ? authRef.currentUser : null;

    const customerName = String(
      customerInput.customerName || saved.customerName || currentUser?.displayName || ""
    ).trim();
    const phone1 = String(customerInput.phone1 || saved.phone1 || "").trim();
    const whatsappNo = String(customerInput.whatsappNo || saved.whatsappNo || phone1).trim();
    const address = String(customerInput.address || saved.address || "").trim();
    const paymentMethod = String(customerInput.paymentMethod || "Cash On Delivery").trim();

    if (!customerName || !phone1 || !address) {
      throw new Error("Please enter your Name, Phone Number, and Delivery Address.");
    }

    let subtotal = 0;
    let deliveryTotal = 0;

    const normalizedItems = items.map((it) => {
      const qty = Math.max(1, Number(it.qty || it.quantity) || 1);
      const regPrice = Math.max(0, Number(it.regularPrice ?? it.price) || 0);
      const rawOffer = Number(it.offerPrice) || 0;
      const hasOffer = rawOffer > 0 && (regPrice <= 0 || rawOffer < regPrice);
      const unitPrice = hasOffer ? rawOffer : regPrice;
      const itemFee = Boolean(it.freeDelivery) ? 0 : Math.max(0, Number(it.deliveryFee) || 0);

      subtotal += unitPrice * qty;
      deliveryTotal += itemFee * qty;

      return {
        itemId: it.itemId || it.id || "",
        name: it.name || it.title || "Product",
        selectedColor: it.selectedColor || it.color || "",
        regularPrice: regPrice,
        offerPrice: hasOffer ? rawOffer : 0,
        hasOffer,
        price: unitPrice,
        qty,
        deliveryFee: itemFee,
        lineTotal: unitPrice * qty
      };
    });

    const total = subtotal + deliveryTotal;
    const orderId = generateOrderId();
    const createdAt = new Date().toISOString();
    const selixId = saved.selixId || `SLX-C-${String(phone1).slice(-4) || "0001"}`;

    const orderPayload = {
      orderId,
      userId: currentUser ? currentUser.uid : "",
      selixId,
      customerName,
      phone1,
      phone: phone1,
      whatsappNo,
      address,
      paymentMethod,
      items: normalizedItems,
      subtotal,
      deliveryFee: deliveryTotal,
      total,
      totalAmount: total,
      status: "Pending",
      createdAt
    };

    saveLocalProfile({
      customerName,
      phone1,
      whatsappNo,
      address,
      selixId,
      uid: currentUser ? currentUser.uid : ""
    });

    const docRef = await dbRef.collection("Orders").add(orderPayload);
    await syncCustomerAndOrderArchive(orderPayload);
    clearCartItems();

    return { docId: docRef.id, ...orderPayload };
  }

  function renderReceiptHtml(order) {
    const itemsHtml = (order.items || [])
      .map((it) => {
        const colorPart = it.selectedColor ? ` (${it.selectedColor})` : "";
        const oldPricePart =
          it.hasOffer && it.regularPrice > it.price
            ? `<span style="text-decoration:line-through; color:#94a3b8; margin-right:6px;">${formatRs(it.regularPrice)}</span>`
            : "";
        return `
          <div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px dashed #e2e8f0; font-size:0.86rem;">
            <div>
              <strong>${it.name}${colorPart}</strong> x${it.qty}
              <div>${oldPricePart}<span>${formatRs(it.price)} each</span></div>
            </div>
            <strong>${formatRs(it.lineTotal)}</strong>
          </div>
        `;
      })
      .join("");

    return `
      <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:16px; max-width:520px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <strong>SELIX.LK Receipt</strong>
          <span style="font-size:0.82rem; font-weight:700; color:#1d4ed8;">${order.orderId}</span>
        </div>
        <div style="font-size:0.83rem; color:#475569; margin-bottom:10px;">
          <div><strong>Customer:</strong> ${order.customerName}</div>
          <div><strong>Phone:</strong> ${order.phone1}</div>
          <div><strong>Address:</strong> ${order.address}</div>
          <div><strong>Status:</strong> ${order.status || "Pending"}</div>
        </div>
        <div>${itemsHtml}</div>
        <div style="margin-top:10px; font-size:0.86rem;">
          <div style="display:flex; justify-content:space-between;"><span>Subtotal:</span><span>${formatRs(order.subtotal || order.total)}</span></div>
          <div style="display:flex; justify-content:space-between;"><span>Delivery:</span><span>${formatRs(order.deliveryFee || 0)}</span></div>
          <div style="display:flex; justify-content:space-between; font-weight:800; font-size:0.96rem; margin-top:4px; color:#0f172a;">
            <span>Total:</span><span>${formatRs(order.total)}</span>
          </div>
        </div>
      </div>
    `;
  }

  window.SelixAuth = {
    getSavedProfile,
    saveLocalProfile,
    placeCustomerOrder,
    safeGetUserOrders,
    renderReceiptHtml
  };

  // Optional auto-bind if standard buttons/containers exist on the page
  document.addEventListener("DOMContentLoaded", () => {
    const proceedBtn = document.getElementById("proceedToOrderBtn");
    const profileOrdersBtn = document.getElementById("profileAndOrderBtn");
    const outputBox = document.getElementById("authOrderOutput") || document.getElementById("profileOrdersContainer");

    if (proceedBtn) {
      proceedBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        proceedBtn.disabled = true;
        try {
          const nameInput = document.getElementById("checkoutName")?.value;
          const phoneInput = document.getElementById("checkoutPhone")?.value;
          const waInput = document.getElementById("checkoutWhatsapp")?.value;
          const addrInput = document.getElementById("checkoutAddress")?.value;
          const payInput = document.getElementById("checkoutPayment")?.value;

          const created = await placeCustomerOrder({
            customerName: nameInput,
            phone1: phoneInput,
            whatsappNo: waInput,
            address: addrInput,
            paymentMethod: payInput
          });

          if (outputBox) {
            outputBox.innerHTML = renderReceiptHtml(created);
          }
          alert(`Order placed! Order ID: ${created.orderId}`);
        } catch (err) {
          console.error("Proceed to order error:", err);
          alert(err?.message || "Could not place order.");
        } finally {
          proceedBtn.disabled = false;
        }
      });
    }

    if (profileOrdersBtn) {
      profileOrdersBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        try {
          const profile = getSavedProfile();
          const orders = await safeGetUserOrders(profile);
          if (outputBox) {
            if (!orders.length) {
              outputBox.innerHTML = `<p style="font-size:0.88rem; color:#475569;">No orders found for your profile yet.</p>`;
            } else {
              outputBox.innerHTML = orders.map(renderReceiptHtml).join(`<div style="height:10px;"></div>`);
            }
          }
        } catch (err) {
          console.error("Profile & order error:", err);
        }
      });
    }
  });
})();
