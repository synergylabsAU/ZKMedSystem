// src/components/regulator/RegulatorConsole.jsx
import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../firebase";
import Auditor from "../Auditor";
import proof from "../../zk/proof.json";
import pubSignals from "../../zk/public.json";
import { ethers } from "ethers";
import { keccak256, toUtf8Bytes } from "ethers";


/**
 * RegulatorConsole
 *
 * This console is intended for ACT Health (regulator) to:
 *  - Review and approve/reject pending organizations
 *  - Grant/Revoke on-chain roles for approved orgs
 *  - Create or reset username/password credentials for org users
 *  - Recall batches on-chain
 *  - View audit logs
 *  - Browse an approved org directory and manage a selected org
 *
 * UX requirements:
 *  - Viewing data is allowed without a connected wallet (username-mode read-only).
 *  - Any state-changing action (approve/reject, role changes, recall, save creds)
 *    requires a connected MetaMask wallet AND that wallet must match the
 *    regulator's registered wallet (orgWallet prop).
 *
 * Data model notes:
 *  - "orgs" collection: org applications (doc id == primaryWallet recommended; this UI
 *    will also support random IDs as long as it contains .primaryWallet)
 *  - "users" collection: per-wallet user credential documents keyed by wallet.
 *    For username/password login to infer roles without extra fetches, we store:
 *      - username, password (hash in prod), wallet, orgName
 *      - type, desiredRoles  <-- critical for derived role detection on username login
 *
 * Smart contract methods (assumed by UI):
 *  - setManufacturer(address wallet, bool isEnabled)
 *  - setWholesaler(address wallet, bool isEnabled)
 *  - setPharmacy(address wallet, bool isEnabled)
 *  - setRegulator(address wallet, bool isEnabled)
 *  - nextId() -> next batch id (count+1)
 *  - getBatch(id) -> { serial, name, batchNo, expiry, status, currentOwner, ... }
 *  - recallBatch(id, note)
 *
 * Props:
 *  - contract: ethers Contract instance (may be null if not connected)
 *  - account: currently connected MetaMask wallet address (string, may be empty)
 *  - setToast: fn({type:"ok"|"err", msg:string}) to show toasts
 *  - orgWallet: regulator's registered wallet (from login/Firestore)
 */

