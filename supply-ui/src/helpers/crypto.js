// src/helpers/hash.js
import { stableStringify } from "./utils";

// Convert ArrayBuffer → hex string
const hex = (buf) =>
  [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

// ====== SHA-256 helpers ======
export async function sha256Buf(ab) {
  try {
    const digest = await crypto.subtle.digest("SHA-256", ab);
    return hex(digest);
  } catch (err) {
    console.error("sha256Buf failed:", err);
    throw new Error("SHA-256 not supported in this environment");
  }
}

export async function sha256Text(text) {
  return sha256Buf(new TextEncoder().encode(text));
}

export async function sha256File(file) {
  return sha256Buf(await file.arrayBuffer());
}

export const makeCid = (shaHex) => `cid:sha256-${shaHex}`;

// ====== Metadata builder (CID + file hashes) ======
export async function buildMetadataCid({ name, type, quantity }, files = []) {
  const fileHashes = [];
  for (const f of files) {
    fileHashes.push({ name: f.name, sha256: await sha256File(f) });
  }

  const meta = { name, type, quantity, files: fileHashes };
  const metaStr = stableStringify(meta);
  const root = await sha256Text(metaStr);

  return {
    cid: makeCid(root),
    files: fileHashes,
    metaJson: meta,
    metaSha256: root,
  };
}

// ====== Export history as CSV ======
export function toCsv(rows) {
  const header = ["index", "timeISO", "from", "to", "note"].join(",");
  const body = rows.map((r, i) =>
    [
      i + 1, // 1-based index
      new Date(r.time).toISOString(),
      r.from,
      r.to,
      `"${(r.note || "").replace(/"/g, '""')}"`,
    ].join(",")
  );
  return [header, ...body].join("\n");
}
