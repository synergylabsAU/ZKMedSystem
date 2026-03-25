// src/components/auth/LoginPage.jsx
import React, { useState } from "react";
import { ethers } from "ethers";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase";
import "./signup.css"; // reuse styles

export default function LoginPage({ onLoggedIn, onSwitchToSignup }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");

  // 🔹 Username + Password login
  async function handleLoginPass() {
    try {
      if (!username || !password) {
        return setStatus("❌ Enter username and password");
      }

      const snap = await getDocs(
        query(
          collection(db, "users"),
          where("username", "==", username),
          where("password", "==", password) // ⚠️ hash in production
        )
      );

      if (snap.empty) {
        return setStatus("❌ Invalid username or password");
      }

      const user = snap.docs[0].data();

      // Load org info for this wallet
      let enrichedUser = { ...user };
      if (user.wallet) {
        const orgSnap = await getDoc(doc(db, "orgs", user.wallet));
        if (orgSnap.exists()) {
          const orgData = orgSnap.data();
          enrichedUser = {
            ...enrichedUser,
            type: orgData.type || "",
            desiredRoles: orgData.desiredRoles || [],
          };
        }
      }

      setStatus(`✅ Welcome ${user.username}`);
      onLoggedIn?.(enrichedUser, "username");
    } catch (err) {
      setStatus(`❌ ${err.message}`);
    }
  }

  // 🔹 MetaMask login
  async function handleLoginWallet() {
    try {
      if (!window.ethereum) return setStatus("MetaMask not found");
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const addr = await signer.getAddress();
      setStatus(`✅ Logged in via MetaMask: ${addr}`);
      onLoggedIn?.({ wallet: addr }, "wallet");
    } catch (e) {
      setStatus(`❌ ${e.message}`);
    }
  }

  return (
    <form className="auth-card" onSubmit={(e) => e.preventDefault()}>
      <h2>Login</h2>

      <div className="form-group">
        <label>Username</label>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Enter username"
        />
      </div>

      <div className="form-group">
        <label>Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter password"
        />
      </div>

      <div className="btn-row">
  <button type="button" onClick={handleLoginPass}>
    Login
  </button>

  <button type="button" onClick={handleLoginWallet} className="metamask-btn">
   
    Login with MetaMask
  </button>
</div>


      {status && (
        <div
          className={`toast ${
            status.startsWith("✅") ? "toast-ok" : "toast-err"
          }`}
        >
          {status}
        </div>
      )}

      
    </form>
  );
}
