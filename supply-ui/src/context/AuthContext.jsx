import React, { createContext, useContext, useState, useEffect } from "react";
import { ethers } from "ethers";

const AuthCtx = createContext(null);
export function useAuth() { return useContext(AuthCtx); }

export default function AuthProvider({ children }) {
  const [address, setAddress] = useState(null);

  async function connectWallet() {
    if (!window.ethereum) throw new Error("MetaMask not found");
    const provider = new ethers.BrowserProvider(window.ethereum);
    const accounts = await provider.send("eth_requestAccounts", []);
    setAddress(accounts[0]);
  }

  useEffect(() => {
    if (window.ethereum) {
      window.ethereum.on?.("accountsChanged", (accs) => setAddress(accs?.[0] || null));
    }
  }, []);

  return <AuthCtx.Provider value={{ address, connectWallet }}>{children}</AuthCtx.Provider>;
}
