// src/components/RoleManager.jsx
import React, { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  query,
  where,
  doc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../firebase";

export default function RoleManager({ contract, account, setToast }) {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState("");

  // Normalize roles from type/desiredRoles
  const buildRoles = (org) => {
    const type = String(org.type || "").toLowerCase();
    const desired = Array.isArray(org.desiredRoles) ? org.desiredRoles : [];
    const wants = new Set(desired.map((x) => String(x).toLowerCase()));
    return {
      M: type === "manufacturer" || wants.has("manufacturer"),
      W: type === "wholesaler" || wants.has("wholesaler"),
      P: type === "pharmacy" || wants.has("pharmacy"),
      G: type === "regulator" || wants.has("regulator"),
    };
  };

  // Live subscription: only pending orgs (no orderBy → no index needed)
  useEffect(() => {
    setLoading(true);
    setErrMsg("");
    let unsub;

    try {
      const q = query(collection(db, "orgs"), where("status", "==", "pending"));
      unsub = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => {
            const data = d.data() || {};
            return {
              id: d.id,
              name: data.name || data.companyName || "(unnamed)",
              type: data.type || "",
              email: data.email || data.contactEmail || "",
              wallet: data.wallet || data.primaryWallet || "",
              desiredRoles: data.desiredRoles || [],
              createdAt: data.createdAt,
              raw: data,
            };
          });
          setPending(rows);
          setLoading(false);
        },
        (err) => {
          console.error("onSnapshot error:", err);
          setErrMsg(err.message || "Failed to load pending orgs.");
          setLoading(false);
        }
      );
    } catch (e) {
      console.error(e);
      setErrMsg(e.message || "Failed to initialize query.");
      setLoading(false);
    }

    return () => unsub && unsub();
  }, []);

  function ensureActorWallet() {
    const addr = (account || "").toLowerCase();
    if (!addr || !addr.startsWith("0x") || addr.length !== 42) {
      setToast?.({ type: "err", msg: "Connect an Ethereum wallet to continue." });
      throw new Error("No/invalid wallet connected");
    }
    return addr;
  }

  async function approveOrg(org) {
    try {
      const actorWallet = ensureActorWallet();
      setToast?.({ type: "ok", msg: `Approving ${org.name}…` });

      // Call Firebase Function (admin wallet allowlist enforced server-side)
      const approve = httpsCallable(functions, "approveOrg");
      const rolesForFn = buildRoles(org);
      await approve({
        orgId: org.id,
        email: org.email,
        wallet: org.wallet,
        name: org.name,
        roles: rolesForFn,
        actorWallet,
      });

      // Optimistic local mirror (server also writes)
      await setDoc(
        doc(db, "orgs", org.id),
        {
          status: "approved",
          approvedAt: serverTimestamp(),
          approvedBy: actorWallet,
        },
        { merge: true }
      );

      setToast?.({ type: "ok", msg: `Approved ${org.name}` });
    } catch (err) {
      console.error(err);
      setToast?.({
        type: "err",
        msg: err?.message || "Approval failed",
      });
    }
  }

  async function rejectOrg(org) {
    try {
      const actorWallet = ensureActorWallet();

      // Reject via function so the same admin-wallet rule applies
      const reject = httpsCallable(functions, "rejectOrg");
      await reject({ orgId: org.id, actorWallet });

      // Optimistic local mirror (server also writes)
      await setDoc(
        doc(db, "orgs", org.id),
        {
          status: "rejected",
          approvedAt: serverTimestamp(),
          approvedBy: actorWallet,
        },
        { merge: true }
      );

      setToast?.({ type: "ok", msg: `Rejected ${org.name}` });
    } catch (err) {
      console.error(err);
      setToast?.({
        type: "err",
        msg: err?.message || "Reject failed",
      });
    }
  }

  // ---------- UI ----------
  if (loading) {
    return (
      <div className="card">
        <h2>Pending Organizations</h2>
        <p className="muted">Loading…</p>
      </div>
    );
  }

  if (errMsg) {
    return (
      <div className="card">
        <h2>Pending Organizations</h2>
        <div className="toast toast-err">Error: {errMsg}</div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Pending Organizations</h2>

      {!pending.length ? (
        <p className="muted">No pending orgs.</p>
      ) : (
        <table className="table" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Name</th>
              <th style={{ textAlign: "left" }}>Type</th>
              <th style={{ textAlign: "left" }}>Email</th>
              <th style={{ textAlign: "left" }}>Wallet</th>
              <th style={{ textAlign: "left" }}>Requested</th>
              <th style={{ textAlign: "left" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {pending.map((org) => {
              const roles = buildRoles(org);
              const requested =
                org.desiredRoles?.length
                  ? org.desiredRoles.join(", ")
                  : Object.entries(roles)
                      .filter(([, v]) => v)
                      .map(([k]) => k)
                      .join(", ");

              return (
                <tr key={org.id}>
                  <td>{org.name}</td>
                  <td>{org.type || "—"}</td>
                  <td>{org.email}</td>
                  <td><code>{org.wallet}</code></td>
                  <td>{requested || "—"}</td>
                  <td style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => approveOrg(org)}>Approve</button>
                    <button className="btn-muted" onClick={() => rejectOrg(org)}>
                      Reject
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
