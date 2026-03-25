// src/components/operator/Operator.jsx
import React, { useState } from "react";
import RegisterForm from "./RegisterForm";
import TransferForm from "./TransferForm";
import DispenseForm from "./DispenseForm";
import ProductTable from "./ProductTable";
import SalesHistory from "./SalesHistory";
import RecallPanel from "./RecallPanel";
import RecallHistory from "./RecallHistory";
import ReportIssueForm from "./ReportIssueForm"; // 🆕 new import

export default function Operator({ contract, account, setToast, role }) {
  const [manuTab, setManuTab] = useState("register");
  const [whTab, setWhTab] = useState("w-stock");
  const [phTab, setPhTab] = useState("p-sale");
  const [regTab, setRegTab] = useState("recall");

  return (
    <div className="card stack">
      {/* ---------------- Manufacturer ---------------- */}
      {role.M && (
        <>
          <div className="tab-bar">
            <button
              className={`tab ${manuTab === "register" ? "tab--active" : ""}`}
              onClick={() => setManuTab("register")}
            >
              Register Batch
            </button>
            <button
              className={`tab ${manuTab === "transfer" ? "tab--active" : ""}`}
              onClick={() => setManuTab("transfer")}
            >
              Transfer Custody
            </button>
            {/* 🔵 New Report Issue instead of Recall */}
            <button
              className={`tab ${manuTab === "report" ? "tab--active" : ""}`}
              onClick={() => setManuTab("report")}
            >
              Report Issue
            </button>
            <button
              className={`tab ${manuTab === "products" ? "tab--active" : ""}`}
              onClick={() => setManuTab("products")}
            >
              My Batches
            </button>
          </div>

          {manuTab === "register" && (
            <RegisterForm contract={contract} account={account} setToast={setToast} />
          )}
          {manuTab === "transfer" && (
            <TransferForm contract={contract} account={account} setToast={setToast} />
          )}
          {manuTab === "report" && (
            <ReportIssueForm contract={contract} account={account} setToast={setToast} />
          )}
          {manuTab === "products" && (
            <ProductTable
              contract={contract}
              account={account}
              setToast={setToast}
              ownerFilter={account}
            />
          )}
        </>
      )}

      {/* ---------------- Wholesaler ---------------- */}
      {role.W && (
        <>
          <div className="tab-bar">
            <button
              className={`tab ${whTab === "w-stock" ? "tab--active" : ""}`}
              onClick={() => setWhTab("w-stock")}
            >
              My Stock
            </button>
            <button
              className={`tab ${whTab === "w-transfer" ? "tab--active" : ""}`}
              onClick={() => setWhTab("w-transfer")}
            >
              Transfer to Pharmacy
            </button>
            {/* 🔵 New Report Issue */}
            <button
              className={`tab ${whTab === "w-report" ? "tab--active" : ""}`}
              onClick={() => setWhTab("w-report")}
            >
              Report Issue
            </button>
          </div>

          {whTab === "w-stock" && (
            <ProductTable
              contract={contract}
              account={account}
              setToast={setToast}
              ownerFilter={account}
            />
          )}
          {whTab === "w-transfer" && (
            <TransferForm contract={contract} account={account} setToast={setToast} />
          )}
          {whTab === "w-report" && (
            <ReportIssueForm contract={contract} account={account} setToast={setToast} />
          )}
        </>
      )}

      {/* ---------------- Pharmacy ---------------- */}
      {role.P && (
        <>
          <div className="tab-bar">
            <button
              className={`tab ${phTab === "p-sale" ? "tab--active" : ""}`}
              onClick={() => setPhTab("p-sale")}
            >
              Record Sale
            </button>
            <button
              className={`tab ${phTab === "p-stock" ? "tab--active" : ""}`}
              onClick={() => setPhTab("p-stock")}
            >
              My Stock
            </button>
            {/* 🔵 New Report Issue */}
            <button
              className={`tab ${phTab === "p-report" ? "tab--active" : ""}`}
              onClick={() => setPhTab("p-report")}
            >
              Report Issue
            </button>
            <button
              className={`tab ${phTab === "p-history" ? "tab--active" : ""}`}
              onClick={() => setPhTab("p-history")}
            >
              Sales History
            </button>
          </div>

          {phTab === "p-sale" && (
            <DispenseForm contract={contract} account={account} setToast={setToast} />
          )}
          {phTab === "p-stock" && (
            <ProductTable
              contract={contract}
              account={account}
              setToast={setToast}
              ownerFilter={account}
            />
          )}
          {phTab === "p-report" && (
            <ReportIssueForm contract={contract} account={account} setToast={setToast} />
          )}
          {phTab === "p-history" && (
            <SalesHistory contract={contract} account={account} setToast={setToast} />
          )}
        </>
      )}

      {/* ---------------- Regulator ---------------- */}
      {role.G && (
        <>
          <div className="tab-bar">
            <button
              className={`tab ${regTab === "recall" ? "tab--active" : ""}`}
              onClick={() => setRegTab("recall")}
            >
              Recall Product
            </button>
            <button
              className={`tab ${regTab === "history" ? "tab--active" : ""}`}
              onClick={() => setRegTab("history")}
            >
              Recall History
            </button>
          </div>

          {regTab === "recall" && (
            <RecallPanel contract={contract} account={account} setToast={setToast} />
          )}
          {regTab === "history" && (
            <RecallHistory contract={contract} account={account} setToast={setToast} />
          )}
        </>
      )}
    </div>
  );
}
