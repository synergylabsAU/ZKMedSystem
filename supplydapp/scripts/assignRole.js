const { ethers } = require("ethers");
const contractJson = require("../build/contracts/SupplyChain.json");

async function main() {
  // 1. Provider (Ganache default RPC)
  const provider = new ethers.providers.JsonRpcProvider("http://127.0.0.1:7545");

  // 2. ACT Health Admin wallet (private key must match 0x432a5F…)
  const owner = new ethers.Wallet(
    "0x379782d0b7c41a7d83591860afbe0812fe842e19015a3f197be6b30ede58a4aa",
    provider
  );

  // 3. Contract connection
  const networkId = Object.keys(contractJson.networks)[0];
  if (!networkId) {
    throw new Error("❌ No deployed network found in SupplyChain.json");
  }
  const contractAddress = contractJson.networks[networkId].address;
  const contract = new ethers.Contract(contractAddress, contractJson.abi, owner);

  console.log("⏳ Ensuring ACT Health admin has regulator role...");

  // 4. Assign regulator role to the ACT Health wallet
  const actHealthAddress = "0x432a5F33788F03734BDC93b3012e32BF364A01B8";

  const tx = await contract.setRegulator(actHealthAddress, true);
  await tx.wait();
  console.log(`✅ Regulator role assigned to ACT Health admin (${actHealthAddress})`);

  // 5. Verification
  console.log("\n🔍 Verifying roles...");
  console.log("Owner wallet (deployer):", owner.address);
  console.log("IsRegulator:", await contract.isRegulator(actHealthAddress));
}

main().catch((err) => {
  console.error("❌ Error:", err);
});
