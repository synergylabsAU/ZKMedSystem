import React from "react";
import QRCode from "react-qr-code";
import Barcode from "react-barcode";

export default function CodeBadge({ batchNo, verifyUrl, gs1Code, type = "qr", size = 60 }) {
  if (type === "qr") {
    return (
      <div style={{ textAlign: "center" }}>
        <QRCode value={verifyUrl || batchNo} size={size} />
      </div>
    );
  }

  if (type === "barcode") {
    return (
      <div style={{ textAlign: "center" }}>
        <Barcode value={gs1Code || batchNo} height={size} />
      </div>
    );
  }

  return null;
}
