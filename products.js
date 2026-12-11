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

  function getFilteredAndSortedProducts() {
    const query = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const dropdownCat = categorySelect ? categorySelect.value.toLowerCase() : "all";
    const selectedCat = activeCategory !== "all" ? activeCategory.toLowerCase() : dropdownCat;
    const sortVal = sortSelect ? sortSelect.value : "default";

    let list = allProducts.filter((item) => {
      const title = String(item.name || item.title || "").toLowerCase();
      const category = String(item.category || "").toLowerCase();
      const desc = String(item.description || "").toLowerCase();

      const matchesCat = selectedCat === "all" || category === selectedCat;
      const matchesSearch =
        !query || title.includes(query) || category.includes(query) || desc.includes(query);

      return matchesCat && matchesSearch;
    });

    if (sortVal === "price-asc") {
      list.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (sortVal === "price-desc") {
      list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (sortVal === "name-asc") {
      list.sort((a, b) =>
        String(a.name || a.title || "").localeCompare(String(b.name || b.title || ""))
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
        const name = escapeHtml(item.Name || item.title || "Untitled Item");
        const category = escapeHtml(item.Category || "General");
        const priceNum = Number(item.Price) || 0;
        const imageUrl = escapeHtml(item.Image || item.imageUrl || "assets/logo.png");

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

        const cart = getCart();
        const existing = cart.find((c) => String(c.id) === String(prod.id));
        if (existing) {
          existing.qty = (Number(existing.qty) || 1) + 1;
        } else {
          cart.push({
            id: prod.id,
            name: prod.Name || prod.title || "Untitled Item",
            price: Number(prod.Price) || 0,
            image: prod.Image || prod.imageUrl || "assets/logo.png",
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
      const snapshot = await db.collection("Products").get();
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
