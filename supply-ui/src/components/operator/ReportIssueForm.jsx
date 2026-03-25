// src/components/operator/ReportIssueForm.jsx
import React, { useState } from "react";

export default function ReportIssueForm({ contract, account, setToast }) {
  const [batchId, setBatchId] = useState("");
  const [note, setNote] = useState("");

  async function submitIssue(e) {
    e.preventDefault();
    if (!batchId || !note) {
      setToast?.({ type: "err", msg: "Please enter batch ID and description" });
      return;
    }
    try {
      const tx = await contract.reportIssue(batchId, note);
      await tx.wait();
      setToast?.({ type: "ok", msg: `Issue reported for batch ${batchId}` });
      setBatchId("");
      setNote("");
    } catch (err) {
      console.error(err);
      setToast?.({ type: "err", msg: "Failed to report issue" });
    }
  }

  return (
    <form className="stack" onSubmit={submitIssue}>
      <label>
        Batch ID:
        <input
          type="text"
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
          placeholder="Enter batch ID"
        />
      </label>
      <label>
        Description:
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Describe the issue"
        />
      </label>
      <button type="submit" className="btn btn--primary">
        Submit Issue
      </button>
    </form>
  );
}
