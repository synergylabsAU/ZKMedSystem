// ====== LOCAL REGISTRY ======
export const Registry = {
  key: "sc.registry.v2",

  // Load from localStorage
  load() {
    try {
      return JSON.parse(localStorage.getItem(this.key) || "[]");
    } catch {
      return [];
    }
  },

  // Save to localStorage
  save(rows) {
    localStorage.setItem(this.key, JSON.stringify(rows));
  },

  // Insert or update a batch record
  upsert(row) {
    if (!row || !row.batchId) return; // defensive: must have batchId

    const rows = this.load();
    const i = rows.findIndex((r) => r.batchId === row.batchId);

    if (i >= 0) {
      rows[i] = { ...rows[i], ...row }; // update existing
    } else {
      rows.unshift(row); // add new at top
    }

    this.save(rows);
  },
};
