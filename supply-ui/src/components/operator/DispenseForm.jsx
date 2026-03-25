import React, { useState } from "react";
import { STATUS_LABELS } from "../../helpers/constants";

export default function DispenseForm({ contract, account, setToast, saveSaleMetadata }) {
  const [serial, setSerial] = useState("");
  const [patient, setPatient] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [note, setNote] = useState("");
  const [quantity, setQuantity] = useState("");
  const [product, setProduct] = useState(null);

  const DUMMY_POS = "0x000000000000000000000000000000000000dEaD";

  // 🔍 Lookup batch by Serial
  async function lookupProduct() {
    try {
      if (!serial) return;
      const id = Number(await contract.getIdBySerial(serial));
      if (id === 0) {
        setToast({ type: "err", msg: "No batch found with that Serial" });
        return setProduct(null);
      }

      const b = await contract.getBatch(id);
      setProduct({
        id,
        serial: b[0],
        batchNo: b[1],
        name: b[2],
        expiry: new Date(Number(b[3]) * 1000).toLocaleDateString(),
        owner: b[4],
        manufacturer: b[5],
        createdAt: new Date(Number(b[6]) * 1000).toLocaleDateString(),
        status: STATUS_LABELS[Number(b[7])] || b[7],
      });
    } catch (err) {
      console.error("Lookup error:", err);
      setToast({ type: "err", msg: "Lookup failed" });
    }
  }

  // 💊 Record a Sale
  async function onDispense() {
    try {
      if (!serial) return setToast({ type: "err", msg: "Enter Serial first" });
      const id = Number(await contract.getIdBySerial(serial));
      if (id === 0) return setToast({ type: "err", msg: "Batch not found" });
      if (!quantity || Number(quantity) <= 0) {
        return setToast({ type: "err", msg: "Enter valid quantity" });
      }

      const patientAddress = patient || DUMMY_POS;
      const tx = await contract.dispenseMedicine(id, patientAddress, note || "POS Sale");
      await tx.wait();

      if (saveSaleMetadata) {
        await saveSaleMetadata(tx.hash, {
          batchId: id,
          serial,
          email: email || null,
          phone: phone || null,
          receipt: receipt || null,
        });
      }

      setToast({ type: "ok", msg: `✅ Sale recorded for ${product?.name || "Batch"} #${id}` });

      // reset
      setSerial(""); setPatient(""); setEmail(""); setPhone("");
      setReceipt(null); setNote(""); setQuantity(""); setProduct(null);
    } catch (err) {
      console.error("Dispense error:", err);
      setToast({ type: "err", msg: err.reason || err.message || "Sale failed" });
    }
  }

  return (
    <div className="card stack">
      <h2>Pharmacy Console</h2>

      <div style={{ display: "flex", gap: "20px", alignItems: "flex-start" }}>
        {/* Left column: form */}
        <div style={{ flex: 1 }}>
          {/* Serial */}
          <div className="form-group">
            <label>Batch Serial</label>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                className="input"
                placeholder="Enter Serial (SN-xxx)"
                value={serial}
                onChange={(e) => setSerial(e.target.value)}
              />
              <button className="btn btn--dark" onClick={lookupProduct}>🔍 Lookup</button>
            </div>
          </div>

          {/* Wallet + Email */}
          <div style={{ display: "flex", gap: "12px" }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Patient Wallet</label>
              <input
                className="input"
                placeholder="0x... / leave blank for POS sale"
                value={patient}
                onChange={(e) => setPatient(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Email</label>
              <input
                className="input"
                type="email"
                placeholder="name@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          {/* Phone + Note */}
          <div style={{ display: "flex", gap: "12px" }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Phone</label>
              <input
                className="input"
                type="tel"
                placeholder="+61..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Note</label>
              <input
                className="input"
                placeholder="Dispensed, POS Ref, etc."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>

          {/* Quantity */}
          <div className="form-group">
            <label>Quantity</label>
            <input
              className="input"
              type="number"
              placeholder="e.g. 2"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>

          {/* Receipt */}
          <div className="form-group">
            <label>Receipt (optional)</label>
            <label className="upload-btn">
              📎 Attach File
              <input
                type="file"
                accept="image/*,.pdf"
                style={{ display: "none" }}
                onChange={(e) => setReceipt(e.target.files[0])}
              />
            </label>
            {receipt && <p className="note">Attached: {receipt.name}</p>}
          </div>

          {/* Confirm */}
          <button className="btn btn--primary" style={{ marginTop: "12px" }} onClick={onDispense}>
            ✅ Confirm Sale
          </button>
        </div>

        {/* Right column: product details */}
        {product && (
          <div className="product-card" style={{ flex: 1 }}>
            <h3 className="product-title">{product.name}</h3>
            <div className="grid-details">
              <div className="label">Serial:</div><div>{product.serial}</div>
              <div className="label">Batch No:</div><div>{product.batchNo}</div>
              <div className="label">Manufacturer:</div><div>{product.manufacturer}</div>
              <div className="label">Owner:</div><div>{product.owner}</div>
              <div className="label">Created:</div><div>{product.createdAt}</div>
              <div className="label">Expiry:</div><div>{product.expiry}</div>
              <div className="label">Status:</div>
              <div>
                <span className={`status-badge ${
                  product.status === "Recalled"
                    ? "danger"
                    : product.status === "At Pharmacy"
                    ? "success"
                    : "warning"
                }`}>
                  {product.status}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
