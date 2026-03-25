// contracts/IZKVerifier.sol
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

// Minimal interface for a Groth16 verifier (from snarkjs export)
interface IZKVerifier {
    function verifyProof(
        uint[2] calldata a,
        uint[2][2] calldata b,
        uint[2] calldata c,
        uint[] calldata publicSignals
    ) external view returns (bool);
}
