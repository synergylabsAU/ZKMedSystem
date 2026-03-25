import { buildPoseidon } from "circomlibjs";

const secret = BigInt(process.argv[2] || 12345n);  // pass your secret on CLI
const poseidon = await buildPoseidon();
const F = poseidon.F;
const hash = poseidon([secret]);                   // leaf = Poseidon(secret)
console.log(F.toString(hash));                     // decimal string (matches snarkjs style)
