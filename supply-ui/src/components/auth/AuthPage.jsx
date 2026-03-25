import React, { useMemo, useState } from "react";
import { ethers } from "ethers";
import { useAuth } from "../../context/AuthContext";
import { makeSalt, commitmentFrom, makeChallenge, buildProof, verifyProofLocal } from "../../helpers/zk";

const KEY_USERS = "acth_users_v1";
function readUsers() { try { return JSON.parse(localStorage.getItem(KEY_USERS)||"[]"); } catch { return []; } }
function writeUsers(rows) { localStorage.setItem(KEY_USERS, JSON.stringify(rows)); }
function upsertUser(address, commitment) {
  const rows = readUsers();
  const i = rows.findIndex(r => r.address?.toLowerCase() === address?.toLowerCase());
  if (i >= 0) rows[i] = { ...rows[i], address, commitment };
  else rows.push({ address, commitment, role: "pending" });
  writeUsers(rows);
}
function getUser(address) {
  return readUsers().find(r => r.address?.toLowerCase() === address?.toLowerCase());
}

export default function AuthPage({ onAuthed }) {
  const { address, connectWallet } = useAuth();
  const [tab, setTab] = useState("signup");
  const [secret, setSecret] = useState("");
  const [salt, setSalt] = useState("");
  const [status, setStatus] = useState("");
  const [proof, setProof] = useState(null);

  const commitment = useMemo(() => commitmentFrom(secret, salt), [secret, salt]);

  async function handleSignup() {
    if (!address) await connectWallet();
    if (!secret) return setStatus("Enter a secret");
    if (!salt) setSalt(makeSalt(16));
    upsertUser(address, commitment);
    setStatus("✅ Signed up. Save your SALT securely!");
  }

  async function handleLogin() {
    if (!address) await connectWallet();
    if (!secret || !salt) return setStatus("Enter secret + salt");
    const user = getUser(address);
    if (!user) return setStatus("No account found. Please sign up.");
    if (commitment !== user.commitment) return setStatus("❌ Invalid secret/salt.");
    setStatus("✅ Login success");
    localStorage.setItem("acth_authed", "1");
    onAuthed?.({ address, commitment, user });
  }

  async function generateProof() {
    if (!address) await connectWallet();
    const user = getUser(address);
    if (!user) return setStatus("Sign up first");
    const challenge = makeChallenge();
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const signature = await signer.signMessage(challenge);
    const p = buildProof({ address, commitment: user.commitment, challenge, signature });
    setProof(p);
    setStatus("🧪 Proof generated");
  }

  async function verifyProof() {
    if (!proof) return setStatus("Generate proof first");
    const ok = verifyProofLocal(proof);
    if (!ok) return setStatus("❌ Invalid proof structure");
    const recovered = ethers.verifyMessage(proof.challenge, proof.signature);
    if (recovered.toLowerCase() !== proof.address.toLowerCase())
      return setStatus("❌ Signature mismatch");
    setStatus("✅ Proof verified (demo)");
  }

  return (
    <div className="card" style={{ maxWidth: 560, margin: "24px auto" }}>
      <h2>ACT Health Login / Signup</h2>

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button className={`tab ${tab === "signup" ? "tab--active" : ""}`} onClick={() => setTab("signup")}>Sign Up</button>
        <button className={`tab ${tab === "login" ? "tab--active" : ""}`} onClick={() => setTab("login")}>Login</button>
      </div>

      <div style={{ fontSize: 12, marginBottom: 6 }}>
        Connected wallet: {address ? <b>{address}</b> : <i>Not connected</i>}
      </div>
      {!address && <button onClick={connectWallet} className="btn">Connect Wallet</button>}

      <label className="label">Private ID (NDIS number, etc)</label>
      <input className="input" type="password" value={secret} onChange={e => setSecret(e.target.value)} />

      <label className="label" style={{ marginTop: 8 }}>Salt</label>
      <input className="input" value={salt} onChange={e => setSalt(e.target.value)} placeholder="0x..." />

      <div style={{ marginTop: 12, fontSize: 12 }}>
        Commitment: {commitment || "—"}
      </div>

      {tab === "signup" ? (
        <button className="btn primary" style={{ marginTop: 12 }} onClick={handleSignup}>Sign Up</button>
      ) : (
        <button className="btn primary" style={{ marginTop: 12 }} onClick={handleLogin}>Login</button>
      )}

      <hr style={{ margin: "16px 0" }} />

      <button className="btn" onClick={generateProof}>Generate Proof</button>
      <button className="btn" onClick={verifyProof}>Verify Proof</button>

      {proof && <pre style={{ marginTop: 12, fontSize: 12 }}>{JSON.stringify(proof, null, 2)}</pre>}
      <div style={{ marginTop: 10 }}>{status}</div>
    </div>
  );
}
