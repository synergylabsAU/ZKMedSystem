const SupplyChain = artifacts.require("SupplyChain");
const ZKRecallGate = artifacts.require("ZKRecallGate");

module.exports = async function (deployer) {
  const sc = await SupplyChain.deployed();

  // Deploy ZKRecallGate (demo mode, no constructor params)
  await deployer.deploy(ZKRecallGate);
  const gate = await ZKRecallGate.deployed();

  // Link SupplyChain to the gate
  await sc.setZkGate(gate.address);

  console.log("✅ ZKRecallGate deployed at:", gate.address);
  console.log("✅ SupplyChain linked to ZKRecallGate");
};
