# ZKMedSystem

Zero-knowledge blockchain-based pharmaceutical traceability and recall prototype for the ACTMeds project.

## Overview

ZKMedSystem is a research prototype for pharmaceutical supply-chain traceability, custody transfer, verification, and regulator-led recall management. It combines Ethereum smart contracts, a React frontend, and a zero-knowledge recall workflow to explore how blockchain can improve auditability while preserving sensitive regulatory context.

The current implementation supports:

- batch registration by authorised manufacturers
- custody transfer across supply-chain roles
- pharmacy dispense and lifecycle tracking
- regulator-led recall workflows
- public verification via batch lookup / QR-oriented frontend flow
- prototype zero-knowledge recall verification assets

## Repository Structure

```text
.
├── supply-ui/      # React + Vite frontend and Firebase functions
├── supplydapp/     # Solidity contracts, Truffle migrations, tests
└── zk/             # Circom / proving artifacts for ZK recall prototype
```

## Core Stack

- React + Vite
- Ethers.js
- Firebase / Cloud Functions
- Solidity
- Truffle
- Ganache
- Circom / verifier artifacts

## Key Roles

The prototype models these supply-chain stakeholders:

- Manufacturer
- Wholesaler
- Pharmacy
- Regulator
- Public verifier / auditor

Role access is enforced on-chain through the smart contracts and reflected in the frontend dashboards.

## Main Components

### Frontend

The frontend lives in [`supply-ui/`](supply-ui) and provides role-based views for operators, regulators, auditors, and public verification.

Important files:

- [`supply-ui/src/App.jsx`](supply-ui/src/App.jsx)
- [`supply-ui/src/config.js`](supply-ui/src/config.js)
- [`supply-ui/src/components/operator/Operator.jsx`](supply-ui/src/components/operator/Operator.jsx)
- [`supply-ui/src/components/regulator/RegulatorConsole.jsx`](supply-ui/src/components/regulator/RegulatorConsole.jsx)

### Smart Contracts

The blockchain logic lives in [`supplydapp/`](supplydapp).

Important files:

- [`supplydapp/contracts/SupplyChain.sol`](supplydapp/contracts/SupplyChain.sol)
- [`supplydapp/contracts/ZKRecallGate.sol`](supplydapp/contracts/ZKRecallGate.sol)
- [`supplydapp/migrations/2_deploy_supplychain.js`](supplydapp/migrations/2_deploy_supplychain.js)
- [`supplydapp/truffle-config.js`](supplydapp/truffle-config.js)

### Zero-Knowledge Assets

The ZK prototype files live in [`zk/`](zk).

Important files:

- [`zk/recall.circom`](zk/recall.circom)
- [`zk/verification_key.json`](zk/verification_key.json)
- [`zk/proof.json`](zk/proof.json)
- [`zk/public.json`](zk/public.json)

## Local Setup

### 1. Install dependencies

```bash
cd supply-ui
npm install

cd ../supplydapp
npm install

cd ../supply-ui/functions
npm install
```

### 2. Start Ganache

From [`supplydapp/`](supplydapp):

```bash
npx ganache --server.host 127.0.0.1 --server.port 7545 --chain.networkId 5777
```

### 3. Deploy smart contracts

In a second terminal:

```bash
cd supplydapp
npx truffle migrate --reset
```

### 4. Connect MetaMask

Add a local custom network:

- RPC URL: `http://127.0.0.1:7545`
- Chain ID: `1337`
- Currency symbol: `ETH`

Import one of the Ganache accounts and switch between role accounts to test different dashboards.

### 5. Run the frontend

```bash
cd supply-ui
npm run dev
```

Open the local Vite URL, usually:

- `http://localhost:5173`

## Contract Address Configuration

The frontend currently reads deployed addresses from [`supply-ui/src/config.js`](supply-ui/src/config.js).

After redeploying contracts, update these values if the addresses change:

- `SUPPLYCHAIN_ADDRESS`
- `ZKGATE_ADDRESS`

## Firebase Functions

Cloud Functions SMTP credentials are expected in:

- `supply-ui/functions/.env`

Create it from the example:

```bash
cp supply-ui/functions/.env.example supply-ui/functions/.env
```

Then fill in:

- `SMTP_USER`
- `SMTP_PASS`

The real `.env` file is intentionally ignored by git.

## Testing

Frontend build:

```bash
cd supply-ui
npm run build
```

Contracts:

```bash
cd supplydapp
npm run compile
npm run test
```

Note:

- contract tests expect a local Ganache instance
- this repository currently targets a local research/demo workflow, not production deployment

## Current Scope and Limitations

- local Ganache-based development environment
- hardcoded deployed contract addresses in frontend config after migration
- prototype ZK workflow rather than a production-grade proving service
- no real ERP / hospital system integration yet
- Firebase and local wallet setup are still developer-oriented

## Research Context

This repository supports the ACTMeds capstone / paper work on privacy-preserving pharmaceutical traceability and recall using blockchain and zero-knowledge proofs.
