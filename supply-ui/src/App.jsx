// src/App.jsx
import React, { useState, useEffect, useMemo } from "react";
import { ethers } from "ethers";
import "./App.css";

// ABIs
import SupplyChain from "./abi/SupplyChain.json";
import ZKRecallGate from "./abi/ZKRecallGate.json";
import { SUPPLYCHAIN_ADDRESS, ZKGATE_ADDRESS } from "./config";

// UI
import WalletBar from "./components/WalletBar";
import Operator from "./components/operator/Operator";
import Verifier from "./components/Verifier";
import LoginPage from "./components/auth/LoginPage";
import SignupPage from "./components/auth/SignupPage";
import RegulatorConsole from "./components/regulator/RegulatorConsole";

// Utils
import { keccak256, toUtf8Bytes } from "ethers";

/* ----------------------------- helpers ----------------------------- */
function footprintHash(obj) {
  try {
    const s = JSON.stringify(obj, (_, v) =>
      typeof v === "bigint" ? v.toString() : v
    );
    return keccak256(toUtf8Bytes(s));
  } catch {
    return keccak256(toUtf8Bytes(String(obj)));
  }
}

// --- ABI sanity
(function assertAbiHasRegisterBatch(abi) {
  const names = (abi || [])
    .filter((f) => f?.type === "function")
    .map((f) => f.name);
  if (!names.includes("registerBatch")) {
    throw new Error(
      "❌ ABI sanity check failed: registerBatch not found. Stale JSON."
    );
  }
})(SupplyChain.abi);



/* ---------------------------- ⏰ Clock ----------------------------- */
/** Isolated live clock so App doesn’t re-render every second */
function Clock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="header-sub">
      {time.toLocaleTimeString()} | {time.toDateString()}
    </div>
  );
}

