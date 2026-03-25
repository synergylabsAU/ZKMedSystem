const SupplyChain = artifacts.require("SupplyChain");
const fs = require("fs");
const path = require("path");

module.exports = async function (deployer, network, accounts) {
  // Deploy SupplyChain
  await deployer.deploy(SupplyChain);
  const sc = await SupplyChain.deployed();
  const [deployerAccount, manufacturer, wholesaler, pharmacy, regulator] = accounts;

  console.log("==========================================");
  console.log("🚀 SupplyChain deployed!");
  console.log(" Network:", network);
  console.log(" Address:", sc.address);
  console.log(" Deployer:", deployerAccount);
  console.log("==========================================");

  // ✅ Copy ABI to frontend
  const srcPath = path.join(__dirname, "../build/contracts/SupplyChain.json");
  const destPath = path.join(
    __dirname,
    "../../supply-ui/src/abi/SupplyChain.json"
  );

  fs.copyFileSync(srcPath, destPath);
  console.log("✅ ABI copied to frontend:", destPath);

  // Use the unlocked local Ganache accounts so migrations work consistently.
  if (accounts.length < 5) {
    throw new Error("Expected at least 5 Ganache accounts for local role setup");
  }

  await sc.setManufacturer(manufacturer, true);
  await sc.setWholesaler(wholesaler, true);
  await sc.setPharmacy(pharmacy, true);
  await sc.setRegulator(regulator, true);

  console.log("✅ Roles assigned:");
  console.log("Manufacturer:", manufacturer);
  console.log("Wholesaler:", wholesaler);
  console.log("Pharmacy:", pharmacy);
  console.log("Regulator:", regulator);

  // ================== Assign company info ==================
  await sc.setCompanyInfo(manufacturer, "Pfizer Australia", "Sydney NSW", "LIC-MAN-001", { from: regulator });
  await sc.setCompanyInfo(wholesaler, "Sigma Healthcare", "Melbourne VIC", "LIC-WHO-123", { from: regulator });
  await sc.setCompanyInfo(pharmacy, "Amcal Pharmacy Canberra", "Canberra ACT", "LIC-PHA-789", { from: regulator });
  await sc.setCompanyInfo(regulator, "ACT Health", "Canberra ACT", "LIC-REG-001", { from: regulator });

  console.log("✅ Company info set for all participants");
};
