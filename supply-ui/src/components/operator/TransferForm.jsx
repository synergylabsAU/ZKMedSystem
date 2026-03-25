import React, { useState, useEffect } from "react";
import { STATUS_LABELS } from "../../helpers/constants";

export default function TransferForm({ contract, account, setToast }) {
  const [serial, setSerial] = useState("");
  const [recipient, setRecipient] = useState("");
  const [note, setNote] = useState("");
  const [ownedBatches, setOwnedBatches] = useState([]);
  const [history, setHistory] = useState([]);
  const [batchInfo, setBatchInfo] = useState(null);

  // 🔹 Load batches owned by this account
  async function loadOwned() {
    if (!contract || !account) return;
    try {
      const total = await contract.nextId();
      const count = Number(total) - 1;
      const mine = [];
      for (let i = 1; i <= count; i++) {
        try {
          const batch = await contract.getBatch(i);
          if (batch.currentOwner.toLowerCase() === account.toLowerCase()) {
            mine.push({
              id: i,
              serial: batch.serial,
              name: batch.name,
              batchNo: batch.batchNo,
              status: Number(batch.status),
            });
          }
        } catch (err) {
          console.warn(`Failed to fetch batch ${i}`, err);
        }
      }
      setOwnedBatches(mine);
    } catch (err) {
      console.error("Error loading owned batches:", err);
    }
  }

  useEffect(() => {
    loadOwned();

    // Load last recipient from localStorage
    const lastRecipient = localStorage.getItem("lastRecipient");
    if (lastRecipient) setRecipient(lastRecipient);
  }, [contract, account]);

  // 🔹 Load history for selected batch
  async function onLoadHistory() {
    try {
      if (!serial) return setToast({ type: "err", msg: "Select or enter a batch serial" });
      const pid = await contract.getIdBySerial(serial);
      const batchId = Number(pid);
      if (batchId === 0) return setToast({ type: "err", msg: "Batch not found" });

      const batch = await contract.getBatch(batchId);
      setBatchInfo({ statusEnum: Number(batch.status) });

      const hc = Number(batch.historyCount);
      if (hc === 0) {
        setToast({ type: "warn", msg: "No history yet" });
        setHistory([]);
        return;
      }

      const hops = await contract.getHistoryRange(batchId, 0, hc);
      const parsed = hops.map((h, i) => ({
        idx: i + 1,
        from: h.from,
        to: h.to,
        time: new Date(Number(h.time) * 1000).toLocaleString(),
        note: h.note,
      }));

      setHistory(parsed);
      setToast({ type: "ok", msg: `Loaded ${parsed.length} records` });
    } catch (err) {
      console.error("History load failed:", err);
      setToast({ type: "err", msg: err.reason || err.message });
    }
  }

  // 🔹 Transfer custody
  async function onTransfer() {
    try {
      if (!serial || !recipient) {
        return setToast({ type: "err", msg: "Select or enter serial + recipient" });
      }
      const pid = await contract.getIdBySerial(serial);
      const batchId = Number(pid);
      if (batchId === 0) return setToast({ type: "err", msg: "Batch not found" });

      const tx = await contract.transferOwnership(batchId, recipient, note || "transfer");
      await tx.wait();

      setToast({ type: "ok", msg: `✅ Transferred batch #${batchId}` });

      // Save recipient for next time
      localStorage.setItem("lastRecipient", recipient);

      setNote("");
      await loadOwned(); // refresh stock
      await onLoadHistory(); // refresh history
    } catch (err) {
      console.error("Transfer failed:", err);
      setToast({ type: "err", msg: err.reason || err.message });
    }
  }

  return (
    <div className="card stack">
      <h2 className="card-title">Transfer Custody</h2>

      {/* Batch Selection Row */}
      <div className="input-row" style={{ display: "flex", gap: "8px" }}>
        {/* Dropdown of owned batches */}
        <select
          className="input"
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
        >
          <option value="">-- Select Owned Batch --</option>
          {ownedBatches.map((b) => (
            <option key={b.id} value={b.serial}>
              {b.serial} | {b.name} ({b.batchNo}) [{STATUS_LABELS[b.status]}]
            </option>
          ))}
        </select>

        {/* Manual serial input (scan / paste) */}
        <input
          className="input"
          placeholder="Or enter serial manually..."
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
        />

        <button className="btn" onClick={onLoadHistory}>Load History</button>
      </div>

      {/* Recipient + Note */}
      <div className="input-row">
        <input
          className="input"
          placeholder="Recipient 0x..."
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
        />
        <input
          className="input"
          placeholder="Optional note (e.g. Cold chain verified)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button className="btn" onClick={onTransfer}>Transfer</button>
      </div>

      {/* History */}
      <div className="stack">
        <h3>History</h3>
        {batchInfo && (
          <div className="muted">
            Current Status: <strong>{STATUS_LABELS[batchInfo.statusEnum]}</strong>
          </div>
        )}

        {history.length > 0 ? (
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
              {history.map((h) => (
                <tr key={h.idx}>
                  <td>{h.idx}</td>
                  <td>{h.time}</td>
                  <td className="history-addr">{h.from}</td>
                  <td className="history-addr">{h.to}</td>
                  <td className="history-note">{h.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No history yet.</p>
        )}
      </div>
    </div>
  );
}
