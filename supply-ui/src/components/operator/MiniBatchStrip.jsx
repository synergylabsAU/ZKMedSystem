import React from "react";
import QRCode from "react-qr-code";

export default function MiniBatchStrip({ batch }) {
  if (!batch) return null;

  return (
    <div className="batch-strip">
      {/* QR Thumbnail */}
      <div className="strip-qr">
        <QRCode value={batch.verifyUrl} size={40} />
      </div>

      {/* Info */}
      <div className="strip-info">
        <div className="title">{batch.productName}</div>
        <div className="subtitle">
          Batch: {batch.batchNo} | Serial: {batch.serial}
        </div>
      </div>

      {/* Status Badge */}
      <div className={`strip-status success`}>
        Active
      </div>
    </div>
  );
}
