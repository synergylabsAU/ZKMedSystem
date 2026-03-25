// src/components/operator/BatchSummary.jsx
import React from "react";
import QRCode from "react-qr-code";
import Barcode from "react-barcode";

export default function BatchSummary({ batch }) {
  if (!batch) return null;

  const {
    id,
    productName,
    batchNo,
    serial,
    expiry,
    manufacturer,
    verifyUrl,
    gs1Code,
  } = batch;

  return (
    <div className="batch-summary card stack">
      {/* Header */}
      <div className="batch-header">
        <h2>✅ Batch Registered</h2>
        <span className="batch-id">ID: {id}</span>
      </div>

      {/* Layout */}
      <div className="batch-layout">
        {/* Left side: details */}
        <div className="summary-card">
          <p>
            <strong>Product:</strong> {productName}
          </p>
          <p>
            <strong>Batch No:</strong> {batchNo}
          </p>
          <p>
            <strong>Serial:</strong> {serial}
          </p>
          <p>
            <strong>Expiry:</strong> {expiry}
          </p>
          <p>
            <strong>Manufacturer:</strong> {manufacturer}
            <span className="manu-badge">Verified</span>
          </p>
        </div>

        {/* Right side: codes */}
        <div className="codes">
          <div className="code-box">
            <h3>QR Code (Verification)</h3>
            <QRCode value={verifyUrl} size={110} />
            <p>{verifyUrl}</p>
          </div>

          <div className="code-box">
            <h3>Barcode</h3>
            <Barcode value={gs1Code || batchNo} height={50} width={1.5} />
            <p>{gs1Code ? `GS1: ${gs1Code}` : `Batch: ${batchNo}`}</p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="batch-actions">
        <button className="btn primary" onClick={() => window.print()}>
          🖨️ Print
        </button>
        <button
          className="btn secondary"
          onClick={() => {
            const dataStr =
              "data:text/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(batch, null, 2));
            const link = document.createElement("a");
            link.href = dataStr;
            link.download = `batch-${batchNo}.json`;
            link.click();
          }}
        >
          📥 Download JSON
        </button>
      </div>
    </div>
  );
}
