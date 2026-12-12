document.addEventListener("DOMContentLoaded", () => {
  const productsGrid = document.getElementById("productsGrid");
  const statusMsg = document.getElementById("statusMsg");
  const searchInput = document.getElementById("searchInput");
  const categorySelect = document.getElementById("categorySelect");
  const categoryPills = document.querySelectorAll("#categoryPills .cat-pill");
  const sortSelect = document.getElementById("sortSelect");

  if (!productsGrid || typeof firebase === "undefined" || !firebase.firestore) {
    return;
  }

  const db = firebase.firestore();
  let allProducts = [];
  let activeCategory = "all";

  function getCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem("selix_cart") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem("selix_cart", JSON.stringify(cart));
    updateCartBadge();
  }

  function updateCartBadge() {
    const badge = document.getElementById("cartCount");
    if (!badge) return;
    const totalQty = getCart().reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    badge.textContent = totalQty;
  }

  function formatPrice(val) {
    const num = Number(val) || 0;
    return "Rs. " + num.toLocaleString("en-LK");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getProductDeliveryInfo(item) {
    const rawFee = Number(item.deliveryFee ?? item.DeliveryFee ?? 0) || 0;
    const explicitFree = Boolean(item.freeDelivery ?? item.FreeDelivery ?? false);
    const isFree = explicitFree || rawFee <= 0;
    const deliveryFee = isFree ? 0 : Math.max(0, rawFee);

    return {
      freeDelivery: isFree,
      deliveryFee,
      label: isFree ? "Free Delivery" : `Delivery: ${formatPrice(deliveryFee)}`
    };
  }

  function getFilteredAndSortedProducts() {
    const query = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const dropdownCat = categorySelect ? categorySelect.value.toLowerCase() : "all";
    const selectedCat = activeCategory !== "all" ? activeCategory.toLowerCase() : dropdownCat;
    const sortVal = sortSelect ? sortSelect.value : "default";

    let list = allProducts.filter((item) => {
      const title = String(item.title || item.name || item.Name || "").toLowerCase();
      const category = String(item.category || item.Category || "").toLowerCase();
      const desc = String(item.description || item.Description || "").toLowerCase();

      const matchesCat = selectedCat === "all" || category === selectedCat;
      const matchesSearch =
        !query || title.includes(query) || category.includes(query) || desc.includes(query);

      return matchesCat && matchesSearch;
    });

    if (sortVal === "price-asc") {
      list.sort(
        (a, b) => (Number(a.price ?? a.Price) || 0) - (Number(b.price ?? b.Price) || 0)
      );
    } else if (sortVal === "price-desc") {
      list.sort(
        (a, b) => (Number(b.price ?? b.Price) || 0) - (Number(a.price ?? a.Price) || 0)
      );
    } else if (sortVal === "name-asc") {
      list.sort((a, b) =>
        String(a.title || a.name || a.Name || "").localeCompare(
          String(b.title || b.name || b.Name || "")
        )
      );
    }

    return list;
  }

  function renderProducts() {
    const list = getFilteredAndSortedProducts();

    if (statusMsg) {
      statusMsg.textContent =
        list.length === 0 ? "No items found." : `Showing ${list.length} item(s)`;
    }

    if (list.length === 0) {
      productsGrid.innerHTML =
        '<p style="grid-column: 1 / -1; padding: 24px; text-align: center; color: #475569;">No products match your search or filter.</p>';
      return;
    }

    productsGrid.innerHTML = list
      .map((item) => {
        const id = encodeURIComponent(item.id);
        const name = escapeHtml(item.title || item.name || item.Name || "Untitled Item");
        const category = escapeHtml(item.category || item.Category || "General");
        const priceNum = Number(item.price ?? item.Price) || 0;
        const imageUrl = escapeHtml(
          item.image || item.Image || item.imageUrl || "assets/logo.png"
        );
        const deliv = getProductDeliveryInfo(item);
        const deliveryBadgeStyle = deliv.freeDelivery
          ? "display:inline-block; margin-top:6px; font-size:12px; font-weight:700; color:#15803d; background:#dcfce7; padding:3px 8px; border-radius:999px;"
          : "display:inline-block; margin-top:6px; font-size:12px; font-weight:600; color:#334155; background:#f1f5f9; padding:3px 8px; border-radius:999px;";

        return `
          <article class="product-card" data-id="${escapeHtml(item.id)}">
            <a href="product.html?id=${id}">
              <img src="${imageUrl}" alt="${name}" class="product-thumb" loading="lazy" />
            </a>
            <div class="product-body">
              <span class="product-cat">${category}</span>
              <a href="product.html?id=${id}" style="text-decoration:none;">
                <h3 class="product-title">${name}</h3>
              </a>
              <div class="product-price">${formatPrice(priceNum)}</div>
              <div style="${deliveryBadgeStyle}">${escapeHtml(deliv.label)}</div>
            </div>
            <div class="product-actions">
              <button type="button" class="btn-primary-sm add-cart-btn" data-id="${escapeHtml(item.id)}">Add to Cart</button>
              <a href="product.html?id=${id}" class="btn-outline-sm">View</a>
            </div>
          </article>
        `;
      })
      .join("");

    productsGrid.querySelectorAll(".add-cart-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prodId = btn.getAttribute("data-id");
        const prod = allProducts.find((p) => String(p.id) === String(prodId));
        if (!prod) return;

        const prodName = prod.title || prod.name || prod.Name || "Untitled Item";
        const prodPrice = Number(prod.price ?? prod.Price) || 0;
        const prodImg = prod.image || prod.Image || prod.imageUrl || "assets/logo.png";
        const deliv = getProductDeliveryInfo(prod);

        const cart = getCart();
        const existing = cart.find((c) => String(c.id) === String(prod.id));
        if (existing) {
          existing.qty = (Number(existing.qty) || 1) + 1;
          existing.freeDelivery = deliv.freeDelivery;
          existing.deliveryFee = deliv.deliveryFee;
        } else {
          cart.push({
            id: prod.id,
            name: prodName,
            price: prodPrice,
            image: prodImg,
            freeDelivery: deliv.freeDelivery,
            deliveryFee: deliv.deliveryFee,
            qty: 1
          });
        }
        saveCart(cart);
        btn.textContent = "Added!";
        setTimeout(() => {
          btn.textContent = "Add to Cart";
        }, 900);
      });
    });
  }

  async function loadProducts() {
    if (statusMsg) statusMsg.textContent = "Loading items...";
    try {
      let snapshot = await db.collection("products").get();
      if (snapshot.empty) {
        snapshot = await db.collection("Products").get();
      }
      allProducts = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      renderProducts();
      updateCartBadge();
    } catch (err) {
      console.error("Failed to load products:", err);
      if (statusMsg) statusMsg.textContent = "Failed to load items.";
      productsGrid.innerHTML =
        '<p style="grid-column: 1 / -1; padding: 24px; text-align: center; color: #dc2626;">Could not load products from Firestore.</p>';
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", renderProducts);
  }

  if (categorySelect) {
    categorySelect.addEventListener("change", () => {
      activeCategory = categorySelect.value;
      categoryPills.forEach((pill) => {
        pill.classList.toggle("active", pill.dataset.category === activeCategory);
      });
      renderProducts();
    });
  }

  categoryPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      activeCategory = pill.dataset.category || "all";
      categoryPills.forEach((p) => p.classList.toggle("active", p === pill));
      if (categorySelect) categorySelect.value = activeCategory;
      renderProducts();
    });
  });

  if (sortSelect) {
    sortSelect.addEventListener("change", renderProducts);
  }

  updateCartBadge();
  loadProducts();
});
