# ZYURA for Monad Network

**Instant flight-delay insurance on Monad - Hackathon MVP**

## 🌐 Network Configuration

**Monad Testnet:**
- **Chain ID:** `10143`
- **RPC URL:** `https://testnet-rpc.monad.xyz`
- **Explorer:** `https://testnet.monadexplorer.com`
- **Network Name:** `monadTestnet`

## 📍 Deployed Contract Addresses

**Deployment Date:** November 29, 2025  
**Deployer:** `0xaCCAA3Db43F67330055f7C636C2d7080626a98ef`

| Contract | Address | Explorer |
|----------|---------|----------|
| **Zyura** (Main Contract) | `0x9eD799D84CB883111DD5812b267DB896C7f76c2c` | [View on Explorer](https://testnet.monadexplorer.com/address/0x9eD799D84CB883111DD5812b267DB896C7f76c2c) |
| **ZyuraNFT** | `0xaBC517F0D72B69ab444947c6517aDd13C91c7640` | [View on Explorer](https://testnet.monadexplorer.com/address/0xaBC517F0D72B69ab444947c6517aDd13C91c7640) |
| **MockUSDC** | `0xc3d92B471ed9640b2122B4fff7dc4Bf3d6190494` | [View on Explorer](https://testnet.monadexplorer.com/address/0xc3d92B471ed9640b2122B4fff7dc4Bf3d6190494) |

## 🚀 Quick Start

### 1. Contracts Setup

```bash
cd contracts
npm install
```

Create `.env` file in `contracts/` directory:

```env
# Private key for deployment (with 0x prefix, 66 characters total)
PRIVATE_KEY=0x...

# Monad Testnet Configuration
MONAD_TESTNET_RPC_URL=https://testnet-rpc.monad.xyz
MONAD_TESTNET_CHAIN_ID=10143
MONAD_TESTNET_EXPLORER=https://testnet.monadexplorer.com
MONAD_EXPLORER_API_KEY=

# Gas Configuration (optional)
GAS_PRICE=10000000000

# Contract Addresses (after deployment)
ZYURA_CONTRACT_ADDRESS=0x9eD799D84CB883111DD5812b267DB896C7f76c2c
USDC_TOKEN_ADDRESS=0xc3d92B471ed9640b2122B4fff7dc4Bf3d6190494
ORACLE_PROGRAM_ADDRESS=0x0000000000000000000000000000000000000000

# GitHub Configuration (for scripts)
GITHUB_TOKEN=your_github_token
GITHUB_FLIGHT_REPO=alienx5499/zyura-monad-flight-metadata
GITHUB_NFT_REPO=alienx5499/zyura-monad-nft-metadata
GITHUB_BRANCH=main
```

Compile and deploy:

```bash
npm run compile
npm run deploy:testnet
```

### 2. Frontend Setup

```bash
cd ../frontend
npm install
```

Create `.env.local` file in `frontend/` directory:

```env
# Contract Addresses (from deployment)
NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS=0x9eD799D84CB883111DD5812b267DB896C7f76c2c
NEXT_PUBLIC_NFT_CONTRACT_ADDRESS=0xaBC517F0D72B69ab444947c6517aDd13C91c7640
NEXT_PUBLIC_USDC_TOKEN_ADDRESS=0xc3d92B471ed9640b2122B4fff7dc4Bf3d6190494

# Monad Testnet Configuration
NEXT_PUBLIC_MONAD_TESTNET_RPC_URL=https://testnet-rpc.monad.xyz
NEXT_PUBLIC_MONAD_TESTNET_CHAIN_ID=10143
NEXT_PUBLIC_MONAD_TESTNET_EXPLORER=https://testnet.monadexplorer.com
NEXT_PUBLIC_NETWORK=testnet

# WalletConnect (optional, for wallet connection)
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your_walletconnect_project_id

# Site URL
NEXT_PUBLIC_SITE_URL=https://zyura.vercel.app

# GitHub Configuration (for API routes)
GITHUB_TOKEN=your_github_token
GITHUB_FLIGHT_REPO=alienx5499/zyura-monad-flight-metadata
GITHUB_REPO=alienx5499/zyura-monad-nft-metadata
GITHUB_BRANCH=main
GITHUB_PATH=metadata
```

Run the frontend:

```bash
npm run dev
```

## 📁 Project Structure

```
zyura-monad/
├── contracts/          # Solidity smart contracts
│   ├── contracts/      # Contract source files
│   ├── scripts/        # Deployment and utility scripts
│   ├── deployments/    # Deployment artifacts
│   └── hardhat.config.js
│
└── frontend/           # Next.js frontend application
    ├── src/
    │   ├── app/        # Next.js app router
    │   ├── components/ # React components
    │   ├── lib/        # Utilities and contract configs
    │   └── contexts/   # React contexts
    └── scripts/        # Utility scripts
```

## 🔧 Available Scripts

### Contracts

```bash
# Compile contracts
npm run compile

# Deploy to Monad Testnet
npm run deploy:testnet

# Deploy to local network
npm run deploy:local

# Create insurance product
npm run create-product

# Mint USDC tokens (for testing)
npm run mint-usdc

# Deposit to vault
npm run deposit-to-vault

# Process payout
npm run process-payout

# Watch for flight delays
npm run watcher

# Update flight delay manually
npm run update-delay

# Verify contracts on explorer
npm run verify:testnet
```

### Frontend

```bash
# Development server
npm run dev

# Production build
npm run build

# Start production server
npm run start

# Sync policies to GitHub
npm run sync-policies
```

## 🔗 GitHub Repositories

- **NFT Metadata:** `alienx5499/zyura-monad-nft-metadata`
- **Flight Data:** `alienx5499/zyura-monad-flight-metadata`

These repositories store:
- NFT metadata for policy tokens
- Flight information and delay data
- Policy details and status

## 📝 Environment Variables Reference

### Contracts `.env`

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `PRIVATE_KEY` | ✅ | Deployer private key (with 0x prefix) | `0x1234...` |
| `MONAD_TESTNET_RPC_URL` | ❌ | RPC endpoint (default provided) | `https://testnet-rpc.monad.xyz` |
| `MONAD_TESTNET_CHAIN_ID` | ❌ | Chain ID (default: 10143) | `10143` |
| `GAS_PRICE` | ❌ | Gas price in wei (default: 10 gwei) | `10000000000` |
| `ZYURA_CONTRACT_ADDRESS` | ❌ | Zyura contract address (after deployment) | `0x9eD7...` |
| `USDC_TOKEN_ADDRESS` | ❌ | USDC token address | `0xc3d9...` |
| `GITHUB_TOKEN` | ❌ | GitHub token for scripts | `ghp_...` |
| `GITHUB_FLIGHT_REPO` | ❌ | Flight data repository | `alienx5499/zyura-monad-flight-metadata` |

### Frontend `.env.local`

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS` | ✅ | Main Zyura contract | `0x9eD7...` |
| `NEXT_PUBLIC_NFT_CONTRACT_ADDRESS` | ✅ | NFT contract | `0xaBC5...` |
| `NEXT_PUBLIC_USDC_TOKEN_ADDRESS` | ✅ | USDC token | `0xc3d9...` |
| `NEXT_PUBLIC_MONAD_TESTNET_RPC_URL` | ❌ | RPC endpoint | `https://testnet-rpc.monad.xyz` |
| `NEXT_PUBLIC_MONAD_TESTNET_CHAIN_ID` | ❌ | Chain ID | `10143` |
| `NEXT_PUBLIC_MONAD_TESTNET_EXPLORER` | ❌ | Block explorer URL | `https://testnet.monadexplorer.com` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | ❌ | WalletConnect project ID | `abc123...` |
| `NEXT_PUBLIC_SITE_URL` | ❌ | Site URL for metadata | `https://zyura.vercel.app` |
| `GITHUB_TOKEN` | ❌ | GitHub token for API | `ghp_...` |
| `GITHUB_FLIGHT_REPO` | ❌ | Flight data repository | `alienx5499/zyura-monad-flight-metadata` |

## 🎯 MVP Status

- ✅ Smart contracts deployed to Monad Testnet
- ✅ Web3 wallet integration (MetaMask, WalletConnect)
- ✅ Dashboard fully functional
- ✅ Policy purchase and management
- ✅ NFT minting for policies
- ✅ Flight delay tracking
- ✅ Payout processing
- ⚠️ Ready for testing and user feedback

## 🔍 Contract Verification

To verify contracts on Monad Explorer:

```bash
cd contracts
npx hardhat verify --network monadTestnet <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>
```

Example:
```bash
# Verify Zyura contract
npx hardhat verify --network monadTestnet \
  0x9eD799D84CB883111DD5812b267DB896C7f76c2c \
  "0xc3d92B471ed9640b2122B4fff7dc4Bf3d6190494" \
  "0x0000000000000000000000000000000000000000" \
  "0xaBC517F0D72B69ab444947c6517aDd13C91c7640"
```

## 📚 Additional Resources

- **Monad Documentation:** [docs.monad.xyz](https://docs.monad.xyz)
- **Monad Testnet Explorer:** [testnet.monadexplorer.com](https://testnet.monadexplorer.com)
- **Monad Testnet RPC:** [testnet-rpc.monad.xyz](https://testnet-rpc.monad.xyz)

## 🐛 Troubleshooting

### Common Issues

1. **"No signers available" error:**
   - Check that `PRIVATE_KEY` is set in `.env`
   - Ensure private key has `0x` prefix and is 66 characters total

2. **Gas price errors:**
   - Monad testnet requires higher gas prices (default: 10 gwei)
   - Adjust `GAS_PRICE` in `.env` if needed

3. **Contract address not found:**
   - Ensure all `NEXT_PUBLIC_*` variables are set in frontend `.env.local`
   - Restart the dev server after updating `.env.local`

4. **GitHub API errors:**
   - Verify `GITHUB_TOKEN` has proper permissions
   - Check repository names match exactly

## 📋 Next Steps

1. Test policy purchase flow
2. Create insurance products using `create-product` script
3. Test payout processing
4. Monitor flight delays using watcher script
5. Deploy to production when ready
