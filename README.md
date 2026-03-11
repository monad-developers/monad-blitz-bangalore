# GhostPass

GhostPass is a privacy-first platform for anonymous wallet verification on the blockchain. It allows users to prove ownership of an Ethereum wallet and display verification status without exposing personal information.

## Overview

GhostPass verifies wallet ownership through signed messages and records proof on-chain. The platform stores only the minimum data required to confirm verification status:

- Wallet address
- Verification timestamp
- Blockchain transaction hash

No personal identity information is collected.

## Core Features

- **Wallet Verification**: Users prove ownership of an Ethereum wallet through cryptographic signing.
- **Anonymous Identity**: Verification is tied to a wallet address, not a personal profile.
- **Verification Lookup**: Anyone can check whether a wallet has been verified.
- **Batch Verification and Revocation**: Admins can verify or revoke multiple wallets when needed.
- **Web Interface**: A Next.js frontend provides a simple verification flow.

## How It Works

### 1. Connect and Verify

- The user connects an Ethereum wallet such as MetaMask.
- The platform generates a challenge message.
- The user signs the message with their wallet.
- The backend verifies the signature.
- If valid, the backend submits a verification transaction to the smart contract.
- The system records the wallet address, verification time, and transaction hash.

### 2. Store Verification Records

Each verified wallet record includes:

- `address`: Ethereum wallet address
- `verifiedAt`: Timestamp of verification
- `transactionHash`: Blockchain transaction hash

These records can be retrieved through the API or displayed in the frontend.

### 3. Check Verification Status

Users or third parties can enter a wallet address to check:

- Whether the wallet is verified
- When it was verified
- Which transaction recorded the verification

## Technology Stack

- **Frontend**: Next.js, React, TypeScript
- **Backend**: Node.js, Express, ethers.js
- **Blockchain**: Ethereum, Hardhat
- **Wallet Support**: MetaMask and other EIP-1193-compatible wallets

## API Endpoints

### `POST /verify`

Verify a wallet address.

Request body:

```json
{
  "walletAddress": "string",
  "signature": "string",
  "message": "string"
}
```

### `GET /verify/:address`

Return the verification status for a wallet address.

### `GET /verified-users`

List all verified wallet addresses.

### `POST /revoke`

Admin-only endpoint to revoke verification for a wallet.

## Local Development

### Backend

```bash
cd backend
npm install
# Configure .env with RPC URL, contract address, private key, and related values
npm start
```

### Frontend

```bash
cd frontend
npm install
npm run dev
# Open http://localhost:3000
```

### Blockchain

```bash
cd blockchain
npm install
npx hardhat test
npx hardhat node
npx hardhat ignition deploy ./ignition/modules/Lock.ts
```

## Security and Privacy

- No personal data is stored
- Only wallet addresses and blockchain proof are recorded
- Verification is publicly auditable on-chain
- Revocation is supported
- Verification status can be checked at any time

## License

MIT

## Contributing

Contributions are welcome through issues and pull requests.
