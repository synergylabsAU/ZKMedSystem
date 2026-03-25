// src/helpers/zk.js
import { keccak256, toUtf8Bytes, hexlify, randomBytes } from "ethers";

export function makeSalt(len = 16) {
  return hexlify(randomBytes(len));
}

export function commitmentFrom(secret, salt) {
  if (!secret || !salt) return null;
  return keccak256(toUtf8Bytes(`${salt}|${secret}`));
}

export function makeChallenge() {
  const ts = Date.now().toString();
  const nonce = hexlify(randomBytes(8));
  return `ACTH_ZK_CHALLENGE::${ts}::${nonce}`;
}

export function buildProof({ address, commitment, challenge, signature }) {
  return {
    scheme: "ACTH-DEMO-ZK-v1",
    address,
    commitment,
    challenge,
    signature,
    createdAt: new Date().toISOString(),
  };
}

export function verifyProofLocal(proof) {
  return (
    proof &&
    proof.scheme === "ACTH-DEMO-ZK-v1" &&
    typeof proof.address === "string" &&
    typeof proof.commitment === "string" &&
    typeof proof.challenge === "string" &&
    typeof proof.signature === "string"
  );
}
