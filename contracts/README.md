# ZYURA Contracts for Monad Network

This directory contains the Solidity smart contracts for the ZYURA protocol, converted from Solana/Anchor to EVM-compatible contracts for deployment on Monad network.

## Architecture

- **Zyura.sol**: Main protocol contract handling products, policies, payouts, and liquidity management
- **ZyuraNFT.sol**: ERC-721 NFT contract for policy proof tokens (soulbound/non-transferable)

## Setup

1. Install dependencies:
```bash
npm install
# or
pnpm install
```

2. Create `.env` file from `.env.example`:
```bash
cp .env.example .env
```

3. Configure environment variables:
   - Set `PRIVATE_KEY` for deployment account
   - Set `MONAD_DEVNET_RPC_URL` or `MONAD_TESTNET_RPC_URL`
   - Set `USDC_TOKEN_ADDRESS` (or deploy a test USDC token first)

## Compilation

```bash
npm run compile
```

## Testing

```bash
npm run test
```

## Deployment

### Deploy to Monad Devnet:
```bash
npm run deploy:devnet
```

### Deploy to Monad Testnet:
```bash
npm run deploy:testnet
```

Deployment addresses will be saved to `deployments/{network}.json`.

## Contract Verification

After deployment, verify contracts on Monad Explorer:

```bash
npm run verify:devnet <CONTRACT_ADDRESS> [constructor_args]
npm run verify:testnet <CONTRACT_ADDRESS> [constructor_args]
```

## Key Differences from Solana Version

1. **Account Model**: Solana's PDA accounts converted to Solidity contract storage mappings
2. **NFT Standard**: Metaplex NFTs converted to ERC-721 standard
3. **Token Handling**: SPL Token transfers converted to ERC-20 transfers using OpenZeppelin's SafeERC20
4. **Access Control**: Anchor's account validation converted to Ownable/Pausable patterns
5. **Oracle Integration**: Oracle program address stored but verification logic remains similar

## Network Configuration

Monad is an EVM-compatible blockchain, so standard Ethereum tooling works:
- Use `ethers.js` for interactions
- Standard ERC-20/ERC-721 interfaces
- Standard transaction format

## Next Steps

1. Deploy contracts to Monad devnet
2. Update frontend to use Web3/Ethers instead of Solana wallet adapter
3. Configure USDC token address
4. Set up oracle integration
5. Initialize protocol and create products
