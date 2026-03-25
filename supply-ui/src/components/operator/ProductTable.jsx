import React, { useState, useEffect } from "react";
import { short, explorerFor } from "../../helpers/utils";
import { STATUS_LABELS } from "../../helpers/constants";
import CodeBadge from "../CodeBadge"; // 👈 import QR/Barcode component

export default function ProductTable({ setRows, contract, setToast, chainId, ownerFilter }) {
  const [batches, setLocalBatches] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showRecalled, setShowRecalled] = useState(false);

  async function fetchHistory(batchRow) {
    try {
      const batchId = batchRow.batchId;
      const hc = Number(batchRow.historyCount || 0);
      if (hc === 0) {
        setToast?.({ type: "err", msg: "No history for this batch" });
        return;
      }
      const hops = await contract.getHistoryRange(batchId, 0, hc);
      const items = hops.map((h, i) => ({
        from: h.from,
        to: h.to,
        time: new Date(Number(h.time) * 1000).toLocaleString(),
        note: h.note,
      }));
      setExpanded(batchId);
      setHistory(items);
    } catch (e) {
      setToast?.({ type: "err", msg: e.reason || e.message });
    }
  }

  async function reloadBatches(silent = false) {
    try {
      setLoading(true);
      const total = await contract.nextId();
      const count = Number(total) - 1;
      const fresh = [];
      for (let i = 1; i <= count; i++) {
        try {
          const batch = await contract.getBatch(i);
          fresh.push({
            batchId: i,
            serial: batch.serial,
            name: batch.name,
            batchNo: batch.batchNo,
            expiry: Number(batch.expiry) * 1000,
            owner: batch.currentOwner,
            status: Number(batch.status),
            created: Number(batch.createdAt) * 1000,
            historyCount: Number(batch.historyCount),
            verifyUrl: `https://verify.acthealth.au/batch/${batch.serial}`, // ✅ add QR
            gs1Code: batch.gs1Code || "", // future-ready
          });
        } catch (err) {
          console.warn(`Failed to load batch ${i}`, err);
        }
      }

      let filtered = ownerFilter
        ? fresh.filter((r) => r.owner.toLowerCase() === ownerFilter.toLowerCase())
        : fresh;

      if (showRecalled) {
        filtered = filtered.filter((r) => STATUS_LABELS[r.status] === "Recalled");
      }

      setLocalBatches(filtered);
      setRows && setRows(filtered);

      if (!silent) {
        setToast?.({
          type: "ok",
          msg: `Reloaded ${filtered.length} batch${filtered.length !== 1 ? "es" : ""}`,
        });
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reloadBatches(true);
  }, [contract, ownerFilter, showRecalled]);

  const explorer = explorerFor(chainId);

  function renderStatus(status) {
    const label = STATUS_LABELS[status] || status;
    let badgeClass = "status-badge";
    if (label.toLowerCase().includes("recalled")) badgeClass += " danger";
    else if (label.toLowerCase().includes("store") || label.toLowerCase().includes("transit"))
      badgeClass += " warning";
    else badgeClass += " success";
    return <span className={badgeClass}>{label}</span>;
  }

  return (
    <div className="stack">
      <div className="subsec-title">
        {ownerFilter ? "My Stock" : "All Medicine Batches"}
      </div>

      <div className="row" style={{ marginBottom: 8, display: "flex", gap: "12px" }}>
        <button className="btn" onClick={() => reloadBatches()} disabled={loading}>
          {loading ? "⏳ Reloading..." : "Reload"}
        </button>
        <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <input
            type="checkbox"
            checked={showRecalled}
            onChange={(e) => setShowRecalled(e.target.checked)}
          />
          Show Recalled Only
        </label>
      </div>

      <table className="table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Serial</th>
            <th>Name</th>
            <th>Batch No</th>
            <th>Expiry</th>
            <th>Owner</th>
            <th>Status</th>
            <th>QR</th>
            <th>Barcode</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {batches.map((r) => (
            <React.Fragment key={r.batchId}>
              <tr>
                <td>#{r.batchId}</td>
                <td>{r.serial}</td>
                <td>{r.name}</td>
                <td>{r.batchNo}</td>
                <td>{new Date(r.expiry).toLocaleDateString()}</td>
                <td>{short(r.owner)}</td>
                <td>{renderStatus(r.status)}</td>
                <td>
                  <CodeBadge type="qr" verifyUrl={r.verifyUrl} batchNo={r.batchNo} size={40} />
                </td>
                <td>
                  <CodeBadge type="barcode" gs1Code={r.gs1Code} batchNo={r.batchNo} size={30} />
                </td>
                <td>
                  <button className="btn" onClick={() => fetchHistory(r)}>📜 History</button>
                  {explorer && (
                    <a
                      className="btn secondary"
                      href={`${explorer}/token/${contract.target}?a=${r.batchId}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      🔗 View
                    </a>
                  )}
                </td>
              </tr>
              {expanded === r.batchId && (
                <tr>
                  <td colSpan={10}>
                    {history.length ? (
                      <table className="history-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Time</th>
                            <th>From</th>
                            <th>To</th>
                            <th>Note</th>
                          </tr>
                        </thead>
                        <tbody>
                          {history.map((h, i) => (
                            <tr key={i}>
                              <td>{i + 1}</td>
                              <td>{h.time}</td>
                              <td>{short(h.from)}</td>
                              <td>{short(h.to)}</td>
                              <td>{h.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div>No history yet.</div>
                    )}
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
