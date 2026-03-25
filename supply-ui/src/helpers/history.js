// src/helpers/history.js

// Load full transfer/ownership history for a batch
export async function loadHistory(contract, batchId) {
  if (!contract) return [];

  const batch = await contract.getBatch(batchId);
  const hc = Number(batch.historyCount || 0);

  if (hc === 0) return [];

  const hops = await contract.getHistoryRange(batchId, 0, hc);
  return hops.map((h, i) => ({
    idx: i + 1,
    from: h.from,
    to: h.to,
    time: new Date(Number(h.time) * 1000).toLocaleString(),
    note: h.note,
  }));
}
