# Contract Copilot AI ⚖️

> **ChatGPT + Lawyer + Risk Analyst + Contract Verifier**
> Built for **Monad Blitz Bangalore Hackathon**

---

## 🚀 What It Does

Upload any PDF contract and get instant AI-powered analysis in under 30 seconds:

| Feature | Description |
|---------|-------------|
| 📋 **Contract Summary** | Parties, duration, dates, financial terms — all extracted |
| ⚠️ **Risk Analyzer** | AI risk score (0-100) with detailed risk factor breakdown |
| 🔍 **Hidden Clause Detector** | Finds auto-renewal, arbitration, IP ownership clauses you'd miss |
| 💬 **Ask Anything (RAG)** | Chat with your contract — ask legal questions, get grounded answers |
| ⛓️ **Monad Fingerprint** | SHA-256 hash stored on Monad blockchain for tamper-proof verification |

---

## ⚡ Quick Start

### 1. Get a Gemini API Key (Free)
Go to [Google AI Studio](https://aistudio.google.com/apikey) → Create API Key → Copy it

### 2. Setup Environment
```bash
cd frontend
cp .env.local.example .env.local
# Edit .env.local and paste your GEMINI_API_KEY
```

### 3. Run the App
```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) 🎉

---

## 🏗️ Architecture

```
PDF Upload
    ↓
Document Parser (pdf-parse)
    ↓
AI Analysis (Gemini 1.5 Flash) — runs 3 agents in parallel:
    ├── Summary Agent     → Parties, duration, dates
    ├── Risk Agent        → Risk score + factor breakdown  
    └── Clause Agent      → Hidden/dangerous clauses
    ↓
Q&A Chat (Contract RAG)
    ↓
Monad Blockchain Fingerprint (SHA-256 on-chain)
```

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14 (App Router) + TypeScript |
| Styling | Vanilla CSS (dark glassmorphism) |
| AI | Google Gemini 1.5 Flash |
| PDF Parsing | pdf-parse (server-side) |
| Blockchain | Monad Testnet + ethers.js |

---

## ⛓️ Monad Integration

**Not blockchain for blockchain's sake.**

Every uploaded contract generates a SHA-256 hash stored on Monad testnet:

- **Proof of Existence** — Block timestamp = legal timestamp
- **Tamper Detection** — Any change to the contract changes its hash
- **Version History** — Track V1 → V2 → V3 negotiations on-chain
- **10,000 TPS** — Monad's speed means instant finality

### Deploy the Smart Contract (Optional for real on-chain tx)
```bash
# The contract is in /contracts/ContractRegistry.sol
# Deploy to Monad testnet (chainId: 10143, RPC: https://testnet-rpc.monad.xyz)
# Then set MONAD_CONTRACT_ADDRESS in .env.local
```

> **Without a private key**: The app simulates Monad transactions for the demo — same UI, mock tx hash. Just add `MONAD_PRIVATE_KEY` to go live.

---

## 🎯 Supported Contract Types

- 📄 Employment Contracts
- 🤝 NDAs (Non-Disclosure Agreements)
- 🏠 Rental Agreements
- 🛠️ Service Agreements
- 📦 Vendor Contracts
- 💻 Freelance Contracts

---

## 🗺️ Roadmap

- [ ] **Contract Comparison** — Upload A vs B, AI picks the winner
- [ ] **Negotiation Agent** — AI suggests better clause alternatives
- [ ] **Voice Input** — Sarvam AI STT for vernacular support
- [ ] **Smart Contract Reputation** — Templates rated by risk on Monad
- [ ] **Multi-language** — Hindi, Tamil, Kannada support

---

## 👥 Team

Built with ❤️ at Monad Blitz Bangalore
