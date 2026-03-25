// src/dev/seedAdmin.js
import { auth, db } from "../firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";

export async function seedCurrentUserAsAdmin() {
  const u = auth.currentUser;
  if (!u) return console.warn("No user yet, try again after auth resolves.");

  const ref = doc(db, "users", u.uid);
  const snap = await getDoc(ref);
  if (snap.exists() && snap.data()?.role) {
    console.log("Role already set:", snap.data().role);
    return;
  }
  await setDoc(ref, { role: "admin", displayName: "Local Admin" }, { merge: true });
  console.log("Seeded admin role for UID", u.uid);
}