export default function RegulatorConsole({
  contract,
  account, // connected MetaMask wallet (may be empty in read-only viewing)
  setToast,
  orgWallet,
}) {
  // ────────────────────────────────────────────────────────────────────────────
  // State
  // ────────────────────────────────────────────────────────────────────────────
  const [pending, setPending] = useState([]); // pending org applications
  const [approved, setApproved] = useState([]); // approved orgs
  const [batches, setBatches] = useState([]); // on-chain batches for recall/audit
  const [activeTab, setActiveTab] = useState("pending"); // UI tab key
  const [recallNotes, setRecallNotes] = useState({}); // { [batchId]: noteString }
  const [manualRole, setManualRole] = useState("manufacturer"); // dropdown role selector
  const [newUser, setNewUser] = useState({ username: "", password: "" }); // creds for selected org
  const [search, setSearch] = useState(""); // directory search filter
  const [selectedOrg, setSelectedOrg] = useState(null); // org row currently selected
  const [busy, setBusy] = useState(false); // simple network/action lock
  const [issues, setIssues] = useState([]); // reported issues

  // ────────────────────────────────────────────────────────────────────────────
  // Wallet guard & helpers
  // ────────────────────────────────────────────────────────────────────────────
  // Wrong wallet if account is connected and orgWallet is present but differs
  const wrongWallet =
    !!account && !!orgWallet && account.toLowerCase() !== orgWallet.toLowerCase();

  // Needs wallet if no account, or no orgWallet configured, or wrong wallet
  const needsWallet = !account || !orgWallet || wrongWallet;

  /**
   * ensureWalletMatch
   * - returns true if wallet is connected and matches orgWallet
   * - otherwise shows a toast and returns false
   */
  function ensureWalletMatch() {
    if (!account) {
      setToast?.({ type: "err", msg: "❌ Connect a wallet first." });
      return false;
    }
    if (!orgWallet) {
      setToast?.({
        type: "err",
        msg: "❌ No registered wallet found for this regulator. Please set orgWallet.",
      });
      return false;
    }
    if (wrongWallet) {
      setToast?.({
        type: "err",
        msg: `❌ Wrong wallet connected. Please connect: ${orgWallet}`,
      });
      return false;
    }
    return true;
  }

  /**
   * WalletBanner
   * - top-of-console banner that communicates wallet requirements and the
   *   current state (viewing-only, missing wallet, or wrong wallet)
   */
  const WalletBanner = useMemo(() => {
    if (!orgWallet && !account) {
      return (
        <div className="note" style={{ marginBottom: 8 }}>
          ℹ️ Viewing mode. Connect the regulator’s registered wallet to perform actions.
        </div>
      );
    }
    if (!account && orgWallet) {
      return (
        <div className="note" style={{ marginBottom: 8 }}>
          ⚠️ Connect MetaMask wallet <strong>{orgWallet}</strong> to manage
          organizations, roles and recalls.
        </div>
      );
    }
    if (wrongWallet) {
      return (
        <div className="toast toast-err" style={{ marginBottom: 8 }}>
          ❌ Wrong wallet connected (<code>{account}</code>). Please switch to{" "}
          <strong>{orgWallet}</strong> to perform actions.
        </div>
      );
    }
    return null;
  }, [account, orgWallet, wrongWallet]);

  /**
   * ActionButton
   * - Small helper component to standardize buttons and tooltips for disabled
   *   states (especially for wallet-gated actions).
   */
  function ActionButton({
    children,
    onClick,
    className = "btn",
    danger,
    primary,
    secondary,
    disabled,
    title,
    style,
  }) {
    const cls =
      className +
      (primary ? " primary" : "") +
      (secondary ? " secondary" : "") +
      (danger ? " danger" : "");
    return (
      <button
        className={cls}
        onClick={onClick}
        disabled={disabled}
        title={title}
        style={style}
      >
        {children}
      </button>
    );
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Data loaders
  // ────────────────────────────────────────────────────────────────────────────

  /**
   * loadPending
   * - fetch orgs with status == "pending"
   */
  async function loadPending() {
    try {
      const snap = await getDocs(
        query(collection(db, "orgs"), where("status", "==", "pending"))
      );
      setPending(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error("Failed to load pending orgs:", err);
    }
  }

  /**
   * loadApproved
   * - fetch orgs with status == "approved"
   */
  async function loadApproved() {
    try {
      const snap = await getDocs(
        query(collection(db, "orgs"), where("status", "==", "approved"))
      );
      setApproved(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error("Failed to load approved orgs:", err);
    }
  }

  /**
   * loadBatches
   * - pulls batches from the connected contract for recall/audit views
   */
  async function loadBatches() {
    if (!contract) return;
    try {
      const total = await contract.nextId();
      const count = Math.max(0, Number(total) - 1);
      const fresh = [];
      for (let i = 1; i <= count; i++) {
        try {
          const b = await contract.getBatch(i);
          fresh.push({
            id: i,
            serial: b.serial,
            name: b.name,
            batchNo: b.batchNo,
            expiry: new Date(Number(b.expiry) * 1000).toLocaleDateString(),
            status: b.status?.toString?.() ?? String(b.status),
            owner: b.currentOwner,
          });
        } catch (inner) {
          // Keep going, some indices may be invalid depending on chain state.
        }
      }
      setBatches(fresh);
    } catch (err) {
      console.error("Failed to load batches:", err);
    }
  }

  useEffect(() => {
  if (!contract) return;

  function handleRecalled(batchId, reasonHash, timestamp, actionHash) {
    console.log("📢 Recall event:", batchId.toString(), reasonHash);
    setToast?.({
      type: "ok",
      msg: `⚠️ Batch #${batchId.toString()} recalled (live)`,
    });
    loadBatches(); // refresh table
  }

  contract.on("BatchRecalledZK", handleRecalled);
  contract.on("BatchRecalled", handleRecalled);

  return () => {
    contract.removeAllListeners("BatchRecalledZK");
    contract.removeAllListeners("BatchRecalled");
  };
}, [contract]);




async function resolveIssue(id, escalate) {
  try {
    if (!ensureWalletMatch()) return;
    if (!contract) throw new Error("Contract not connected");
    setBusy(true);

    const tx = await contract.resolveIssue(id, escalate);
    await tx.wait();

    setToast?.({
      type: "ok",
      msg: escalate
        ? `⚠️ Issue ${id} escalated into Recall`
        : `✅ Issue ${id} dismissed`,
    });

    loadIssues();
    if (escalate) loadBatches();
  } catch (err) {
    setToast?.({ type: "err", msg: err.message || "Failed to resolve issue" });
  } finally {
    setBusy(false);
  }
}





  // Initial + contract-change load
  useEffect(() => {
    loadPending();
    loadApproved();
    loadBatches();
    
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract]);

  // ────────────────────────────────────────────────────────────────────────────
  // Utilities
  // ────────────────────────────────────────────────────────────────────────────

  /**
   * genCreds
   * - Generates simple random credentials (demo only; hash passwords for prod)
   */
  function genCreds(org) {
    const base = (org.name || "org").replace(/\s+/g, "").toLowerCase();
    const randUser = base + Math.floor(Math.random() * 1000);
    const randPass = Math.random().toString(36).slice(-8);
    return { username: randUser, password: randPass };
  }

  /**
   * syncUserRolesForWallet
   * - Ensures the "users" document for a wallet has type + desiredRoles,
   *   typically used after role changes or approval.
   */
  async function syncUserRolesForWallet(wallet, orgData) {
    if (!wallet) return;
    try {
      const userRef = doc(db, "users", wallet);
      const snap = await getDoc(userRef);
      const base = {
        wallet,
        orgName: orgData?.name || "",
        type: orgData?.type || "",
        desiredRoles: orgData?.desiredRoles || [],
      };
      if (snap.exists()) {
        const existing = snap.data() || {};
        await setDoc(
          userRef,
          {
            ...existing,
            ...base,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        // Create minimal user with roles (no username/pass yet)
        await setDoc(userRef, {
          ...base,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error("Failed to sync user roles:", err);
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Actions (wallet-gated)
  // ────────────────────────────────────────────────────────────────────────────

  /**
   * approveOrg
   * - Grants on-chain roles
   * - Creates credentials in "users" with type+desiredRoles mirrored from org
   * - Marks org status "approved"
   */
  async function approveOrg(org) {
    try {
      if (!ensureWalletMatch()) return;
      if (!contract) throw new Error("Contract not connected");
      setBusy(true);

      // On-chain role grants (idempotent)
      if (org.type === "manufacturer" || org.desiredRoles?.includes("manufacturer")) {
        await (await contract.setManufacturer(org.primaryWallet, true)).wait();
      }
      if (org.type === "wholesaler" || org.desiredRoles?.includes("wholesaler")) {
        await (await contract.setWholesaler(org.primaryWallet, true)).wait();
      }
      if (org.type === "pharmacy" || org.desiredRoles?.includes("pharmacy")) {
        await (await contract.setPharmacy(org.primaryWallet, true)).wait();
      }
      if (org.type === "regulator" || org.desiredRoles?.includes("regulator")) {
        await (await contract.setRegulator(org.primaryWallet, true)).wait();
      }

      // Create credentials (demo only; hash passwords in production)
      const creds = genCreds(org);
      await setDoc(doc(db, "users", org.primaryWallet), {
        username: creds.username,
        password: creds.password,
        wallet: org.primaryWallet,
        orgName: org.name || "",
        type: org.type || "",
        desiredRoles: org.desiredRoles || [],
        createdAt: serverTimestamp(),
      });

      // Mark approved
      await setDoc(doc(db, "orgs", org.id), {
        ...org,
        status: "approved",
        approvedAt: serverTimestamp(),
      });

      setToast?.({
        type: "ok",
        msg: `✅ Approved ${org.name} | creds: ${creds.username}/${creds.password}`,
      });

      setSelectedOrg(null);
      await Promise.all([loadPending(), loadApproved()]);
    } catch (err) {
      setToast?.({ type: "err", msg: err.message || "Failed to approve org." });
    } finally {
      setBusy(false);
    }
  }

  /**
   * rejectOrg
   * - Marks org as rejected
   */
  async function rejectOrg(org) {
    try {
      if (!ensureWalletMatch()) return;
      setBusy(true);

      await setDoc(doc(db, "orgs", org.id), {
        ...org,
        status: "rejected",
        rejectedAt: serverTimestamp(),
      });

      setToast?.({ type: "ok", msg: `❌ Rejected ${org.name}` });
      await loadPending();
    } catch (err) {
      setToast?.({ type: "err", msg: err.message || "Failed to reject org." });
    } finally {
      setBusy(false);
    }
  }

  /**
   * recallBatch
   * - Calls contract.recallBatch with a recall note
   */
  async function recallBatch(batchId) {
    try {
      if (!ensureWalletMatch()) return;
      if (!contract) throw new Error("Contract not connected");
      setBusy(true);

      const note = recallNotes[batchId] || "Regulator recall";
      await (await contract.recallBatch(batchId, note)).wait();

      setToast?.({ type: "ok", msg: `⚠️ Recalled batch #${batchId}` });
      setRecallNotes((p) => ({ ...p, [batchId]: "" }));

      await loadBatches();
    } catch (err) {
      setToast?.({ type: "err", msg: err.message || "Failed to recall batch." });
    } finally {
      setBusy(false);
    }
  }
async function recallBatchZK(batchId) {
  try {
    if (!ensureWalletMatch()) return;
    if (!contract) throw new Error("Contract not connected");
    setBusy(true);

    // Format proof
    const a = [proof.pi_a[0], proof.pi_a[1]];
    const b = [
      [proof.pi_b[0][0], proof.pi_b[0][1]],
      [proof.pi_b[1][0], proof.pi_b[1][1]],
    ];
    const c = [proof.pi_c[0], proof.pi_c[1]];

    // Signals
    const reasonText = recallNotes[batchId] || "Regulator ZK recall";
    const reasonHash = keccak256(toUtf8Bytes(reasonText));
    const timestamp = Math.floor(Date.now() / 1000);

    const actionHash = keccak256(
      ethers.solidityPacked(
        ["string", "uint256", "bytes32", "uint256"],
        ["RECALL", batchId, reasonHash, timestamp]
      )
    );

    const pubSignalsArr = [batchId, actionHash]; // ✅ matches uint[2] calldata

    console.log("recallByProof args >>>", {
      batchId,
      a,
      b,
      c,
      pubSignalsArr,
      reasonHash,
      timestamp,
    });

    // Contract call
    const tx = await contract.recallByProof(
      batchId,
      a,
      b,
      c,
      pubSignalsArr,
      reasonHash,
      timestamp
    );
    await tx.wait();

    setToast?.({ type: "ok", msg: `🔐 ZK Recall: Batch #${batchId}` });
    await loadBatches();
  } catch (err) {
    console.error("recallBatchZK error:", err);
    setToast?.({ type: "err", msg: err.message || "ZK recall failed." });
  } finally {
    setBusy(false);
  }
}


  /**
   * updateRole
   * - Grants or revokes a single role on-chain for a given wallet
   * - Updates local approved list and syncs roles into the users doc
   */
  async function updateRole(wallet, role, grant) {
    try {
      if (!ensureWalletMatch()) return;
      if (!contract) throw new Error("Contract not connected");
      setBusy(true);

      let tx;
      if (role === "manufacturer") tx = await contract.setManufacturer(wallet, grant);
      if (role === "wholesaler") tx = await contract.setWholesaler(wallet, grant);
      if (role === "pharmacy") tx = await contract.setPharmacy(wallet, grant);
      if (role === "regulator") tx = await contract.setRegulator(wallet, grant);
      await tx.wait();

      // Update approved cache
      let orgAfter;
      setApproved((prev) =>
        prev.map((org) => {
          if (org.primaryWallet !== wallet) return org;
          const updatedRoles = grant
            ? [...new Set([...(org.desiredRoles || []), role])]
            : (org.desiredRoles || []).filter((r) => r !== role);
          orgAfter = { ...org, desiredRoles: updatedRoles };
          return orgAfter;
        })
      );

      // If selected org matches, keep it in sync too
      if (selectedOrg?.primaryWallet === wallet) {
        const updatedRoles = grant
          ? [...new Set([...(selectedOrg.desiredRoles || []), role])]
          : (selectedOrg.desiredRoles || []).filter((r) => r !== role);
        setSelectedOrg({ ...selectedOrg, desiredRoles: updatedRoles });
      }

      // Sync roles to users doc for that wallet
      await syncUserRolesForWallet(wallet, orgAfter);

      setToast?.({
        type: "ok",
        msg: `${grant ? "✅ Granted" : "❌ Revoked"} ${role}`,
      });
    } catch (err) {
      setToast?.({ type: "err", msg: err.message || "Failed to update role." });
    } finally {
      setBusy(false);
    }
  }

  /**
   * saveCredentials
   * - Creates or updates a "users" doc with username/password, preserving
   *   type + desiredRoles from the org so username logins can infer roles.
   */
  async function saveCredentials(org, creds) {
    try {
      if (!ensureWalletMatch()) return;
      if (!creds.username || !creds.password) {
        return setToast?.({ type: "err", msg: "Username & password required" });
      }
      setBusy(true);

      await setDoc(doc(db, "users", org.primaryWallet), {
        username: creds.username,
        password: creds.password, // NOTE: hash in production
        wallet: org.primaryWallet,
        orgName: org.name || "",
        type: org.type || "",
        desiredRoles: org.desiredRoles || [],
        updatedAt: serverTimestamp(),
      });

      setToast?.({
        type: "ok",
        msg: `✅ Credentials set: ${creds.username} / ${creds.password}`,
      });
    } catch (err) {
      setToast?.({ type: "err", msg: err.message || "Failed to save credentials." });
    } finally {
      setBusy(false);
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Render helpers
  // ────────────────────────────────────────────────────────────────────────────

  /**
   * renderPendingTable
   * - Table of pending orgs with Approve/Reject actions
   */
  function renderPendingTable() {
    if (!pending.length) {
      return <p className="muted">No pending orgs.</p>;
    }
    return (
      <table className="data-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Email</th>
            <th>Wallet</th>
            <th>Requested</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {pending.map((org) => (
            <tr key={org.id}>
              <td>{org.name}</td>
              <td>{org.type}</td>
              <td>{org.contactEmail}</td>
              <td>{org.primaryWallet}</td>
              <td>{(org.desiredRoles || []).join(", ")}</td>
              <td>
                <ActionButton
                  primary
                  onClick={() => approveOrg(org)}
                  disabled={needsWallet || busy}
                  title={
                    needsWallet
                      ? orgWallet
                        ? `Connect ${orgWallet} to approve`
                        : "Connect the regulator wallet to approve"
                      : undefined
                  }
                >
                  Approve
                </ActionButton>
                <ActionButton
                  danger
                  onClick={() => rejectOrg(org)}
                  disabled={needsWallet || busy}
                  title={
                    needsWallet
                      ? orgWallet
                        ? `Connect ${orgWallet} to reject`
                        : "Connect the regulator wallet to reject"
                      : undefined
                  }
                  style={{ marginLeft: 8 }}
                >
                  Reject
                </ActionButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  /**
   * renderBatchesTable
   * - Table of all batches with recall action
   */
function renderBatchesTable() {
  if (!batches.length) {
    return <p className="muted">No batches found.</p>;
  }
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Serial</th>
          <th>Name</th>
          <th>Batch No</th>
          <th>Status</th>
          <th>Expiry</th>
          <th>Owner</th>
          <th>Recall</th>
        </tr>
      </thead>
      <tbody>
        {batches.map((b) => (
          <tr
            key={b.id}
            className={b.status === "4" ? "row-recalled" : ""}
          >
            <td>{b.id}</td>
            <td>{b.serial}</td>
            <td>{b.name}</td>
            <td>{b.batchNo}</td>
            <td>{b.status}</td>
            <td>{b.expiry}</td>
            <td>{b.owner}</td>
            <td style={{ display: "flex", gap: "6px" }}>
              <input
                type="text"
                placeholder="Recall note"
                value={recallNotes[b.id] || ""}
                onChange={(e) =>
                  setRecallNotes((p) => ({
                    ...p,
                    [b.id]: e.target.value,
                  }))
                }
                style={{ minWidth: 140 }}
              />
              <ActionButton
                danger
                onClick={() => recallBatch(b.id)}
                disabled={needsWallet || busy}
              >
                Legacy
              </ActionButton>
              <ActionButton
                primary
                onClick={() => recallBatchZK(b.id)}
                disabled={needsWallet || busy}
                title="ZK proof recall"
                

              >
                ZK Proof Recall
              </ActionButton>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}




  /**
   * renderDirectoryTable
   * - Table of approved orgs; clicking a row opens the org management panel
   */
  function renderDirectoryTable() {
    if (!approved.length) {
      return <p className="muted">No approved companies yet.</p>;
    }

    // Simple case-insensitive search over name, email, wallet
    const filter = (approved || []).filter((org) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        org.name?.toLowerCase()?.includes(q) ||
        org.contactEmail?.toLowerCase()?.includes(q) ||
        org.primaryWallet?.toLowerCase()?.includes(q)
      );
    });

    if (!filter.length) {
      return <p className="muted">No matches.</p>;
    }

    return (
      <table className="data-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Email</th>
            <th>Wallet</th>
            <th>Roles</th>
          </tr>
        </thead>
        <tbody>
          {filter.map((org) => (
            <tr
              key={org.id}
              style={{ cursor: "pointer" }}
              onClick={async () => {
                if (selectedOrg?.id === org.id) {
                  // close if clicking the same row again
                  setSelectedOrg(null);
                  setNewUser({ username: "", password: "" });
                  return;
                }
                setSelectedOrg(org);
                try {
                  const snap = await getDoc(doc(db, "users", org.primaryWallet));
                  if (snap.exists()) {
                    setNewUser({
                      username: snap.data().username || "",
                      password: snap.data().password || "",
                    });
                  } else {
                    setNewUser({ username: "", password: "" });
                  }
                } catch (err) {
                  // if it fails to read user doc, still open panel
                  setNewUser({ username: "", password: "" });
                }
              }}
            >
              <td>{org.name}</td>
              <td>{org.type}</td>
              <td>{org.contactEmail}</td>
              <td>{org.primaryWallet}</td>
              <td>{(org.desiredRoles || []).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  /**
   * renderOrgManagementPanel
   * - Management panel for the currently selected approved org:
   *    - Update wallet
   *    - Grant/Revoke role
   *    - Create/Reset username/password
   */
  function renderOrgManagementPanel() {
    if (!selectedOrg) return null;
    return (
      <div className="card" style={{ marginTop: 20 }}>
        <h4>Manage: {selectedOrg.name}</h4>
        <p>Email: {selectedOrg.contactEmail}</p>

        {/* Wallet update */}
        <div className="form-group">
          <label>Wallet Address</label>
          <input
            value={selectedOrg.primaryWallet}
            onChange={(e) =>
              setSelectedOrg({
                ...selectedOrg,
                primaryWallet: e.target.value,
              })
            }
          />
          <ActionButton
            primary
            onClick={async () => {
              try {
                if (!ensureWalletMatch()) return;
                setBusy(true);
                await setDoc(doc(db, "orgs", selectedOrg.id), {
                  ...selectedOrg,
                  updatedAt: serverTimestamp(),
                });
                // Also update roles mirror in users doc if wallet changed
                await syncUserRolesForWallet(selectedOrg.primaryWallet, selectedOrg);
                setToast?.({ type: "ok", msg: "✅ Wallet updated" });
                await loadApproved();
              } catch (err) {
                setToast?.({ type: "err", msg: err.message || "Failed to save wallet." });
              } finally {
                setBusy(false);
              }
            }}
            disabled={needsWallet || busy}
            title={
              needsWallet
                ? orgWallet
                  ? `Connect ${orgWallet} to save`
                  : "Connect the regulator wallet to save"
                : undefined
            }
            style={{ marginTop: 6 }}
          >
            Save Wallet
          </ActionButton>
        </div>

        {/* Role management */}
        <div className="form-group" style={{ marginTop: 16 }}>
          <label>Roles</label>
          <select value={manualRole} onChange={(e) => setManualRole(e.target.value)}>
            <option value="manufacturer">Manufacturer</option>
            <option value="wholesaler">Wholesaler</option>
            <option value="pharmacy">Pharmacy</option>
            <option value="regulator">Regulator</option>
          </select>
          <div style={{ marginTop: 8 }}>
            {selectedOrg.desiredRoles?.includes(manualRole) ? (
              <ActionButton
                danger
                onClick={() =>
                  updateRole(selectedOrg.primaryWallet, manualRole, false)
                }
                disabled={needsWallet || busy}
                title={
                  needsWallet
                    ? orgWallet
                      ? `Connect ${orgWallet} to revoke`
                      : "Connect the regulator wallet to revoke"
                    : undefined
                }
              >
                Revoke {manualRole}
              </ActionButton>
            ) : (
              <ActionButton
                primary
                onClick={() =>
                  updateRole(selectedOrg.primaryWallet, manualRole, true)
                }
                disabled={needsWallet || busy}
                title={
                  needsWallet
                    ? orgWallet
                      ? `Connect ${orgWallet} to grant`
                      : "Connect the regulator wallet to grant"
                    : undefined
                }
              >
                Grant {manualRole}
              </ActionButton>
            )}
          </div>
        </div>

        {/* Credentials */}
        <div className="form-group" style={{ marginTop: 16 }}>
          <label>Generate or Reset Credentials</label>
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <input
              placeholder="Username"
              value={newUser.username}
              onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
            />
            <input
              placeholder="Password"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <ActionButton
              primary
              onClick={() => saveCredentials(selectedOrg, newUser)}
              disabled={needsWallet || busy}
              title={
                needsWallet
                  ? orgWallet
                    ? `Connect ${orgWallet} to save credentials`
                    : "Connect the regulator wallet to save credentials"
                  : undefined
              }
            >
              Save Credentials
            </ActionButton>
            <ActionButton
              secondary
              onClick={() => {
                const creds = genCreds(selectedOrg);
                setNewUser(creds);
                saveCredentials(selectedOrg, creds);
              }}
              disabled={needsWallet || busy}
              title={
                needsWallet
                  ? orgWallet
                    ? `Connect ${orgWallet} to generate credentials`
                    : "Connect the regulator wallet to generate credentials"
                  : undefined
              }
              style={{ background: "#6366f1", color: "#fff" }}
            >
              Generate
            </ActionButton>
          </div>
        </div>
      </div>
    );
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Main render
  // ────────────────────────────────────────────────────────────────────────────
  return (
    <div className="card">
      <h2>ACT Health – Regulator Console</h2>

      {/* Wallet status banner */}
      {WalletBanner}

      {/* Tabs */}
      <div className="tabs" style={{ marginBottom: 16 }}>
        <button
          className={activeTab === "pending" ? "tab tab--active" : "tab"}
          onClick={() => setActiveTab("pending")}
        >
          Pending Orgs
        </button>
        <button
          className={activeTab === "batches" ? "tab tab--active" : "tab"}
          onClick={() => setActiveTab("batches")}
        >
          All Batches
        </button>
        <button
          className={activeTab === "audit" ? "tab tab--active" : "tab"}
          onClick={() => setActiveTab("audit")}
        >
          Audit Logs
        </button>
        <button
          className={activeTab === "directory" ? "tab tab--active" : "tab"}
          onClick={() => setActiveTab("directory")}
        >
          Company Directory
        </button>
      </div>

      {/* ───────────────────── Pending Orgs ───────────────────── */}
      {activeTab === "pending" && (
        <div className="card">
          <h3>Pending Organizations</h3>
          {renderPendingTable()}
        </div>
      )}

      {/* ───────────────────── All Batches ───────────────────── */}
      {activeTab === "batches" && (
        <div className="card">
          <h3>All Batches</h3>
          {renderBatchesTable()}
        </div>
      )}

      {/* ───────────────────── Audit Logs ───────────────────── */}
      {activeTab === "audit" && (
        <div className="card">
          {contract ? (
            <Auditor rows={batches} contract={contract} setToast={setToast} />
          ) : (
            <p className="muted">No audit logs available.</p>
          )}
        </div>
      )}

      {/* ───────────────────── Company Directory ───────────────────── */}
      {activeTab === "directory" && (
        <div className="card">
          <h3>Approved Organizations</h3>

          <input
            type="text"
            placeholder="Search by name, email, or wallet"
            value={search}
            onChange={(e) => setSearch(e.target.value.toLowerCase())}
            style={{ marginBottom: 12, padding: "6px 10px", width: "100%" }}
          />

          {renderDirectoryTable()}

          {/* Org Management Panel */}
          {renderOrgManagementPanel()}
        </div>
      )}
    </div>
  );
}
