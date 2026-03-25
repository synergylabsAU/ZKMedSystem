// src/helpers/hash.js
import { stableStringify } from "./utils";

const hex = (buf) =>
  [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

export async function sha256Buf(ab) {
  const digest = await crypto.subtle.digest("SHA-256", ab);
  return hex(digest);
}
export async function sha256Text(text) {
  return sha256Buf(new TextEncoder().encode(text));
}
export async function sha256File(file) {
  return sha256Buf(await file.arrayBuffer());
}
export const makeCid = (shaHex) => `cid:sha256-${shaHex}`;

export async function buildMetadataCid({ name, type, quantity }, files) {
  const fileHashes = [];
  for (const f of files || [])
    fileHashes.push({ name: f.name, sha256: await sha256File(f) });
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
