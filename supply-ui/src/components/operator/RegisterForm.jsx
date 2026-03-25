// src/components/operator/RegisterForm.jsx
import React, { useState, useEffect } from "react";
import BatchSummary from "./BatchSummary";

export default function RegisterForm({ contract, account, setToast, refreshProducts }) {
  const [name, setName] = useState("");
  const [lot, setLot] = useState("");
  const [expiry, setExpiry] = useState("");
  const [serial, setSerial] = useState("");
  const [docs, setDocs] = useState(null);
  const [useOwner, setUseOwner] = useState(true);

  // ✅ Local state for last registered batch
  const [lastBatch, setLastBatch] = useState(null);

  // 📡 Listen for blockchain event
  useEffect(() => {
    if (!contract) return;

    const handler = (batchId, evSerial, evBatchNo, evManufacturer) => {
      setToast({
        type: "ok",
        msg: `✅ Confirmed on-chain (ID ${batchId.toString()}, Serial ${evSerial}, Batch ${evBatchNo})`,
      });
      setLastBatch({
        id: batchId.toString(),
        serial: evSerial,
        batchNo: evBatchNo,
        productName: name,
        expiry,
        manufacturer: evManufacturer,
        verifyUrl: `https://verify.acthealth.au/batch/${evBatchNo}`,
        gs1Code: `GS1-${evSerial}`,
      });
      if (refreshProducts) refreshProducts();
    };

    contract.on("BatchRegistered", handler);
    return () => contract.off("BatchRegistered", handler);
  }, [contract, setToast, refreshProducts, name, expiry]);

  async function onRegister(e) {
    e.preventDefault();
    try {
      if (!name || !lot || !expiry || !serial) {
        return setToast({ type: "err", msg: "Fill all required fields" });
      }

      const expiryTs = Math.floor(new Date(expiry).getTime() / 1000);
      const metadata = docs
        ? `ipfs://${serial}-${docs.name}`
        : `meta://${serial}|lot=${lot}|expiry=${expiry}`;
      const initialOwner = useOwner ? account : account;

      setToast({ type: "info", msg: "⏳ Sending transaction..." });

      const tx = await contract.registerBatch(
        serial,
        lot,
        name,
        expiryTs,
        metadata,
        initialOwner
      );
      await tx.wait();

      // Show summary immediately
      setLastBatch({
        id: "pending",
        serial,
        batchNo: lot,
        productName: name,
        expiry,
        manufacturer: account,
        verifyUrl: `https://verify.acthealth.au/batch/${lot}`,
        gs1Code: `GS1-${serial}`,
      });

    } catch (err) {
      console.error("Register failed:", err);
      setToast({ type: "err", msg: err.reason || err.message });
    }
  }

  function resetForm() {
    setName("");
    setLot("");
    setExpiry("");
    setSerial("");
    setDocs(null);
    setLastBatch(null);
  }

  return (
    <div className="card stack">
      <h2 className="card-title">Register Medicine Batch</h2>

      {lastBatch ? (
        <>
          <BatchSummary batch={lastBatch} />
          <div style={{ marginTop: 12, textAlign: "right" }}>
            <button className="btn secondary" onClick={resetForm}>
              ➕ Register Another
            </button>
          </div>
        </>
      ) : (
        <form className="form-grid" onSubmit={onRegister}>
          <div className="form-group">
            <label>Medicine Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amoxicillin 500mg"
            />
          </div>
          <div className="form-group">
            <label>Batch Number</label>
            <input
              className="input"
              value={lot}
              onChange={(e) => setLot(e.target.value)}
              placeholder="e.g. LOT-123"
            />
          </div>
          <div className="form-group">
            <label>Expiry Date</label>
            <input
              type="date"
              className="input"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Serial Number</label>
            <div className="input-row">
              <input
                className="input"
                value={serial}
                onChange={(e) => setSerial(e.target.value)}
                placeholder="Auto-generated or custom"
              />
              <button
                type="button"
                className="btn small secondary"
                onClick={() => setSerial("SN-" + Date.now())}
              >
                Auto
              </button>
            </div>
          </div>
          <div className="form-group">
            <label>Upload Docs (optional)</label>
            <input
              type="file"
              className="input"
              onChange={(e) => setDocs(e.target.files[0])}
            />
          </div>
          <div className="wallet-choice" style={{ marginTop: 12 }}>
            <label>
              <input
                type="radio"
                checked={useOwner}
                onChange={() => setUseOwner(true)}
              />
              Use connected wallet ({account?.slice(0, 6)}...{account?.slice(-4)})
            </label>
            <label>
              <input
                type="radio"
                checked={!useOwner}
                onChange={() => setUseOwner(false)}
              />
              Custom owner (not implemented yet)
            </label>
          </div>
          <button type="submit" className="btn primary" style={{ marginTop: 16 }}>
            Register
          </button>
        </form>
      )}
    </div>
  );
}
