let currentSelixUser = null;
let pendingAuthCallback = null;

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

  const cart = JSON.parse(localStorage.getItem("selix_cart") || "[]");
  const totalQty = cart.reduce((sum, entry) => sum + (Number(entry.qty) || 1), 0);

  if (currentSelixUser) {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline">Cart (<span id="cartCount">${totalQty}</span>)</a>
      <span style="font-size:12px; font-weight:700; color:#0F2137; background:#EAF8FF; padding:6px 10px; border-radius:6px;">
        ${currentSelixUser.selixId} · ${currentSelixUser.name}
      </span>
      <button type="button" class="btn-outline" id="logoutHeaderBtn">Sign Out</button>
    `;
    const outBtn = document.getElementById("logoutHeaderBtn");
    if (outBtn) outBtn.addEventListener("click", handleLogout);
  } else {
    headerArea.innerHTML = `
      <a href="cart.html" class="btn-outline">Cart (<span id="cartCount">${totalQty}</span>)</a>
      <button type="button" class="btn-primary" id="openAuthBtn">Sign In</button>
    `;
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
