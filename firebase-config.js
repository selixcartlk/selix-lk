<script type="module">
  // Import the functions you need from the SDKs you need
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
  // TODO: Add SDKs for Firebase products that you want to use
  // https://firebase.google.com/docs/web/setup#available-libraries

  // Your web app's Firebase configuration
  const firebaseConfig = {
    apiKey: "AIzaSyBQnaTMWN16RX2st-0B28dywp7HBthNpUQ",
    authDomain: "selix-lk.firebaseapp.com",
    projectId: "selix-lk",
    storageBucket: "selix-lk.firebasestorage.app",
    messagingSenderId: "881633014899",
    appId: "1:881633014899:web:37c86afcdf970fa897e606"
  };

  // Initialize Firebase
  const app = initializeApp(firebaseConfig);
</script>
/* Filter & Sort Bar */
.filter-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  background: var(--bg-soft);
  padding: 12px 16px;
  border-radius: 10px;
  border: 1px solid var(--border-light);
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.filter-bar select, .filter-bar input {
  padding: 7px 10px;
  border: 1px solid var(--border-light);
  border-radius: 6px;
  background: var(--bg-white);
  color: var(--text-dark);
  font-size: 13px;
}

/* Products Grid */
.products-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 16px;
}

.product-card {
  background: var(--bg-white);
  border: 1px solid var(--border-light);
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
  cursor: pointer;
}

.product-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 20px rgba(15, 33, 55, 0.08);
  border-color: var(--cyan);
}

.product-thumb {
  width: 100%;
  height: 170px;
  object-fit: cover;
  background: var(--bg-soft);
}

.product-body {
  padding: 12px;
}

.product-cat {
  font-size: 11px;
  color: var(--cyan);
  font-weight: 700;
  text-transform: uppercase;
}

.product-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-dark);
  margin: 4px 0 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.product-price {
  font-size: 16px;
  font-weight: 700;
  color: var(--orange);
}

/* Footer */
.site-footer {
  margin-top: 48px;
  background: var(--navy);
  color: #DCE6F1;
  padding: 24px 0;
  text-align: center;
  font-size: 13px;
}

/* Responsive */
@media (max-width: 640px) {
  .slide-content h1 {
    font-size: 21px;
  }
  .products-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }
  .product-thumb {
    height: 135px;
  }
}