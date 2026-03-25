const { ethers } = require("ethers");
const contractJson = require("../build/contracts/SupplyChain.json");

async function main() {
  // 1. Provider (Ganache RPC)
  const provider = new ethers.providers.JsonRpcProvider("http://127.0.0.1:7545");

  // 2. Pick any wallet (doesn't need to be the deployer just to read owner())
  const tempWallet = new ethers.Wallet(
    "0x8446fe00ce1eb7fd7c9861d193cf305d17c6c6b7f86f5dfcdaa3b373ebd07ad", // can be any Ganache private key
    provider
  );

  // 3. Connect contract
  const networkId = Object.keys(contractJson.networks)[0];
  if (!networkId) {
    throw new Error("❌ No deployed network found in SupplyChain.json");
  }
  const contractAddress = contractJson.networks[networkId].address;
  const contract = new ethers.Contract(contractAddress, contractJson.abi, tempWallet);

  // 4. Query owner()
  const ownerAddr = await contract.owner();
  console.log("👑 Contract Owner is:", ownerAddr);
}

main().catch((err) => {
  console.error("❌ Error:", err);
});
