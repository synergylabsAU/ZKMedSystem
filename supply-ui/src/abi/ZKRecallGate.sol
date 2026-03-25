// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/// Demo ZK Recall Gate (stubbed verifier)
/// For production: replace with real Groth16 Verifier integration
contract ZKRecallGate {
    address public owner;

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    /// 🚨 DEMO MODE: Always returns true
    function verifyRecallProof(
        uint[2] calldata a,
        uint[2][2] calldata b,
        uint[2] calldata c,
        uint[2] calldata pubSignals
    ) external pure returns (bool) {
        // silence unused warnings
        a; b; c; pubSignals;
        return true;
    }
}
