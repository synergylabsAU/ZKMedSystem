/**
 * zkRecallDemo.test.js
 * Author: Ankit Sitaula
 * Project: ACT Health Blockchain Pilot
 *
 * ✅ Automatically detects on-chain owner to fix “not owner” reverts
 * ✅ Tests full Zero-Knowledge recall flow using dummy proof
 * ✅ Validates batch registration, event emission, and status = 4 (Recalled)
 */

const SupplyChain = artifacts.require("SupplyChain");
const ZKRecallGate = artifacts.require("ZKRecallGate");
const { ethers } = require("ethers");

contract("ACT Health ZK Recall Demo", (accounts) => {
  const [acc0, acc1, acc2, acc3] = accounts;
  const manufacturer = acc1;
  const regulator = acc2;
  const pharmacy = acc3;
  let sc;
  let zk;
  let owner;

  before(async () => {
    sc = await SupplyChain.deployed();
    zk = await ZKRecallGate.deployed();

    // --- Detect actual owner from contract ---
    owner = await sc.owner();
    console.log("⚙️  On-chain owner:", owner);

    // --- Assign roles using the real owner ---
    await sc.setManufacturer(manufacturer, true, { from: owner });
    await sc.setRegulator(regulator, true, { from: owner });
    await sc.setPharmacy(pharmacy, true, { from: owner });

    // --- Link ZKRecallGate contract ---
    await sc.setZkGate(zk.address, { from: owner });
  });

  it("should register a new batch successfully", async () => {
    const tx = await sc.registerBatch(
      "SERIAL_ACT001",
      "BATCH001",
      "TestMedicine",
      1759804458, // dummy expiry
      "QmFakeMetadata",
      pharmacy,
      { from: manufacturer }
    );

    assert.ok(tx.receipt.status, "❌ Batch registration failed");
    const batch = await sc.getBatch(1);
    assert.equal(batch.name, "TestMedicine", "Batch name mismatch");
    console.log("✅ Batch registered:", batch.name);
  });

  it("should execute ZK recall successfully", async () => {
    const batchId = 1;

    // Dummy proof values (ZKRecallGate always returns true in demo)
    const a = ["0", "0"];
    const b = [
      ["0", "0"],
      ["0", "0"],
    ];
    const c = ["0", "0"];

    const reason = "Demo ZK Recall";
    const reasonHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(reason));
    const timestamp = Math.floor(Date.now() / 1000);

    // Must match Solidity's encoding:
    // keccak256(abi.encodePacked("RECALL", batchId, reasonHash, timestamp))
    const actionHash = ethers.utils.keccak256(
      ethers.utils.solidityPack(
        ["string", "uint256", "bytes32", "uint256"],
        ["RECALL", batchId, reasonHash, timestamp]
      )
    );

    // Execute recall as regulator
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

    assert.ok(tx.receipt.status, "❌ ZK recall transaction failed");

    // Verify event emitted
    const event = tx.logs.find((l) => l.event === "BatchRecalledZK");
    assert.ok(event, "❌ BatchRecalledZK event not emitted");

    console.log("\n🧾 ZK Recall Event Data:");
    console.table({
      batchId: event.args.batchId.toString(),
      reasonHash: event.args.reasonHash,
      timestamp: event.args.timestamp.toString(),
      actionHash: event.args.actionHash,
    });

    // Verify batch status == 4 (Recalled)
    const batch = await sc.getBatch(batchId);
    const status = batch.status.toNumber();
    assert.equal(status, 4, "❌ Batch status is not Recalled (4)");

    console.log("✅ Batch", batchId, "status confirmed as Recalled (4)");
  });
});
