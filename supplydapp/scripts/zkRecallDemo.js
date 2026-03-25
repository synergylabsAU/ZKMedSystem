/**
 * ACT Health Blockchain Pilot – ZK Recall Demo (Final Fix)
 * Author: Ankit Sitaula
 *
 * This version fixes the "action mismatch" revert by matching Solidity's
 * internal hash computation using abi.encodePacked(bytes32("RECALL"), ...).
 * Works cleanly on M1 Mac with Ganache + Truffle.
 */

const SupplyChain = artifacts.require("SupplyChain");
const { ethers } = require("ethers");

module.exports = async function (callback) {
  try {
    console.log("====================================================");
    console.log(" 🧠 ACT Health Blockchain Pilot – ZK Recall Demo");
    console.log("====================================================");

    const accounts = await web3.eth.getAccounts();
    const regulator = accounts[0];
    const sc = await SupplyChain.deployed();

    // Choose a valid batch that exists in your contract (e.g., #2)
    const batchId = 2;

    // ──────────────────────────────────────────────
    // Dummy proof parameters (ZKRecallGate always returns true)
    // ──────────────────────────────────────────────
    const a = ["0", "0"];
    const b = [
      ["0", "0"],
      ["0", "0"],
    ];
    const c = ["0", "0"];

    // ──────────────────────────────────────────────
    // Prepare recall reason and timestamp
    // ──────────────────────────────────────────────
    const reason = "Demo ZK Recall";
    const reasonHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(reason));
    const timestamp = Math.floor(Date.now() / 1000);

    // ──────────────────────────────────────────────
    // Compute the exact same hash Solidity computes:
    // keccak256(abi.encodePacked(bytes32("RECALL"), batchId, reasonHash, timestamp))
    // ──────────────────────────────────────────────
    const ACTION = ethers.utils.formatBytes32String("RECALL");
    const actionHash = ethers.utils.keccak256(
      ethers.utils.solidityPack(
        ["bytes32", "uint256", "bytes32", "uint256"],
        [ACTION, batchId, reasonHash, timestamp]
      )
    );

    console.log("\n📦 Attempting ZK Recall...");
    console.table({
      batchId,
      reasonHash,
      timestamp,
      actionHash,
    });

    // ──────────────────────────────────────────────
    // Execute the on-chain ZK recall
    // ──────────────────────────────────────────────
    const tx = await sc.recallByProof(
      batchId,
      a,
      b,
      c,
      [batchId, actionHash],
      reasonHash,
      timestamp,
      { from: regulator }
    );

    console.log("\n✅ ZK Recall executed successfully!");
    console.log("🔗 Transaction Hash:", tx.tx);

    // ──────────────────────────────────────────────
    // Verify new batch status
    // ──────────────────────────────────────────────
    const batch = await sc.getBatch(batchId);
    console.log(
      `\nℹ️  Batch #${batchId} new status:`,
      batch.status.toString(),
      "(expected '4' for Recalled)"
    );

    // ──────────────────────────────────────────────
    // Show latest on-chain recall event
    // ──────────────────────────────────────────────
    const events = await sc.getPastEvents("BatchRecalledZK", {
      fromBlock: 0,
      toBlock: "latest",
    });

    if (events.length > 0) {
      const last = events[events.length - 1];
      console.log("\n🧾 Last ZK Recall Event:");
      console.table({
        batchId: last.returnValues.batchId,
        regulator: last.returnValues.regulator,
        zkProofHash: last.returnValues.zkProofHash || "(dummy)",
      });
    } else {
      console.log("\n⚠️  No BatchRecalledZK events found.");
    }

    console.log("\n🎉 Demo completed successfully – ready for screenshots!");
    console.log("====================================================\n");
  } catch (err) {
    console.error("❌ ZK recall demo script failed:", err);
  }

  callback();
};
