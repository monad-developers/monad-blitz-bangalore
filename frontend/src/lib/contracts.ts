/**
 * Contract addresses and ABIs for ZYURA Monad protocol
 * These will be populated after contract deployment
 */

export const CONTRACT_ADDRESSES = {
  ZYURA: process.env.NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS || "",
  NFT: process.env.NEXT_PUBLIC_NFT_CONTRACT_ADDRESS || "",
  USDC: process.env.NEXT_PUBLIC_USDC_TOKEN_ADDRESS || "",
} as const;

export const NETWORK_CONFIG = {
  chainId: parseInt(process.env.NEXT_PUBLIC_MONAD_TESTNET_CHAIN_ID || "10143"),
  name: process.env.NEXT_PUBLIC_NETWORK || "testnet",
  rpcUrl: process.env.NEXT_PUBLIC_MONAD_TESTNET_RPC_URL || "https://testnet-rpc.monad.xyz",
  explorer: process.env.NEXT_PUBLIC_MONAD_TESTNET_EXPLORER || "https://testnet.monadexplorer.com",
} as const;

// Contract ABIs - These will be generated from compiled contracts
// For now, using minimal ABIs for basic interactions

export const ZYURA_ABI = [
  {
    type: "event",
    name: "PolicyPurchased",
    inputs: [
      { name: "policyId", type: "uint64", indexed: true },
      { name: "policyholder", type: "address", indexed: true },
      { name: "productId", type: "uint64", indexed: true },
      { name: "flightNumber", type: "string", indexed: false },
      { name: "premiumPaid", type: "uint256", indexed: false },
      { name: "nftTokenId", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "ProductCreated",
    inputs: [
      { name: "productId", type: "uint64", indexed: true },
      { name: "delayThresholdMinutes", type: "uint32", indexed: false },
      { name: "coverageAmount", type: "uint256", indexed: false },
      { name: "premiumRateBps", type: "uint16", indexed: false },
    ],
  },
  {
    type: "event",
    name: "PayoutProcessed",
    inputs: [
      { name: "policyId", type: "uint64", indexed: true },
      { name: "policyholder", type: "address", indexed: true },
      { name: "coverageAmount", type: "uint256", indexed: false },
      { name: "delayMinutes", type: "uint32", indexed: false },
    ],
  },
  {
    type: "function",
    name: "purchasePolicy",
    inputs: [
      { name: "productId", type: "uint64" },
      { name: "policyId", type: "uint64" },
      { name: "flightNumber", type: "string" },
      { name: "departureTime", type: "int64" },
      { name: "metadataURI", type: "string" },
    ],
    outputs: [{ name: "nftTokenId", type: "uint256" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "getPolicy",
    inputs: [{ name: "policyId", type: "uint64" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "id", type: "uint64" },
          { name: "policyholder", type: "address" },
          { name: "productId", type: "uint64" },
          { name: "flightNumber", type: "string" },
          { name: "departureTime", type: "int64" },
          { name: "premiumPaid", type: "uint256" },
          { name: "coverageAmount", type: "uint256" },
          { name: "status", type: "uint8" },
          { name: "createdAt", type: "int64" },
          { name: "paidAt", type: "int64" },
          { name: "nftTokenId", type: "uint256" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getProduct",
    inputs: [{ name: "productId", type: "uint64" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "id", type: "uint64" },
          { name: "delayThresholdMinutes", type: "uint32" },
          { name: "coverageAmount", type: "uint256" },
          { name: "premiumRateBps", type: "uint16" },
          { name: "claimWindowHours", type: "uint32" },
          { name: "active", type: "bool" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "calculatePremium",
    inputs: [{ name: "productId", type: "uint64" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getVaultBalance",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
] as const;

export const NFT_ABI = [
  {
    type: "event",
    name: "PolicyNFTMinted",
    inputs: [
      { name: "tokenId", type: "uint256", indexed: true },
      { name: "to", type: "address", indexed: true },
      { name: "policyId", type: "uint64", indexed: true },
      { name: "metadataURI", type: "string", indexed: false },
    ],
  },
  {
    type: "function",
    name: "tokenURI",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "string" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getPolicyId",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "uint64" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "ownerOf",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
] as const;

export const ERC20_ABI = [
  {
    type: "function",
    name: "balanceOf",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "allowance",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "approve",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "transfer",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "decimals",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "symbol",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
    stateMutability: "view",
  },
] as const;

// Helper function to get contract addresses with validation
export function getContractAddresses() {
  if (!CONTRACT_ADDRESSES.ZYURA) {
    throw new Error("ZYURA contract address not configured. Please set NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS");
}
  if (!CONTRACT_ADDRESSES.NFT) {
    throw new Error("NFT contract address not configured. Please set NEXT_PUBLIC_NFT_CONTRACT_ADDRESS");
  }
  if (!CONTRACT_ADDRESSES.USDC) {
    throw new Error("USDC token address not configured. Please set NEXT_PUBLIC_USDC_TOKEN_ADDRESS");
  }
  return CONTRACT_ADDRESSES;
}
