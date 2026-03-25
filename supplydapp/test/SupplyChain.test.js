const SupplyChain = artifacts.require("SupplyChain");
const fs = require("fs");

contract("SupplyChain", accounts => {
  // We won’t assume which account is owner now
  const [ , regulator, manufacturer, wholesaler, pharmacy, patient] = accounts;
  let instance;
  let actualOwner;

  before(async () => {
    instance = await SupplyChain.deployed();

    // ✅ fetch actual owner from contract storage
    actualOwner = await instance.owner();

    // Assign roles using the true owner
    await instance.setManufacturer(manufacturer, true, { from: actualOwner });
    await instance.setWholesaler(wholesaler, true, { from: actualOwner });
    await instance.setPharmacy(pharmacy, true, { from: actualOwner });
    await instance.setRegulator(regulator, true, { from: actualOwner });
  });

  it("should run lifecycle using transactions.json", async () => {
    const rawData = fs.readFileSync("./test/transactions.json");
    const transactions = JSON.parse(rawData);

    for (let tx of transactions) {
      if (tx.action === "registerBatch") {
        const res = await instance.registerBatch(
          tx.serial,
          tx.batchNumber,
          tx.medicineName,
          tx.expiryDate,   // already a UNIX timestamp in fixed JSON
          tx.metadata,
          manufacturer,    // initial owner is manufacturer
          { from: manufacturer }
        );
        assert.equal(res.logs[0].event, "BatchRegistered");
      }

      if (tx.action === "shipBatch") {
        const id = await instance.getIdBySerial(tx.serial);
        const res = await instance.transferOwnership(
          id,
          wholesaler,
          "Shipped to wholesaler",
          { from: manufacturer }
        );
        assert.equal(res.logs[1].event, "StatusUpdated");
      }

      if (tx.action === "receiveBatch") {
        const id = await instance.getIdBySerial(tx.serial);
        const res = await instance.transferOwnership(
          id,
          pharmacy,
          "Received by pharmacy",
          { from: wholesaler }
        );
        assert.equal(res.logs[1].event, "StatusUpdated");
      }

      if (tx.action === "dispenseBatch") {
        const id = await instance.getIdBySerial(tx.serial);
        const res = await instance.dispenseMedicine(
          id,
          patient,
          "Dispensed to patient",
          { from: pharmacy }
        );
        assert.equal(res.logs[0].event, "MedicineDispensed");
      }

      if (tx.action === "recallBatch") {
        const id = await instance.getIdBySerial(tx.serial);
        const res = await instance.recallBatch(
          id,
          "Safety recall issued",
          { from: regulator }
        );
        assert.equal(res.logs[0].event, "BatchRecalled");
      }
    }
  });
});
