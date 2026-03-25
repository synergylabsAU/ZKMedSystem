// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19; // keep 0.8.19 for Ganache + London EVM

contract SupplyChain {
    // --- ownership / role admin ---
    address public owner;
    modifier onlyOwner() { require(msg.sender == owner, "not owner"); _; }

    constructor() {
        owner = msg.sender;
        isManufacturer[msg.sender] = true; // deployer is default Manufacturer
        isRegulator[msg.sender] = true;    // optional: deployer also Regulator
    }

    // --- roles ---
    mapping(address => bool) public isManufacturer;
    mapping(address => bool) public isDistributor;
    mapping(address => bool) public isRetailer;
    mapping(address => bool) public isRegulator;

    function setManufacturer(address a, bool v) external onlyOwner { isManufacturer[a] = v; }
    function setDistributor(address a, bool v)  external onlyOwner { isDistributor[a]  = v; }
    function setRetailer(address a, bool v)     external onlyOwner { isRetailer[a]     = v; }
    function setRegulator(address a, bool v)    external onlyOwner { isRegulator[a]    = v; }

    // --- lifecycle ---
    enum Status { Created, InTransit, Stored, AtRetail, Sold, Recalled, Quarantined, Rejected }

    struct Hop {
        address from;
        address to;
        uint256 time;
        string note;
    }

    struct Product {
        bool exists;
        uint256 id;
        string serial;
        string name;
        address currentOwner;
        address manufacturer;
        uint256 createdAt;
        Status status;
        string statusText;
        string reason;
        string sensorNote;
        string metadataHash;
        bool warrantyActive;
        uint256 historyCount;
        mapping(uint256 => Hop) history;
    }

    uint256 public nextId = 1;
    mapping(uint256 => Product) private products;
    mapping(string => uint256) private idBySerial;

    mapping(uint256 => uint256[]) public childrenOf;
    mapping(uint256 => uint256[]) public parentsOf;

    // --- events ---
    event ProductRegistered(uint256 indexed productId, string serial, address indexed manufacturer);
    event OwnershipTransferred(uint256 indexed productId, address indexed from, address indexed to);
    event StatusUpdated(uint256 indexed productId, Status status, string note);
    event ProductRecalled(uint256 indexed productId, string note, address indexed by);
    event DeliveryDecision(uint256 indexed productId, bool accepted, string statusText, string reason, string sensorNote, address indexed by);
    event LotTransformed(uint256[] parentIds, uint256[] childIds, string note);

    modifier onlyProductOwner(uint256 productId) {
        require(products[productId].exists, "product not found");
        require(products[productId].currentOwner == msg.sender, "not product owner");
        _;
    }

    // --- core actions ---
    function registerProduct(
        string calldata serial,
        string calldata name,
        string calldata metadataHash,
        address initialOwner
    ) external returns (uint256 productId) {
        require(isManufacturer[msg.sender], "only manufacturer");
        require(initialOwner != address(0), "invalid initial owner");
        require(idBySerial[serial] == 0, "serial already registered");

        productId = nextId++;
        Product storage p = products[productId];
        p.exists = true;
        p.id = productId;
        p.serial = serial;
        p.name = name;
        p.currentOwner = initialOwner;
        p.manufacturer = msg.sender;
        p.createdAt = block.timestamp;
        p.status = Status.Created;
        p.statusText = "Created";
        p.metadataHash = metadataHash;

        p.history[p.historyCount++] = Hop({
            from: msg.sender,
            to: initialOwner,
            time: block.timestamp,
            note: "Registered"
        });

        idBySerial[serial] = productId;

        emit ProductRegistered(productId, serial, msg.sender);
        emit OwnershipTransferred(productId, msg.sender, initialOwner);
        emit StatusUpdated(productId, Status.Created, "Registered");
    }

    function transferOwnership(uint256 productId, address to, string calldata note)
        public
        onlyProductOwner(productId)
    {
        require(to != address(0), "invalid recipient");
        require(to != msg.sender, "no-op");
        Product storage p = products[productId];
        require(p.status != Status.Sold && p.status != Status.Recalled, "not transferable");

        address from = p.currentOwner;
        p.currentOwner = to;

        p.history[p.historyCount++] = Hop({
            from: from,
            to: to,
            time: block.timestamp,
            note: note
        });

        if (isDistributor[to])       p.status = Status.InTransit;
        else if (isRetailer[to])     p.status = Status.AtRetail;
        else                         p.status = Status.Sold;

        emit OwnershipTransferred(productId, from, to);
        emit StatusUpdated(productId, p.status, note);
    }

    // --- accept / reject ---
    function submitDecision(
        uint256 productId,
        bool accepted,
        string calldata statusText,
        string calldata reason,
        string calldata sensorNote
    ) external onlyProductOwner(productId) {
        Product storage p = products[productId];

        // ✅ now allows Created as well
        require(
            p.status == Status.Created ||
            p.status == Status.InTransit ||
            p.status == Status.AtRetail,
            "not awaiting delivery"
        );

        if (accepted) {
            p.status = Status.Stored;
            p.statusText = statusText;
            emit StatusUpdated(productId, Status.Stored, "Delivery accepted");
        } else {
            p.status = Status.Rejected;
            p.statusText = statusText;
            p.reason = reason;
            emit StatusUpdated(productId, Status.Rejected, reason);
        }

        p.sensorNote = sensorNote;
        emit DeliveryDecision(productId, accepted, statusText, reason, sensorNote, msg.sender);
    }

    function recallProduct(uint256 productId, string calldata note) external {
        Product storage p = products[productId];
        require(p.exists, "product not found");
        require(isRegulator[msg.sender] || msg.sender == p.manufacturer, "not allowed");

        p.status = Status.Recalled;
        p.statusText = "Recalled";
        p.reason = note;
        p.history[p.historyCount++] = Hop({
            from: msg.sender,
            to: p.currentOwner,
            time: block.timestamp,
            note: note
        });

        emit ProductRecalled(productId, note, msg.sender);
        emit StatusUpdated(productId, Status.Recalled, note);
    }

    function quarantineProduct(uint256 productId, string calldata note) external onlyProductOwner(productId) {
        Product storage p = products[productId];
        p.status = Status.Quarantined;
        p.statusText = "Quarantined";
        emit StatusUpdated(productId, Status.Quarantined, note);
    }

    // --- readers ---
    function getProduct(uint256 productId)
        external view returns (
            string memory serial,
            string memory name,
            address currentOwner,
            address manufacturer,
            uint256 createdAt,
            Status status,
            string memory statusText,
            string memory metadataHash,
            bool warrantyActive,
            uint256 historyCount
        )
    {
        Product storage p = products[productId];
        require(p.exists, "product not found");
        return (p.serial, p.name, p.currentOwner, p.manufacturer, p.createdAt,
                p.status, p.statusText, p.metadataHash, p.warrantyActive, p.historyCount);
    }

    function getHop(uint256 productId, uint256 index)
        external view returns (address from, address to, uint256 time, string memory note)
    {
        Product storage p = products[productId];
        require(index < p.historyCount, "oob");
        Hop storage h = p.history[index];
        return (h.from, h.to, h.time, h.note);
    }

    function getIdBySerial(string calldata serial) external view returns (uint256) {
        return idBySerial[serial];
    }

    function verifyProduct(uint256 productId)
        external view returns (bool exists_, string memory serial, Status status, string memory statusText, address manufacturer, address currentOwner)
    {
        Product storage p = products[productId];
        if (!p.exists) return (false, "", Status.Created, "", address(0), address(0));
        return (true, p.serial, p.status, p.statusText, p.manufacturer, p.currentOwner);
    }

    function getHistoryRange(uint256 productId, uint256 start, uint256 count)
        external view returns (Hop[] memory out)
    {
        Product storage p = products[productId];
        require(p.exists, "product not found");
        require(start < p.historyCount, "start oob");
        uint256 n = p.historyCount - start;
        if (n > count) n = count;
        out = new Hop[](n);
        for (uint256 i=0; i<n; i++) {
            Hop storage h = p.history[start+i];
            out[i] = Hop(h.from, h.to, h.time, h.note);
        }
    }

    function totalProducts() external view returns (uint256) {
        return nextId - 1;
    }

    function createHandoff(uint256 productId, address to, string calldata note) external {
        transferOwnership(productId, to, note);
    }
}
