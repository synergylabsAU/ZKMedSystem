// src/components/Verifier.jsx
import React, { useState } from "react";
import { STATUS_LABELS } from "../helpers/constants";

export default function Verifier({ contract, setToast }) {
  const [serial, setSerial] = useState("");
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [zkEvent, setZkEvent] = useState(null);

  async function verify() {
    try {
      if (!serial) {
        setToast?.({ type: "err", msg: "Enter a serial to verify" });
        return;
      }
      if (!contract) {
        setToast?.({ type: "err", msg: "Contract not connected" });
        return;
      }

      const idRaw = await contract.getIdBySerial(serial);
      const id = Number(idRaw);
      if (id === 0) {
        setResult(null);
        setHistory([]);
        setZkEvent(null);
        setToast?.({ type: "err", msg: "No product found with this serial" });
        return;
      }

      const batch = await contract.getBatch(id);
      const statusEnum = Number(batch.status);

      // BigInt-safe conversions
      const expirySec = BigInt(batch.expiry);
      const expiry =
        expirySec > 0n
          ? new Date(Number(expirySec) * 1000).toLocaleDateString()
          : "N/A";

      const createdAtSec = BigInt(batch.createdAt ?? 0n);
      const createdAt =
        createdAtSec > 0n
          ? new Date(Number(createdAtSec) * 1000).toLocaleString()
          : "N/A";

      const product = {
        id,
        serial: batch.serial,
        name: batch.name,
        batchNo: batch.batchNo,
        expiry,
        createdAt,
        currentOwner: batch.currentOwner,
        statusEnum,
        statusLabel: STATUS_LABELS[statusEnum] || statusEnum,
        historyCount: Number(batch.historyCount || 0),
      };
      setResult(product);

      // 🔹 Load history
      if (product.historyCount > 0) {
        const hops = await contract.getHistoryRange(id, 0, product.historyCount);
        const parsed = hops.map((h) => {
          const timeSec = BigInt(h.time);
          const time =
            timeSec > 0n
              ? new Date(Number(timeSec) * 1000).toLocaleString()
              : "N/A";
          return {
            from: h.from,
            to: h.to,
            time,
            note: h.note,
          };
        });
        setHistory(parsed);

        // Check if last note = ZK Recall
        const lastNote = parsed[parsed.length - 1]?.note || "";
        if (lastNote === "ZK Recall") {
          // 🔹 Safe provider detection
          const provider =
            contract.runner && contract.runner.provider
              ? contract.runner.provider
              : contract.runner;

          if (!provider) {
            throw new Error("No provider available on contract");
          }

          const latestBlock = await provider.getBlockNumber();
          const fromBlock = latestBlock > 10000 ? latestBlock - 10000 : 0;

          const logs = await contract.queryFilter(
            "BatchRecalledZK",
            fromBlock,
            latestBlock
          );
          const match = logs.find(
            (e) => e.args.batchId.toString() === id.toString()
          );
          if (match) {
            const tsSec = BigInt(match.args.timestamp);
            setZkEvent({
              reasonHash: match.args.reasonHash,
              actionHash: match.args.actionHash,
              timestamp:
                tsSec > 0n
                  ? new Date(Number(tsSec) * 1000).toLocaleString()
                  : "N/A",
            });
          }
        } else {
          setZkEvent(null);
        }
      } else {
        setHistory([]);
        setZkEvent(null);
      }

      setToast?.({ type: "ok", msg: `✅ Product ${serial} verified` });
    } catch (err) {
      console.error("Verify failed:", err);
      setToast?.({ type: "err", msg: err.reason || err.message });
    }
  }

  // Detect if last recall was ZK
  const lastNote = history.length > 0 ? history[history.length - 1].note : "";
  const isZKRecall = lastNote === "ZK Recall";

  return (
    <div className="card">
      <h3>Verify Product</h3>
      <div className="input-row" style={{ marginBottom: 8 }}>
        <input
          className="input"
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
          placeholder="Enter product serial"
        />
        <button className="btn" onClick={verify}>
          Check
        </button>
      </div>

      {result && (
        <div className="card" style={{ marginTop: 12 }}>
          <div><strong>Batch ID:</strong> {result.id}</div>
          <div>
            <strong>Serial:</strong>{" "}
            {isZKRecall ? "🔐 Hidden (ZK)" : result.serial}
          </div>
          <div><strong>Name:</strong> {result.name}</div>
          <div><strong>Batch No:</strong> {result.batchNo}</div>
          <div>
            <strong>Expiry:</strong>{" "}
            {isZKRecall ? "🔐 Hidden (ZK)" : result.expiry}
          </div>
          <div>
            <strong>Owner:</strong>{" "}
            {isZKRecall ? "🔐 Hidden (ZK)" : result.currentOwner}
          </div>
          <div><strong>Status:</strong> {result.statusLabel}</div>
          <div><strong>Created At:</strong> {result.createdAt}</div>

          {isZKRecall && zkEvent && (
            <div
              className="zk-proof"
              style={{
                marginTop: 12,
                padding: 8,
                background: "#1e1e2f",
                borderRadius: 6,
              }}
            >
              <p>🔐 <strong>Zero-Knowledge Recall Verified On-Chain</strong></p>
              <p><strong>Reason Hash:</strong> {zkEvent.reasonHash}</p>
              <p><strong>Action Hash:</strong> {zkEvent.actionHash}</p>
              <p><strong>Timestamp:</strong> {zkEvent.timestamp}</p>
              <p className="muted">
                These values come from the on-chain <code>BatchRecalledZK</code>{" "}
                event, which can only be emitted after a valid zkSNARK proof.
              </p>
            </div>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <h4>History</h4>
          <table className="table">
            <thead>
              <tr><th>From</th><th>To</th><th>Time</th><th>Note</th></tr>
            </thead>
            <tbody>
              {history.map((h, i) => (
                <tr key={i}>
                  <td className="history-addr">{h.from.slice(0, 6)}...{h.from.slice(-4)}</td>
                  <td className="history-addr">{h.to.slice(0, 6)}...{h.to.slice(-4)}</td>
                  <td>{h.time}</td>
                  <td
                    className={`history-note ${
                      h.note === "ZK Recall" ? "zk-row" : ""
                    }`}
                  >
                    {h.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
