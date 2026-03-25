// ====== UTIL ======

// Shorten Ethereum addresses or hashes
export const short = (a) =>
  !a ? "—" : String(a).startsWith("0x")
    ? a.slice(0, 6) + "…" + a.slice(-4)
    : a.slice(0, 10) + (a.length > 10 ? "…" : "");

// Generate pseudo-random serial (not cryptographically secure)
export const genSerial = () =>
  `SN-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

// Check if value is a number
export const isNum = (x) => /^\d+$/.test(String(x).trim());

// Deterministic JSON.stringify (sorts keys)
export function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(",")}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k]))
    .join(",")}}`;
}

// Return block explorer URL for a chainId
export function explorerFor(chainId) {
  const map = {
    1: "https://etherscan.io",
    5: "https://goerli.etherscan.io",
    11155111: "https://sepolia.etherscan.io",
    1337: null, // Ganache / Hardhat local chain
  };
  return map[chainId] || null;
}
