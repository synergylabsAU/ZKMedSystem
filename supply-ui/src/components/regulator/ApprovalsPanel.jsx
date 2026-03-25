import React, { useState, useMemo } from "react";
import {
  listCompanies,
  approveCompany,
  rejectCompany,
  sendEmailMock
} from "../../helpers/authStore";

/**
 * Props:
 * - contract (ethers.Contract with signer)
 * - account  (admin wallet)
 * - setToast (fn)
 */
export default function ApprovalsPanel({ contract, account, setToast }) {
  const [rows, setRows] = useState(listCompanies());

  // Local UI state: selected roles per pending company
  const [sel, setSel] = useState({}); // { [companyId]: { M:boolean, W:boolean, P:boolean } }

  const pending  = useMemo(() => rows.filter(r => r.status === "pending"),  [rows]);
  const approved = useMemo(() => rows.filter(r => r.status === "approved"), [rows]);

  function toggleRole(id, key) {
    setSel(s => ({ ...s, [id]: { M:false, W:false, P:false, ...(s[id]||{}), [key]: !(s[id]?.[key]) } }));
  }

  async function assignOnChainRoles(wallet, rolesObj) {
    if (!contract || !wallet) return;
    // Only call those toggled true
    const txs = [];
    try {
      if (rolesObj.M) txs.push(await contract.setManufacturer(wallet, true));
      if (rolesObj.W) txs.push(await contract.setWholesaler(wallet, true));
      if (rolesObj.P) txs.push(await contract.setPharmacy(wallet, true));
      // Regulator is typically only for ACT Health staff; avoid auto-assigning here.
      for (const tx of txs) await tx.wait();
    } catch (e) {
      throw e;
    }
  }

  async function doApprove(id) {
    try {
      const rec = approveCompany(id); // generates username/password + marks approved (off-chain store)
      setRows(listCompanies());

      // assign on-chain roles if selected
      const rolesPicked = sel[id] || {};
      if (rolesPicked.M || rolesPicked.W || rolesPicked.P) {
        await assignOnChainRoles(rec.wallet, rolesPicked);
      }

      // email creds
      sendEmailMock(
        rec.email,
        "ACT Health Portal Credentials",
        `Hello ${rec.name},\n\nYour registration has been approved.\nUsername: ${rec.username}\nPassword: ${rec.password}\n\nWallet: ${rec.wallet}\n\nPlease login and change your password after first sign-in.\n\n— ACT Health`
      );

      setToast?.({ type: "ok", msg: `Approved ${rec.name} and issued credentials` });
    } catch (e) {
      console.error(e);
      setToast?.({ type: "err", msg: e.reason || e.message });
    }
  }

  function doReject(id) {
    rejectCompany(id);
    setRows(listCompanies());
    setToast?.({ type: "ok", msg: "Application rejected" });
  }

  return (
    <div className="card">
      <h2>ACT Health — Company Approvals</h2>

      <h3 style={{ marginTop: 8 }}>Pending</h3>
      {pending.length ? (
        <table className="table">
          <thead>
            <tr>
              <th>Name</th><th>Email</th><th>Wallet</th><th>Docs</th>
              <th style={{ minWidth: 160 }}>Roles</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {pending.map(p => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.email}</td>
                <td><code>{p.wallet}</code></td>
                <td style={{maxWidth:240,overflow:"hidden",textOverflow:"ellipsis"}}>{p.docs || "—"}</td>
                <td>
                  <label style={{ display:"inline-flex", gap:6, alignItems:"center", marginRight:8 }}>
                    <input type="checkbox" checked={!!sel[p.id]?.M} onChange={() => toggleRole(p.id, "M")} /> M
                  </label>
                  <label style={{ display:"inline-flex", gap:6, alignItems:"center", marginRight:8 }}>
                    <input type="checkbox" checked={!!sel[p.id]?.W} onChange={() => toggleRole(p.id, "W")} /> W
                  </label>
                  <label style={{ display:"inline-flex", gap:6, alignItems:"center" }}>
                    <input type="checkbox" checked={!!sel[p.id]?.P} onChange={() => toggleRole(p.id, "P")} /> P
                  </label>
                </td>
                <td>
                  <button className="btn primary" onClick={() => doApprove(p.id)}>Approve</button>
                  <button className="btn" style={{ marginLeft: 6 }} onClick={() => doReject(p.id)}>Reject</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted">No pending applications.</p>}

      <h3 style={{ marginTop: 16 }}>Approved</h3>
      {approved.length ? (
        <table className="table">
          <thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Wallet</th></tr></thead>
          <tbody>
            {approved.map(a => (
              <tr key={a.id}>
                <td>{a.name}</td>
                <td><code>{a.username}</code></td>
                <td>{a.email}</td>
                <td><code>{a.wallet}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted">No approved companies yet.</p>}
    </div>
  );
}
