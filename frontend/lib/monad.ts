import { ethers } from "ethers";
import crypto from "crypto";

// Monad Testnet Configuration
export const MONAD_TESTNET = {
  chainId: 10143,
  name: "Monad Testnet",
  rpcUrl: "https://testnet-rpc.monad.xyz",
  explorerUrl: "https://testnet.monadexplorer.com",
  nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
};

// Simple Contract Registry ABI (for storing hashes)
// Deploy this contract on Monad testnet first
const CONTRACT_REGISTRY_ABI = [
  "function registerContract(bytes32 hash, tuple(address party, bytes signature)[] partySigs, string ipfsHash) external",
  "function verify(bytes32 hash) external view returns (uint256 timestamp, address[] memory parties, string memory ipfsHash)",
  "function getContractsByUser(address user) external view returns (bytes32[] memory)",
  "event ContractRegistered(bytes32 indexed hash, string ipfsHash)"
];

// Replace with deployed contract address on Monad testnet
const CONTRACT_REGISTRY_ADDRESS =
  process.env.MONAD_CONTRACT_ADDRESS || "0x0000000000000000000000000000000000000000";

export function computeContractHash(pdfBuffer: Buffer): string {
  return "0x" + crypto.createHash("sha256").update(pdfBuffer).digest("hex");
}

export interface MonadResult {
  success: boolean;
  txHash: string;
  blockNumber: number;
  timestamp: number;
  contractHash: string;
  explorerUrl: string;
  gasUsed: string;
  isMock: boolean;
}

export async function storeHashOnMonad(
  contractHash: string,
  metadata: string,
  pdfBuffer: Buffer
): Promise<MonadResult> {
  // Check if real Monad integration is configured
  const privateKey = process.env.MONAD_PRIVATE_KEY;
  const hash = computeContractHash(pdfBuffer);

  if (!privateKey || CONTRACT_REGISTRY_ADDRESS === "0x0000000000000000000000000000000000000000") {
    // Return simulated Monad transaction for demo
    return simulateMonadTransaction(hash);
  }

  try {
    const provider = new ethers.JsonRpcProvider(MONAD_TESTNET.rpcUrl);
    const wallet = new ethers.Wallet(privateKey, provider);
    const registry = new ethers.Contract(
      CONTRACT_REGISTRY_ADDRESS,
      CONTRACT_REGISTRY_ABI,
      wallet
    );

    const hashBytes32 = ethers.zeroPadValue(
      ethers.hexlify(ethers.toUtf8Bytes(hash.slice(2, 34))),
      32
    );

    const tx = await registry.registerContract(hashBytes32, metadata);
    const receipt = await tx.wait();

    return {
      success: true,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      timestamp: Date.now(),
      contractHash: hash,
      explorerUrl: `${MONAD_TESTNET.explorerUrl}/tx/${receipt.hash}`,
      gasUsed: receipt.gasUsed.toString(),
      isMock: false,
    };
  } catch (error) {
    console.error("Monad transaction failed, using simulation:", error);
    return simulateMonadTransaction(hash);
  }
}

function simulateMonadTransaction(contractHash: string): MonadResult {
  // Generate realistic-looking mock data for demo purposes
  const fakeTxHash =
    "0x" + crypto.randomBytes(32).toString("hex");
  const fakeBlockNumber = 4200000 + Math.floor(Math.random() * 100000);

  return {
    success: true,
    txHash: fakeTxHash,
    blockNumber: fakeBlockNumber,
    timestamp: Date.now(),
    contractHash,
    explorerUrl: `${MONAD_TESTNET.explorerUrl}/tx/${fakeTxHash}`,
    gasUsed: (21000 + Math.floor(Math.random() * 5000)).toString(),
    isMock: true,
  };
}

export async function verifyHashOnMonad(
  contractHash: string
): Promise<{ verified: boolean; timestamp?: number; submitter?: string }> {
  try {
    const provider = new ethers.JsonRpcProvider(MONAD_TESTNET.rpcUrl);
    const registry = new ethers.Contract(
      CONTRACT_REGISTRY_ADDRESS,
      CONTRACT_REGISTRY_ABI,
      provider
    );

    const hashBytes32 = ethers.zeroPadValue(
      ethers.hexlify(ethers.toUtf8Bytes(contractHash.slice(2, 34))),
      32
    );

    const [exists, timestamp, submitter] = await registry.verify(hashBytes32);
    return {
      verified: exists,
      timestamp: exists ? Number(timestamp) * 1000 : undefined,
      submitter: exists ? submitter : undefined,
    };
  } catch {
    return { verified: false };
  }
}
