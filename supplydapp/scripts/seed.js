// scripts/seed.js
// Usage: truffle exec scripts/seed.js --network development
const SupplyChain = artifacts.require("SupplyChain");

function roleName(a, roles) {
  if (roles.isManufacturer[a]) return "MANUFACTURER";
  if (roles.isDistributor[a])  return "DISTRIBUTOR";
  if (roles.isRetailer[a])     return "RETAILER";
  if (roles.isRegulator[a])    return "REGULATOR";
  return "UNKNOWN";
}

module.exports = async function (callback) {
  try {
    const sc = await SupplyChain.deployed();
    const accounts = await web3.eth.getAccounts();

    const owner        = accounts[0];
    const manufacturer = accounts[1];
    const distributor  = accounts[2];
    const retailer     = accounts[3];
    const regulator    = accounts[4];
    const buyer        = accounts[5];

    // --- Grant roles (idempotent) ---
    await sc.setManufacturer(manufacturer, true, {from: owner});
    await sc.setDistributor(distributor,   true, {from: owner});
    await sc.setRetailer(retailer,         true, {from: owner});
    await sc.setRegulator(regulator,       true, {from: owner});

    // helper to mint a product with unique serial
    const makeSerial = (suffix) =>
      `SN-${Date.now()}-${Math.random().toString(36).slice(2,7).toUpperCase()}-${suffix}`;

    const products = [
      { name: "Laptop X200",   serial: makeSerial("X200") },
      { name: "Phone A13 Pro", serial: makeSerial("A13P") },
      { name: "Headset H7",    serial: makeSerial("H7")   },
    ];

    const created = [];

    for (const p of products) {
      const meta = `ipfs://cid-${p.serial}`;
      const tx = await sc.registerProduct(p.serial, p.name, meta, distributor, {from: manufacturer});
      const log = tx.logs.find(l => l.event === "ProductRegistered");
      const pid = log.args.productId.toNumber();
      created.push({ pid, serial: p.serial, name: p.name });
    }

    // Do a short lifecycle on the first product to have something “alive”
    if (created.length) {
      const { pid } = created[0];
      await sc.transferOwnership(pid, retailer, "To retail",         {from: distributor});
      await sc.updateStatus(pid, 2, "Stored in backroom",            {from: retailer}); // 2 = Stored
      await sc.transferOwnership(pid, buyer, "Sold",                 {from: retailer});
      await sc.activateWarranty(pid,                                  {from: buyer});
      // Leave recall for the live demo (optional), or uncomment:
      // await sc.recallProduct(pid, "Safety notice",                  {from: regulator});
    }

    // Print summary for copy/paste into your slide/demo notes
    console.log("=== Seed Complete ===");
    console.log("Deployed at:", sc.address);
    console.log("Created products:");
    for (const p of created) {
      console.log(` - pid=${p.pid}  serial=${p.serial}  name="${p.name}"`);
    }

    // Quick verify lines users can copy in truffle console
    if (created.length) {
      const p0 = created[0];
      console.log("\nQuick verify commands:");
      console.log(`pid = ${p0.pid}`);
      console.log(`serial = "${p0.serial}"`);
      console.log(`sc.verifyProduct(pid).then(v => console.log(v.serial, ["Created","InTransit","Stored","AtRetail","Sold","Recalled"][v.status.toNumber()]));`);
      console.log(`sc.getIdBySerial(serial).then(id => console.log("id:", id.toNumber()));`);
    }

    callback();
  } catch (err) {
    console.error("Seed failed:", err);
    callback(err);
  }
};

