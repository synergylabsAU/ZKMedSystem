// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./ZKRecallGate.sol";

/// ACT Health Medicine Supply Chain Smart Contract
/// Roles: Manufacturer, Wholesaler, Pharmacy, Regulator (ACT Health)
/// Lifecycle: Created → InTransit → AtPharmacy → Dispensed → Recalled
contract SupplyChain {
    /* ------------------------- ownership ------------------------- */
    address public owner;
    modifier onlyOwner() { require(msg.sender == owner, "not owner"); _; }

    constructor() { owner = msg.sender; }

    /* ---------------------------- roles -------------------------- */
    mapping(address => bool) public isManufacturer;
    mapping(address => bool) public isWholesaler;
    mapping(address => bool) public isPharmacy;
    mapping(address => bool) public isRegulator; // ACT Health

    function setManufacturer(address a, bool v) external onlyOwner { isManufacturer[a] = v; }
    function setWholesaler  (address a, bool v) external onlyOwner { isWholesaler[a]   = v; }
    function setPharmacy    (address a, bool v) external onlyOwner { isPharmacy[a]     = v; }
    function setRegulator   (address a, bool v) external onlyOwner { isRegulator[a]    = v; }

    /* ------------------------ company info ----------------------- */
    struct CompanyInfo {
        string name;
        string location;
        string licenseId;
        bool exists;
    }

    mapping(address => CompanyInfo) public companyInfos;

    event CompanyInfoUpdated(address indexed user, string name, string location, string licenseId);
    event CompanyInfoRevoked(address indexed user);

    modifier onlyRegulatorRole() {
        require(isRegulator[msg.sender], "only regulator");
        _;
    }

    function setCompanyInfo(
        address user,
        string calldata name,
        string calldata location,
        string calldata licenseId
    ) external onlyRegulatorRole {
        companyInfos[user] = CompanyInfo(name, location, licenseId, true);
        emit CompanyInfoUpdated(user, name, location, licenseId);
    }

    function getCompanyInfo(address user)
        external view
        returns (string memory name, string memory location, string memory licenseId, bool exists)
    {
        CompanyInfo memory info = companyInfos[user];
        return (info.name, info.location, info.licenseId, info.exists);
    }

    function revokeCompanyInfo(address user) external onlyRegulatorRole {
        require(companyInfos[user].exists, "no company info set");
        delete companyInfos[user];
        emit CompanyInfoRevoked(user);
    }

    /* ------------------------ lifecycle -------------------------- */
    enum Status { Created, InTransit, AtPharmacy, Dispensed, Recalled }

    struct Hop {
        address from;
        address to;
        uint256 time;
        string note;
    }

    struct Batch {
        bool exists;
        uint256 id;
        string serial;
        string batchNo;
        string name;
        uint256 expiry;
        address currentOwner;
        address manufacturer;
        uint256 createdAt;
        Status status;
        string metadataHash;
        uint256 historyCount;
        mapping(uint256 => Hop) history;
    }

    uint256 public nextId = 1;
    mapping(uint256 => Batch) private batches;
    mapping(string => uint256) private idBySerial;

    /* --------------------------- events -------------------------- */
    event BatchRegistered(uint256 indexed batchId, string serial, string batchNo, address indexed manufacturer);
    event OwnershipTransferred(uint256 indexed batchId, address indexed from, address indexed to);
    event StatusUpdated(uint256 indexed batchId, Status status, string note);
    event MedicineDispensed(uint256 indexed batchId, address indexed pharmacy, address indexed patient);
    event BatchRecalled(uint256 indexed batchId, string note, address indexed by);

    // ✅ Updated ZK event (4 params)
    event BatchRecalledZK(
        uint256 indexed batchId,
        bytes32 reasonHash,
        uint256 timestamp,
        uint256 actionHash
    );

    /* --------------------------- helpers ------------------------- */
    modifier onlyBatchOwner(uint256 id) {
        require(batches[id].exists, "batch not found");
        require(batches[id].currentOwner == msg.sender, "not owner");
        _;
    }

    /* ------------------------ zk integration --------------------- */
    ZKRecallGate public zkGate;

    function setZkGate(address gate) external onlyOwner {
        zkGate = ZKRecallGate(gate);
    }

    /* --------------------------- actions ------------------------- */

    function registerBatch(
        string calldata serial,
        string calldata batchNo,
        string calldata name,
        uint256 expiry,
        string calldata metadataHash,
        address initialOwner
    ) external returns (uint256 batchId) {
        require(isManufacturer[msg.sender], "only manufacturer");
        require(bytes(serial).length > 0, "serial required");
        require(initialOwner != address(0), "invalid owner");
        require(idBySerial[serial] == 0, "serial exists");

        batchId = nextId++;
        Batch storage b = batches[batchId];
        b.exists = true;
        b.id = batchId;
        b.serial = serial;
        b.batchNo = batchNo;
        b.name = name;
        b.expiry = expiry;
        b.currentOwner = initialOwner;
        b.manufacturer = msg.sender;
        b.createdAt = block.timestamp;
        b.status = Status.Created;
        b.metadataHash = metadataHash;

        b.history[b.historyCount++] = Hop({
            from: msg.sender, to: initialOwner, time: block.timestamp, note: "Registered"
        });

        idBySerial[serial] = batchId;

        emit BatchRegistered(batchId, serial, batchNo, msg.sender);
        emit OwnershipTransferred(batchId, msg.sender, initialOwner);
        emit StatusUpdated(batchId, Status.Created, "Registered");
    }

    function transferOwnership(uint256 id, address to, string calldata userNote)
        external onlyBatchOwner(id)
    {
        require(to != address(0), "invalid recipient");
        require(to != msg.sender, "self-transfer");
        Batch storage b = batches[id];
        require(b.status != Status.Recalled, "recalled");

        address from = b.currentOwner;
        b.currentOwner = to;

        string memory companyName = companyInfos[to].exists ? companyInfos[to].name : "Unknown";
        string memory baseNote;

        if (isWholesaler[to]) {
            b.status = Status.InTransit;
            baseNote = string(abi.encodePacked("In Transit -> Wholesaler (", companyName, ")"));
        } else if (isPharmacy[to]) {
            b.status = Status.AtPharmacy;
            baseNote = string(abi.encodePacked("In Transit -> Pharmacy (", companyName, ")"));
        } else {
            b.status = Status.Dispensed;
            baseNote = "Dispensed to Patient";
        }

        string memory finalNote = bytes(userNote).length > 0
            ? string(abi.encodePacked(baseNote, " | ", userNote))
            : baseNote;

        b.history[b.historyCount++] = Hop({ from: from, to: to, time: block.timestamp, note: finalNote });

        emit OwnershipTransferred(id, from, to);
        emit StatusUpdated(id, b.status, finalNote);

        if (b.status == Status.Dispensed) {
            emit MedicineDispensed(id, from, to);
        }
    }

    function dispenseMedicine(uint256 id, address patient, string calldata note)
        external onlyBatchOwner(id)
    {
        require(isPharmacy[msg.sender], "only pharmacy");
        require(patient != address(0), "invalid patient");
        Batch storage b = batches[id];
        require(b.status != Status.Recalled, "recalled");

        address from = b.currentOwner;
        b.currentOwner = patient;
        b.status = Status.Dispensed;

        b.history[b.historyCount++] = Hop({ from: from, to: patient, time: block.timestamp, note: note });

        emit MedicineDispensed(id, from, patient);
        emit OwnershipTransferred(id, from, patient);
        emit StatusUpdated(id, Status.Dispensed, note);
    }

    /* --------------------- recall (legacy + zk) ------------------ */

    function _recallBatchInternal(uint256 id, string memory note, address by) internal {
        Batch storage b = batches[id];
        require(b.exists, "batch not found");

        b.status = Status.Recalled;
        b.history[b.historyCount++] = Hop({
            from: by, to: b.currentOwner, time: block.timestamp, note: note
        });

        emit BatchRecalled(id, note, by);
        emit StatusUpdated(id, Status.Recalled, note);
    }

    function recallBatch(uint256 id, string calldata note) external {
        Batch storage b = batches[id];
        require(b.exists, "batch not found");
        require(isRegulator[msg.sender] || msg.sender == b.manufacturer, "not allowed");

        _recallBatchInternal(id, note, msg.sender);
    }

    // ✅ ZK recall (2 signals: batchId + actionHash)
    function recallByProof(
        uint256 batchId,
        uint[2] calldata a,
        uint[2][2] calldata b,
        uint[2] calldata c,
        uint[2] calldata pubSignals,
        bytes32 reasonHash,
        uint256 timestamp
    ) external {
        require(address(zkGate) != address(0), "ZK gate not set");
        require(pubSignals.length == 2, "expected 2 signals");
        require(pubSignals[0] == batchId, "batch mismatch");

        bytes32 actionHash = keccak256(
            abi.encodePacked("RECALL", batchId, reasonHash, timestamp)
        );
        require(pubSignals[1] == uint256(actionHash), "action mismatch");

        bool ok = zkGate.verifyRecallProof(a, b, c, pubSignals);
        require(ok, "invalid ZK proof");

        _recallBatchInternal(batchId, "ZK Recall", address(this));

        // ✅ Only 4 params now
        emit BatchRecalledZK(batchId, reasonHash, timestamp, pubSignals[1]);
    }

    /* -------------------------- readers -------------------------- */

    function getBatch(uint256 id)
        external view
        returns (
            string memory serial,
            string memory batchNo,
            string memory name,
            uint256 expiry,
            address currentOwner,
            address manufacturer,
            uint256 createdAt,
            Status status,
            string memory metadataHash,
            uint256 historyCount
        )
    {
        Batch storage b = batches[id];
        require(b.exists, "not found");
        return (b.serial, b.batchNo, b.name, b.expiry, b.currentOwner, b.manufacturer,
                b.createdAt, b.status, b.metadataHash, b.historyCount);
    }

    function getHop(uint256 id, uint256 index)
        external view returns (address from, address to, uint256 time, string memory note)
    {
        Batch storage b = batches[id];
        require(b.exists, "not found");
        require(index < b.historyCount, "oob");
        Hop storage h = b.history[index];
        return (h.from, h.to, h.time, h.note);
    }

    function getHistoryRange(uint256 id, uint256 start, uint256 count)
        external view returns (Hop[] memory out)
    {
        Batch storage b = batches[id];
        require(b.exists, "not found");
        require(start < b.historyCount, "start oob");
        uint256 n = b.historyCount - start;
        if (n > count) n = count;
        out = new Hop[](n);
        for (uint256 i = 0; i < n; i++) {
            Hop storage h = b.history[start + i];
            out[i] = Hop({ from: h.from, to: h.to, time: h.time, note: h.note });
        }
    }

    function getIdBySerial(string calldata serial) external view returns (uint256) {
        return idBySerial[serial];
    }

    function verifyBatch(uint256 id)
        external view
        returns (bool exists_, string memory serial, Status status, address manufacturer, address currentOwner, string memory batchNo, uint256 expiry)
    {
        Batch storage b = batches[id];
        if (!b.exists) return (false, "", Status.Created, address(0), address(0), "", 0);
        return (true, b.serial, b.status, b.manufacturer, b.currentOwner, b.batchNo, b.expiry);
    }
    
    function getNextBatchId() external view returns (uint256) {
        return nextId;
    }
}
