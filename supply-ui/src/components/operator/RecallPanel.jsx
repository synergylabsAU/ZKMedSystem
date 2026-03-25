import React, { useState, useEffect } from "react";
import { STATUS_LABELS } from "../../helpers/constants";

export default function RecallPanel({ contract, account, setToast }) {
  const [serial, setSerial] = useState("");
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState([]);
  const [batchInfo, setBatchInfo] = useState(null);

  // 🔹 Listen for recall events
  useEffect(() => {
    if (!contract) return;

    function handleRecalled(batchId, reasonHash, timestamp, actionHash) {
      console.log("📢 BatchRecalledZK event:", {
        batchId: batchId.toString(),
        reasonHash,
        timestamp: timestamp.toString(),
        actionHash: actionHash.toString(),
      });
      setToast({
        type: "ok",
        msg: `⚠️ Live recall: Batch #${batchId.toString()} was recalled!`,
      });
      if (serial) {
        onLoadHistory(); // auto-refresh if we’re viewing a batch
      }
    }

    contract.on("BatchRecalledZK", handleRecalled);
    contract.on("BatchRecalled", (id, note, by) => {
      setToast({ type: "ok", msg: `⚠️ Legacy recall: Batch #${id} → ${note}` });
      if (serial) {
        onLoadHistory();
      }
    });

    return () => {
      contract.removeAllListeners("BatchRecalledZK");
      contract.removeAllListeners("BatchRecalled");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract, serial]);

  // 🔹 Load batch history
  async function onLoadHistory() {
    try {
      if (!serial) return setToast({ type: "err", msg: "Enter batch serial" });
      if (!contract) return setToast({ type: "err", msg: "Contract not connected" });

      const pid = await contract.getIdBySerial(serial);
      const batchId = Number(pid);
      if (batchId === 0) {
        setToast({ type: "err", msg: "No batch found with this serial" });
        setHistory([]);
        return;
      }

      const batch = await contract.getBatch(batchId);
      setBatchInfo({ statusEnum: Number(batch.status) });

      const hc = Number(batch.historyCount);
      if (hc === 0) {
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
    } catch (err) {
      console.error("History load failed:", err);
      setToast({ type: "err", msg: err.reason || err.message });
    }
  }

  // 🔹 Issue recall
  async function onRecall() {
    try {
      if (!serial) return setToast({ type: "err", msg: "Enter batch serial" });
      if (!reason) return setToast({ type: "err", msg: "Select recall reason" });

      const pid = await contract.getIdBySerial(serial);
      const batchId = Number(pid);
      if (batchId === 0) return setToast({ type: "err", msg: "Batch not found" });

      setToast({ type: "info", msg: "⏳ Sending recall transaction..." });
      const tx = await contract.recallBatch(batchId, reason);
      await tx.wait();

      setToast({ type: "ok", msg: `⚠️ Batch #${batchId} recalled` });
      setReason("");
      await onLoadHistory();
    } catch (err) {
      console.error("Recall failed:", err);
      setToast({ type: "err", msg: err.reason || err.message });
    }
  }

  return (
    <div className="card stack">
      <h2 className="card-title">📢 Recall Product</h2>

      <div className="input-row">
        <input
          className="input"
          placeholder="Batch Serial"
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
        />
        <select
          className="input"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          <option value="">Select recall reason</option>
          <option value="Expired">Expired</option>
          <option value="Damaged">Damaged</option>
          <option value="Counterfeit">Counterfeit</option>
          <option value="Other">Other</option>
        </select>
        <button className="btn danger" onClick={onRecall}>
          Recall Batch
        </button>
        <button className="btn" onClick={onLoadHistory}>
          Load History
        </button>
      </div>

      <div className="stack">
        <h3>History</h3>
        {batchInfo && (
          <div className="muted">
            Current Status:{" "}
            <strong>{STATUS_LABELS[batchInfo.statusEnum]}</strong>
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
