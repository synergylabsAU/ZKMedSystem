// scripts/setManufacturer.js
const { ethers } = require("hardhat");

async function main() {
  // 👉 Replace with your deployed contract address
  const CONTRACT_ADDRESS = "0xF8E8fF3e10a0df41102B8E036051889211A27E3E";

  // 👉 Replace with your actual wallet address
  const MANUFACTURER = "0xcFf4...8744";

  // Attach to deployed contract
  const SupplyChain = await ethers.getContractFactory("SupplyChain");
  const contract = SupplyChain.attach(CONTRACT_ADDRESS);

  console.log(`🔑 Setting ${MANUFACTURER} as Manufacturer...`);

  const tx = await contract.setManufacturer(MANUFACTURER, true);
  await tx.wait();

  console.log(`✅ Success! ${MANUFACTURER} is now a Manufacturer.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
