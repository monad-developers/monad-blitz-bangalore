require("@nomicfoundation/hardhat-toolbox");
require("@nomicfoundation/hardhat-ethers");
require("dotenv").config();

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    monadTestnet: {
      url: process.env.MONAD_TESTNET_RPC_URL || "https://testnet-rpc.monad.xyz",
      chainId: parseInt(process.env.MONAD_TESTNET_CHAIN_ID || "10143"),
      accounts: (() => {
        if (!process.env.PRIVATE_KEY) return [];
        const key = process.env.PRIVATE_KEY.trim();
        // Handle both formats: with 0x prefix (66 chars) or without (64 chars)
        if (key.length === 66 && key.startsWith('0x')) {
          return [key];
        } else if (key.length === 64) {
          return [`0x${key}`];
        }
        return [];
      })(),
      // Monad testnet requires higher gas price - try 10 gwei or fetch from network
      gasPrice: process.env.GAS_PRICE ? parseInt(process.env.GAS_PRICE) : 10000000000, // 10 gwei default
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
      // For localhost, Hardhat will use default accounts if no PRIVATE_KEY is provided
      accounts: (() => {
        if (!process.env.PRIVATE_KEY) return undefined;
        const key = process.env.PRIVATE_KEY.trim();
        // Handle both formats: with 0x prefix (66 chars) or without (64 chars)
        if (key.length === 66 && key.startsWith('0x')) {
          return [key];
        } else if (key.length === 64) {
          return [`0x${key}`];
        }
        return undefined; // undefined means use Hardhat's default accounts
      })(),
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
  etherscan: {
    apiKey: {
      monadTestnet: process.env.MONAD_EXPLORER_API_KEY || "",
    },
    customChains: [
      {
        network: "monadTestnet",
        chainId: parseInt(process.env.MONAD_TESTNET_CHAIN_ID || "10143"),
        urls: {
          apiURL: process.env.MONAD_TESTNET_EXPLORER_API || "https://testnet.monadexplorer.com/api",
          browserURL: process.env.MONAD_TESTNET_EXPLORER || "https://testnet.monadexplorer.com",
        },
      },
    ],
  },
  mocha: {
    timeout: 40000,
  },
};

