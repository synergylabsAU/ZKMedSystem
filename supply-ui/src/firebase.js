// src/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
} from "firebase/auth";
import { getFunctions } from "firebase/functions";

// --- Your Firebase project config ---
const firebaseConfig = {
  apiKey: "AIzaSyCds94AQC-XFm77VrJSnm5iF43DhSYSEWQ",
  authDomain: "supply-ui-e53e3.firebaseapp.com",
  projectId: "supply-ui-e53e3",
  storageBucket: "supply-ui-e53e3.appspot.com",
  messagingSenderId: "1048533111552",
  appId: "1:1048533111552:web:e9c30a2fe97ad15382d9e5",
  measurementId: "G-EGDEW10GWC",
};

// --- Init core SDKs ---
const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
// Keep your region
export const functions = getFunctions(app, "australia-southeast1");

// --- DEV helper: ensure we have an auth user ---
// We wrap in a tiny guard so missing Anonymous provider doesn't crash the UI.
async function ensureSignedIn() {
  try {
    if (!auth.currentUser) {
      // If Anonymous sign-in is disabled in Console, this throws 'auth/operation-not-allowed'
      await signInAnonymously(auth);
    }
  } catch (err) {
    // Never throw — just log. Your UI keeps working.
    console.warn(
      "[auth] Anonymous sign-in failed. Enable it in Firebase Console → Authentication → Sign-in method.\n",
      err?.code || err?.message || err
    );
  }
}

// Kick it off (non-blocking)
ensureSignedIn();

// Optional: handy console log to confirm auth status while developing
onAuthStateChanged(auth, (u) => {
  if (u) {
    console.log("✅ Auth OK. UID:", u.uid);
  } else {
    console.log("❌ Not signed in.");
  }
});
