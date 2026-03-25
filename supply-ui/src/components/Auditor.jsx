// src/components/Auditor.jsx
import React, { useState, useEffect } from "react";
import { sha256 } from "@noble/hashes/sha256";

export default function Auditor({ rows, contract, setToast }) {
  const [filter, setFilter] = useState("");
  const [filtered, setFiltered] = useState(rows || []);
  const [bundleHash, setBundleHash] = useState("");
  const [fileHashes, setFileHashes] = useState([]);

  // ✅ Filter rows by serial or name
  useEffect(() => {
    if (!filter) {
      setFiltered(rows);
    } else {
      const f = filter.toLowerCase();
      setFiltered(
        rows.filter(
          (r) =>
            r.serial.toLowerCase().includes(f) ||
            r.name.toLowerCase().includes(f)
        )
      );
    }
  }, [filter, rows]);

  // ✅ Export batch history as CSV
  async function exportHistory(batchId) {
    try {
      if (!contract) {
        setToast({ type: "err", msg: "⚠️ Contract not connected" });
        return;
      }
      const batch = await contract.getBatch(batchId);
      const hc = Number(batch.historyCount);
      if (hc === 0) {
        setToast({ type: "warn", msg: "No history for this batch" });
        return;
      }
      const hops = await contract.getHistoryRange(batchId, 0, hc);
      const csv = [
        ["From", "To", "Time", "Note"],
        ...hops.map((h) => [
          h.from,
          h.to,
          new Date(Number(h.time) * 1000).toLocaleString(),
          h.note,
        ]),
      ]
        .map((r) => r.join(","))
        .join("\n");

      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `history-batch-${batchId}.csv`;
      a.click();
      URL.revokeObjectURL(url);

      setToast({ type: "ok", msg: `✅ Exported history for batch #${batchId}` });
    } catch (err) {
      console.error("Export failed:", err);
      setToast({ type: "err", msg: err.reason || err.message });
    }
  }

  // ✅ Handle bundle hashing
  async function onFiles(e) {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    try {
      const hashes = [];
      const fileHashList = [];

      for (const f of files) {
        const buf = await f.arrayBuffer();
        const digest = sha256(new Uint8Array(buf));
        const hex = Buffer.from(digest).toString("hex");
        hashes.push(hex);
        fileHashList.push({ name: f.name, hash: hex });
      }

      // Sort for determinism
      hashes.sort();
      const bundle = sha256(new TextEncoder().encode(hashes.join("")));
      const bundleHex = Buffer.from(bundle).toString("hex");

      setFileHashes(fileHashList);
      setBundleHash(bundleHex);

      setToast({ type: "ok", msg: "✅ File + bundle hashes computed" });
    } catch (err) {
      console.error("Hashing failed:", err);
      setToast({ type: "err", msg: err.message });
    }
  }

  return (
    <div className="card">
      <h3>Auditor Dashboard</h3>

      {/* Filter bar */}
      <div className="input-row" style={{ marginBottom: 12 }}>
        <input
          className="input"
          placeholder="Filter by batch serial or name"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button className="btn" onClick={() => setFilter("")}>
          Clear
        </button>
      </div>

      {/* Batch Table */}
      <table className="table">
        <thead>
          <tr>
            <th>Batch ID</th>
            <th>Serial</th>
            <th>Name</th>
            <th>Created</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((r, i) => (
            <tr key={i}>
              <td>#{r.batchId || r.id}</td>
              <td>{r.serial}</td>
              <td>{r.name}</td>
              <td>{r.created ? new Date(r.created).toLocaleString() : "-"}</td>
              <td>
                <button
                  className="btn"
                  onClick={() => exportHistory(r.batchId || r.id)}
                >
                  Export History CSV
                </button>
              </td>
            </tr>
          ))}
          {!filtered.length && (
            <tr>
              <td colSpan={5} style={{ color: "#94a3b8" }}>
                No batches found.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Document bundle hashing helper */}
      <div className="card" style={{ marginTop: 16 }}>
        <h4>Document Bundle (hashing helper)</h4>
        <p className="subsec-title">
          Drop files to compute per-file SHA-256 and a deterministic bundle hash
          for on-chain comparison.
        </p>
        <input type="file" multiple onChange={onFiles} />

        {fileHashes.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <h5>Per-file hashes:</h5>
            <ul
              style={{
                fontFamily: "monospace",
                fontSize: 13,
                paddingLeft: 16,
              }}
            >
              {fileHashes.map((fh, idx) => (
                <li key={idx}>
                  <strong>{fh.name}</strong>: {fh.hash}
                </li>
              ))}
            </ul>
          </div>
        )}

        {bundleHash && (
          <div
            style={{
              marginTop: 12,
              fontFamily: "monospace",
              fontSize: 13,
            }}
          >
            <strong>Bundle SHA-256:</strong> {bundleHash}
          </div>
        )}
      </div>
    </div>
  );
}