/* ============================== App =============================== */
export default function App() {
  const [tab, setTab] = useState("login");
  const [loggedIn, setLoggedIn] = useState(false);
  const [user, setUser] = useState(null); // 🔑 Firestore user (when username login)
  const [orgWallet, setOrgWallet] = useState(""); // 🔐 regulator/org wallet (from Firestore)

  const [contract, setContract] = useState(null);
  const [account, setAccount] = useState("");
  const [role, setRole] = useState({ M: false, W: false, P: false, G: false }); // on-chain roles of connected wallet
  const [company, setCompany] = useState(null);
  const [chainId, setChainId] = useState(0);
  const [rows, setRows] = useState([]);
  const [toast, setToast] = useState(null);
  const [feed, setFeed] = useState([]);
  const [regGlobal, setRegGlobal] = useState(true);
  const [netWarn, setNetWarn] = useState("");
  const [footprints, setFootprints] = useState([]);

  // Track login method
  const [authMode, setAuthMode] = useState(null); // "wallet" | "username"

 

  /* ----------------------- derivedRole (memo) ---------------------- */
  const derivedRole = useMemo(() => {
    // Wallet login → roles come from chain (role)
    if (!user) return role;
    // Username login → trust Firestore doc to render the right console
    if (authMode === "username") {
      return {
        M:
          user.type === "manufacturer" ||
          (Array.isArray(user.desiredRoles) &&
            user.desiredRoles.includes("manufacturer")),
        W:
          user.type === "wholesaler" ||
          (Array.isArray(user.desiredRoles) &&
            user.desiredRoles.includes("wholesaler")),
        P:
          user.type === "pharmacy" ||
          (Array.isArray(user.desiredRoles) &&
            user.desiredRoles.includes("pharmacy")),
        G:
          user.type === "regulator" ||
          (Array.isArray(user.desiredRoles) &&
            user.desiredRoles.includes("regulator")),
      };
    }
    return role;
  }, [user, role, authMode]);

  /* -------------------------- data reload -------------------------- */
  async function reloadBatches(c) {
    try {
      if (!c) return;
      const total = await c.nextId();
      const count = Math.max(0, Number(total) - 1);
      const fresh = [];
      for (let i = 1; i <= count; i++) {
        try {
          const b = await c.getBatch(i);
          fresh.push({
            batchId: i,
            serial: b.serial,
            name: b.name,
            batchNo: b.batchNo,
            expiry: Number(b.expiry) * 1000,
            owner: b.currentOwner,
            manufacturer: b.manufacturer,
            status: b.status,
            created: Number(b.createdAt) * 1000,
            historyCount: Number(b.historyCount),
          });
        } catch (e) {
          console.warn(`Failed to load batch ${i}`, e);
        }
      }
      setRows(fresh);
    } catch (e) {
      console.error("Batch reload failed:", e);
    }
  }

  /* ---------------------------- KPIs ------------------------------- */
  const kpis = useMemo(() => {
    if (!rows || (!account && !user))
      return { total: 0, pending: 0, recalled: 0, verifiedToday: 0 };

    const norm = (s = "") => String(s).toLowerCase();
    let relevantRows = [];

    if (derivedRole.G) {
      relevantRows = regGlobal
        ? rows
        : rows.filter((r) => r.owner?.toLowerCase() === account.toLowerCase());
    } else if (derivedRole.M) {
      relevantRows = rows.filter(
        (r) => r.manufacturer?.toLowerCase() === account.toLowerCase()
      );
    } else if (derivedRole.W || derivedRole.P) {
      relevantRows = rows.filter(
        (r) => r.owner?.toLowerCase() === account.toLowerCase()
      );
    }

    const total = relevantRows.length;
    const pending = relevantRows.filter((r) =>
      norm(r.status).includes("in transit")
    ).length;
    const recalled = relevantRows.filter((r) =>
      norm(r.status).includes("recalled")
    ).length;
    const verifiedToday = relevantRows.reduce((acc, r) => {
      const t = r.created;
      return (
        acc +
        (t && new Date(t).toDateString() === new Date().toDateString() ? 1 : 0)
      );
    }, 0);

    return { total, pending, recalled, verifiedToday };
  }, [rows, account, derivedRole, regGlobal, user]);

  /* ------------------------- connect/init -------------------------- */
async function refreshSigner(provider) {
  const signer = await provider.getSigner();
  const addr = await signer.getAddress();
  setAccount(addr);

  try {
    // 🔗 Connect both contracts directly
    const supplyChain = new ethers.Contract(
      SUPPLYCHAIN_ADDRESS,
      SupplyChain.abi,
      signer
    );
    const zkGate = new ethers.Contract(
      ZKGATE_ADDRESS,
      ZKRecallGate.abi,
      signer
    );

    setContract(supplyChain);
    window.contract = supplyChain;
    window.zkGate = zkGate;

    console.log("Connected:", {
      supplyChain: SUPPLYCHAIN_ADDRESS,
      zkGate: ZKGATE_ADDRESS,
    });

    // Role detection
    const [M, W, P, G] = await Promise.all([
      supplyChain.isManufacturer(addr),
      supplyChain.isWholesaler(addr),
      supplyChain.isPharmacy(addr),
      supplyChain.isRegulator(addr),
    ]);
    setRole({ M, W, P, G });

    // Company info
    try {
      const info = await supplyChain.getCompanyInfo(addr);
      let name, location, licenseId, exists;
      if (Array.isArray(info)) {
        [name, location, licenseId, exists] = info;
      } else if (info && typeof info === "object") {
        ({ name, location, licenseId, exists } = info);
      }
      setCompany(exists ? { name, location, licenseId } : null);
    } catch {
      setCompany(null);
    }

    await reloadBatches(supplyChain);
  } catch (e) {
    setNetWarn(e.message || "Contract init failed");
    setContract(null);
    console.error(e);
  }
}



  async function connect() {
    if (!window.ethereum)
      return setToast({ type: "err", msg: "Install MetaMask" });
    const provider = new ethers.BrowserProvider(window.ethereum, {
      chainId: 1337,
      name: "ganache",
    });
    await window.ethereum.request({ method: "eth_requestAccounts" });
    try {
      await refreshSigner(provider);
      setAuthMode("wallet"); // wallet login path
      setToast({ type: "ok", msg: "Wallet connected" });
    } catch (e) {
      setToast({ type: "err", msg: e.message || "Failed to init contract" });
    }
  }

  // React to MetaMask changes
  useEffect(() => {
    if (!window.ethereum) return;
    const onAcc = async () => {
      const p = new ethers.BrowserProvider(window.ethereum, {
        chainId: 1337,
        name: "ganache",
      });
      try {
        await refreshSigner(p);
      } catch (e) {
        setToast({ type: "err", msg: e.message });
      }
    };
    const onChain = async () => {
      const p = new ethers.BrowserProvider(window.ethereum, {
        chainId: 1337,
        name: "ganache",
      });
      try {
        await refreshSigner(p);
      } catch (e) {
        setToast({ type: "err", msg: e.message });
      }
    };
    window.ethereum.on?.("accountsChanged", onAcc);
    window.ethereum.on?.("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener?.("accountsChanged", onAcc);
      window.ethereum.removeListener?.("chainChanged", onChain);
    };
  }, []);

  // Auto-hide toasts
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(t);
    }
  }, [toast]);

  /* ---------------------- global contract events ------------------- */
  useEffect(() => {
    if (!contract) return;

    const onAny = (tag, payload) => {
      const fp = {
        tag,
        payload,
        at: Date.now(),
        hash: footprintHash({ tag, payload }),
      };
      setFootprints((arr) => [fp, ...arr].slice(0, 20));
    };
    const refresh = () => reloadBatches(contract);

    const onRegistered = (id, serial, batchNo, manufacturer) => {
      onAny("BatchRegistered", {
        id: id?.toString?.(),
        serial,
        batchNo,
        manufacturer,
      });
      refresh();
    };
    const onTransfer = (id, from, to) => {
      onAny("OwnershipTransferred", {
        id: id?.toString?.(),
        from,
        to,
      });
      refresh();
    };
    const onStatus = (id, status, note) => {
      onAny("StatusUpdated", {
        id: id?.toString?.(),
        status: status?.toString?.(),
        note,
      });
      refresh();
    };
    const onRecall = (id, note, by) => {
      onAny("BatchRecalled", {
        id: id?.toString?.(),
        note,
        by,
      });
      refresh();
    };

    contract.on("BatchRegistered", onRegistered);
    contract.on("OwnershipTransferred", onTransfer);
    contract.on("StatusUpdated", onStatus);
    contract.on("BatchRecalled", onRecall);

    return () => {
      contract.off("BatchRegistered", onRegistered);
      contract.off("OwnershipTransferred", onTransfer);
      contract.off("StatusUpdated", onStatus);
      contract.off("BatchRecalled", onRecall);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract]);

  /* -------------------- account-scoped event feed ------------------ */
  useEffect(() => {
    if (!contract || !account) return;

    const onRegistered = (id, serial, batchNo) => {
      setFeed((f) => [
        {
          action: "✅ Registered",
          details: `${serial} (${batchNo})`,
          time: new Date().toLocaleTimeString(),
        },
        ...f.slice(0, 9),
      ]);
    };
    const onStatus = (id, status, note) => {
      setFeed((f) => [
        {
          action: "ℹ️ Status",
          details: note,
          time: new Date().toLocaleTimeString(),
        },
        ...f.slice(0, 9),
      ]);
    };
    const onRecall = (id, note) => {
      setFeed((f) => [
        {
          action: "⚠️ Recalled",
          details: note,
          time: new Date().toLocaleTimeString(),
        },
        ...f.slice(0, 9),
      ]);
    };

    contract.on("BatchRegistered", onRegistered);
    contract.on("StatusUpdated", onStatus);
    contract.on("BatchRecalled", onRecall);

    return () => {
      contract.off("BatchRegistered", onRegistered);
      contract.off("StatusUpdated", onStatus);
      contract.off("BatchRecalled", onRecall);
    };
  }, [contract, account]);

  /* ---------------------------- Header ----------------------------- */
  const Header = (
    <header>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h1>ACTMeds</h1>
        {/* ⏰ Only Clock re-renders each second; the rest of App stays still */}
        <Clock />
      </div>
      {contract && (
        <div className="header-sub">Connected Contract: {contract.target}</div>
      )}
      {netWarn && (
        <div className="toast toast-err" style={{ marginTop: 8 }}>
          {netWarn}
        </div>
      )}
    </header>
  );

  /* ----------------------------- Tabs ------------------------------ */
  const Tabs = (
    <div
      style={{
        display: "flex",
        gap: 16,
        marginBottom: 20,
        borderBottom: "1px solid #334155",
        paddingBottom: 8,
      }}
    >
      {!loggedIn && (
        <>
          <button
            className={`tab ${tab === "login" ? "tab--active" : ""}`}
            onClick={() => setTab("login")}
          >
            Login
          </button>
          <button
            className={`tab ${tab === "signup" ? "tab--active" : ""}`}
            onClick={() => setTab("signup")}
          >
            Sign Up
          </button>
        </>
      )}
      {loggedIn && (
        <>
          <button
            className={`tab ${tab === "op" ? "tab--active" : ""}`}
            onClick={() => setTab("op")}
          >
            Operator Console
          </button>
          <button
            className={`tab ${tab === "ver" ? "tab--active" : ""}`}
            onClick={() => setTab("ver")}
          >
            Public Verifier
          </button>
          <button
            className={`tab ${tab === "activity" ? "tab--active" : ""}`}
            onClick={() => setTab("activity")}
          >
            Recent Activity
          </button>
          <button
            className="tab"
            onClick={() => {
              setLoggedIn(false);
              setUser(null);
              setAuthMode(null);
              setOrgWallet("");
              setTab("login");
            }}
          >
            Sign Out
          </button>
        </>
      )}
    </div>
  );

  /* ---------------------------- Render ----------------------------- */
  return (
    <div className="min-h-screen app theme-dark">
      {Header}
      {Tabs}

      {/* Auth Pages */}
      {!loggedIn && tab === "login" && (
        <LoginPage
          onLoggedIn={(userDoc, mode) => {
            setUser(userDoc);
            setAuthMode(mode);
            if (userDoc?.wallet) setOrgWallet(userDoc.wallet); // store org wallet (username login)
            setLoggedIn(true);
            setTab("op");
          }}
        />
      )}
      {!loggedIn && tab === "signup" && <SignupPage />}

      {/* Operator / Regulator Console */}
      {loggedIn && tab === "op" && (
        <>
          <WalletBar
            account={account}
            role={derivedRole}
            company={company || user} // show on-chain company if wallet login, or Firestore user if username login
            connect={connect}
            changeAccount={connect}
          />

          {derivedRole.G ? (
            <RegulatorConsole
              contract={contract}
              zkGate={window.zkGate} 
              account={account}
              setToast={setToast}
              orgWallet={orgWallet} // enforce correct wallet for actions
            />
          ) : (
            <Operator
              contract={contract}
              account={account}
              setToast={setToast}
              role={derivedRole}
              kpis={kpis}
              userMode={authMode}
              orgWallet={orgWallet} // enforce correct wallet for actions
            />
          )}
        </>
      )}

      {/* Public Verifier */}
      {loggedIn && tab === "ver" && (
        <Verifier contract={contract} setToast={setToast} chainId={chainId} />
      )}

      {/* Activity Feed */}
      {loggedIn && tab === "activity" && (
        <div className="card">
          <h2>Recent Activity</h2>
          {feed.length ? (
            <ul>
              {feed.map((item, i) => (
                <li key={i}>
                  <span className="feed-action">{item.action}</span>
                  <span className="feed-details">{item.details}</span>
                  <span className="feed-time">{item.time}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No activity yet.</p>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 16 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={regGlobal}
                onChange={(e) => setRegGlobal(e.target.checked)}
              />
              Regulator: show all companies
            </label>
          </div>

          <h3 style={{ marginTop: 16 }}>Digital Footprints (demo)</h3>
          {footprints.length ? (
            <ul>
              {footprints.map((fp, i) => (
                <li key={i} style={{ fontSize: 12 }}>
                  <code>{fp.tag}</code> — <code>{fp.hash}</code> —{" "}
                  <span className="feed-time">
                    {new Date(fp.at).toLocaleTimeString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No footprints yet.</p>
          )}
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`toast ${toast.type === "ok" ? "toast-ok" : "toast-err"}`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
