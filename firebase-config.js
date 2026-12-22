const firebaseConfig = {
  apiKey: "AIzaSyBQnaTMWN16RX2st-0B28dywp7HBthNpUQ",
  authDomain: "selix-lk.firebaseapp.com",
  projectId: "selix-lk",
  storageBucket: "selix-lk.firebasestorage.app",
  messagingSenderId: "881633014899",
  appId: "1:881633014899:web:37c86afcdf970fa897e606"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();
window.auth = auth;
window.db = db;
