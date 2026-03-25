// src/components/auth/SignupPage.jsx
import React, { useState } from "react";
import { setDoc, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase";
import "./signup.css";

const ROLE_OPTIONS = [
  { key: "manufacturer", label: "Manufacturer" },
  { key: "wholesaler", label: "Wholesaler" },
  { key: "pharmacy", label: "Pharmacy" },
  { key: "regulator", label: "Regulator (ACT Health)" },
];

export default function SignupPage({ onSubmitted, onSwitchToLogin }) {
  const [form, setForm] = useState({
    name: "",
    type: "",
    abnOrLicense: "",
    contactName: "",
    contactEmail: "",
    primaryWallet: "",
  });
  const [desiredRoles, setDesiredRoles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  function toggleRole(role) {
    setDesiredRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  }

  async function submit(e) {
    e.preventDefault();
    if (!form.name || !form.type || !form.contactEmail || !form.primaryWallet) {
      setToast({ type: "err", msg: "Please fill all required fields" });
      return;
    }
    setBusy(true);
    try {
      await setDoc(doc(db, "orgs", form.primaryWallet), {
        ...form,
        desiredRoles,
        status: "pending",
        createdAt: serverTimestamp(),
      });

      setToast({ type: "ok", msg: "✅ Submitted. Await ACT Health approval." });
      onSubmitted?.();
      setForm({
        name: "",
        type: "",
        abnOrLicense: "",
        contactName: "",
        contactEmail: "",
        primaryWallet: "",
      });
      setDesiredRoles([]);
    } catch (err) {
      setToast({ type: "err", msg: err.message });
    }
    setBusy(false);
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Company Signup</h2>

      <div className="form-grid">
        <div className="form-group">
          <label>Company Name*</label>
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>

        <div className="form-group">
          <label>Type*</label>
          <select
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
          >
            <option value="">Select...</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label>ABN / License ID</label>
          <input
            value={form.abnOrLicense}
            onChange={(e) =>
              setForm({ ...form, abnOrLicense: e.target.value })
            }
          />
        </div>

        <div className="form-group">
          <label>Primary Wallet*</label>
          <input
            value={form.primaryWallet}
            onChange={(e) =>
              setForm({ ...form, primaryWallet: e.target.value })
            }
            placeholder="0x..."
          />
        </div>

        <div className="form-group">
          <label>Contact Name</label>
          <input
            value={form.contactName}
            onChange={(e) =>
              setForm({ ...form, contactName: e.target.value })
            }
          />
        </div>

        <div className="form-group">
          <label>Contact Email*</label>
          <input
            type="email"
            value={form.contactEmail}
            onChange={(e) =>
              setForm({ ...form, contactEmail: e.target.value })
            }
          />
        </div>
      </div>

      <div className="roles-box">
        <h4>Request Additional Roles</h4>
        <div className="roles-grid">
          {ROLE_OPTIONS.map((r) => (
            <label key={r.key}>
              <input
                type="checkbox"
                checked={desiredRoles.includes(r.key)}
                onChange={() => toggleRole(r.key)}
              />
              {r.label}
            </label>
          ))}
        </div>
      </div>

      <div className="btn-row">
        <button disabled={busy} type="submit">
          {busy ? "Submitting..." : "Submit"}
        </button>
        <button type="button" onClick={onSwitchToLogin}>
          Back to Login
        </button>
      </div>

      {toast && (
        <div
          className={`toast ${toast.type === "ok" ? "toast-ok" : "toast-err"}`}
        >
          {toast.msg}
        </div>
      )}
    </form>
  );
}
