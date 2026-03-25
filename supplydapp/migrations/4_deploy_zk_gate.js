const SupplyChain = artifacts.require("SupplyChain");
const ZKRecallGate = artifacts.require("ZKRecallGate");

module.exports = async function (deployer) {
  const sc = await SupplyChain.deployed();

  // Replace or redeploy ZKRecallGate
  await deployer.deploy(ZKRecallGate);
  const gate = await ZKRecallGate.deployed();

  // Link SupplyChain to new gate
  await sc.setZkGate(gate.address);

  console.log("✅ ZKRecallGate deployed at:", gate.address);
  console.log("✅ SupplyChain linked to ZKRecallGate (via 4_deploy_zk_gate.js)");
};
