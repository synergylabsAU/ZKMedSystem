import React from "react";

export default function WalletBar({ account, role, company, connect, changeAccount }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 20,
        gap: 16,
      }}
    >
      {/* Left: Company / Role Info */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span
          style={{
            background: "#2563eb", // blue badge
            color: "white",
            padding: "6px 14px",
            borderRadius: "9999px",
            fontWeight: 600,
            fontSize: "0.95rem",
            whiteSpace: "nowrap",
          }}
        >
          {company?.name ||
            (role.M && "Manufacturer") ||
            (role.W && "Wholesaler") ||
            (role.P && "Pharmacy") ||
            (role.G && "Regulator")}
        </span>

        {company && (
          <span
            style={{
              fontSize: "0.9rem",
              color: "#94a3b8",
              fontWeight: 500,
            }}
          >
            {company.location} • {company.licenseId}
          </span>
        )}
      </div>

      {/* Right: Wallet */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {account ? (
          <>
            <span className="muted">
              Active Wallet: {account.slice(0, 6)}...{account.slice(-4)}
            </span>
            <button className="btn" onClick={changeAccount}>
              Change Account
            </button>
          </>
        ) : (
          <button className="btn primary" onClick={connect}>
            Connect Wallet
          </button>
        )}
      </div>
    </div>
  );
}
