import React, { useEffect, useState } from "react";
import { STATUS_LABELS } from "../../helpers/constants";
import CodeBadge from "../CodeBadge";

export default function SalesHistory({ contract, account, setToast }) {
  const [records, setRecords] = useState([]);
  const [filter, setFilter] = useState("");
  const [timeFilter, setTimeFilter] = useState("all");
  const [expandedRow, setExpandedRow] = useState(null);

  const STATUS_DISPENSED = 3;

  useEffect(() => {
    if (!contract || !account) return;

    async function fetchHistory() {
      try {
        const filter = contract.filters.StatusUpdated();
        const events = await contract.queryFilter(filter);

        const metaList = JSON.parse(localStorage.getItem("salesMeta") || "[]");

        const mapped = await Promise.all(
          events
            .filter((e) => Number(e.args[1]) === STATUS_DISPENSED)
            .map(async (e) => {
              const batchId = e.args[0].toString();
              const txHash = e.transactionHash;
              let serial = "";
              let name = "";
              let batchNo = "";

              try {
                const b = await contract.getBatch(batchId);
                serial = b.serial || "";
                name = b.name || "";
                batchNo = b.batchNo || "";
              } catch (err) {
                console.warn("Failed to fetch batch details", err);
              }

              const meta = metaList.find((m) => m.tx === txHash);

              return {
                id: batchId,
                serial,
                name,
                batchNo,
                status: STATUS_LABELS[STATUS_DISPENSED],
                note: e.args[2],
                block: e.blockNumber,
                tx: txHash,
                email: meta?.email || "-",
                phone: meta?.phone || "-",
                receipt: meta?.receipt || null,
                time: meta?.time || new Date().toISOString(),
                verifyUrl: `https://verify.acthealth.au/batch/${serial}`,
              };
            })
        );

        setRecords(mapped.reverse());
      } catch (err) {
        console.error("History load failed", err);
        setToast({ type: "err", msg: "Failed to load sales history" });
      }
    }

    fetchHistory();
  }, [contract, account, setToast]);

  // Apply filters
  const now = Date.now();
  let filtered = records.filter(
    (r) =>
      r.id.includes(filter) ||
      r.serial.toLowerCase().includes(filter.toLowerCase()) ||
      r.name.toLowerCase().includes(filter.toLowerCase()) ||
      (r.note && r.note.toLowerCase().includes(filter.toLowerCase()))
  );
  filtered = filtered.filter((r) => {
    if (timeFilter === "today") {
      return new Date(r.time).toDateString() === new Date().toDateString();
    }
    if (timeFilter === "6h") {
      return now - new Date(r.time).getTime() <= 6 * 3600 * 1000;
    }
    if (timeFilter === "24h") {
      return now - new Date(r.time).getTime() <= 24 * 3600 * 1000;
    }
    return true;
  });

  return (
    <div className="card stack">
      <h2>Sales History</h2>

      <div style={{ display: "flex", gap: "12px", marginBottom: "12px" }}>
        <input
          className="input"
          placeholder="Filter by ID / Serial / Name / Note"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          style={{ flex: 1 }}
        />
        <select
          className="input"
          value={timeFilter}
          onChange={(e) => setTimeFilter(e.target.value)}
        >
          <option value="all">All</option>
          <option value="today">Today</option>
          <option value="6h">Last 6 Hours</option>
          <option value="24h">Last 24 Hours</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="note">No sales records found.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Batch ID</th>
              <th>Serial</th>
              <th>Name</th>
              <th>Status</th>
              <th>QR</th>
              <th>Barcode</th>
              <th>Note</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r, i) => (
              <React.Fragment key={i}>
                {/* Main row */}
                <tr
                  onClick={() =>
                    setExpandedRow(expandedRow === r.id ? null : r.id)
                  }
                  style={{ cursor: "pointer" }}
                >
                  <td>{r.id}</td>
                  <td>{r.serial}</td>
                  <td>{r.name}</td>
                  <td>
                    <span className="status-badge success">{r.status}</span>
                  </td>
                  <td>
                    <CodeBadge
                      type="qr"
                      verifyUrl={r.verifyUrl}
                      batchNo={r.batchNo}
                      size={30}
                    />
                  </td>
                  <td>
                    <CodeBadge
                      type="barcode"
                      batchNo={r.batchNo}
                      size={30}
                      compact
                    />
                  </td>
                  <td>{r.note}</td>
                  <td>{new Date(r.time).toLocaleString()}</td>
                </tr>

                {/* Expanded row with batch number + metadata */}
                {expandedRow === r.id && (
                  <tr>
                    <td colSpan={8} style={{ padding: "16px" }}>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                          gap: "12px",
                        }}
                      >
                        <div><strong>Batch No:</strong> {r.batchNo}</div>
                        <div><strong>Email:</strong> {r.email}</div>
                        <div><strong>Phone:</strong> {r.phone}</div>
                        <div><strong>Receipt:</strong> {r.receipt ? `📎 ${r.receipt}` : "-"}</div>
                        <div><strong>Block:</strong> {r.block}</div>
                        <div style={{ gridColumn: "span 2" }}>
                          <strong>Tx:</strong> {r.tx}
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
