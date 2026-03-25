// src/config.js
import SupplyChain from "./abi/SupplyChain.json";
import ZKRecallGate from "./abi/ZKRecallGate.json";

// 👇 Replace with the addresses printed in your migration logs
export const SUPPLYCHAIN_ADDRESS = "0x015816cb677b9D36B86E9c50bbEdb78124224878";
export const ZKGATE_ADDRESS = "0x23a9d55B74C15bBa266C72DE6989A81c4117Baf4";

export const SUPPLYCHAIN_ABI = SupplyChain.abi;
export const ZKGATE_ABI = ZKRecallGate.abi;
