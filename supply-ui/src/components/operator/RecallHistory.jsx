import React, { useState, useEffect } from "react";
import { STATUS_LABELS } from "../../helpers/constants";
import CodeBadge from "../CodeBadge"; // 👈 import reusable QR/Barcode component

export default function RecallHistory({ contract, setToast }) {
  const [recalls, setRecalls] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (contract) loadAllRecalls();
  }, [contract]);

  async function loadAllRecalls() {
    try {
      setLoading(true);
      const total = Number(await contract.getNextBatchId()); // ✅ use new getter
      const rows = [];

      for (let id = 1; id < total; id++) {
        const batch = await contract.getBatch(id);

        if (Number(batch.status) === 4) {
          rows.push({
            id,
            serial: batch.serial,
            manufacturer: batch.owner,
            status: STATUS_LABELS[Number(batch.status)],
            reason: batch.note || "N/A",
            expiry: new Date(Number(batch.expiry) * 1000).toLocaleDateString(),
            batchNo: batch.batchNo || `LOT-${id}`, // fallback if missing
            verifyUrl: `https://verify.acthealth.au/batch/${batch.serial}`, // ✅ QR link
            gs1Code: batch.gs1Code || "", // future-proof
          });
        }
      }

      setRecalls(rows);
      setToast({ type: "ok", msg: `Loaded ${rows.length} recalled batches` });
      setLoading(false);
    } catch (err) {
      console.error("Failed to load recalls:", err);
      setToast({ type: "err", msg: err.reason || err.message });
      setLoading(false);
    }
  }

  return (
    <div className="card stack">
      <h2 className="card-title">📜 Recall History</h2>

      {loading ? (
        <p className="muted">Loading recalled batches...</p>
      ) : recalls.length === 0 ? (
        <p className="muted">No recalled batches found.</p>
      ) : (
        <table className="history-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Serial</th>
              <th>Manufacturer</th>
              <th>Status</th>
              <th>Reason</th>
              <th>Expiry</th>
              <th>QR</th>
              <th>Barcode</th>
            </tr>
          </thead>
          <tbody>
            {recalls.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.serial}</td>
                <td>{r.manufacturer}</td>
                <td>{r.status}</td>
                <td>{r.reason}</td>
                <td>{r.expiry}</td>
                <td>
                  <CodeBadge type="qr" verifyUrl={r.verifyUrl} batchNo={r.batchNo} size={40} />
                </td>
                <td>
                  <CodeBadge type="barcode" gs1Code={r.gs1Code} batchNo={r.batchNo} size={30} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
