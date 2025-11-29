"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { WagmiProvider, useAccount, useConnect, useDisconnect, useBalance } from "wagmi";
import { http, createStorage } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { injected, metaMask, walletConnect } from "wagmi/connectors";
import { createConfig } from "@wagmi/core";

// Monad chain configuration
const monadTestnetChain = {
  id: parseInt(process.env.NEXT_PUBLIC_MONAD_TESTNET_CHAIN_ID || "10143"),
  name: "Monad Testnet",
  nativeCurrency: {
    decimals: 18,
    name: "Monad",
    symbol: "MON",
  },
  rpcUrls: {
    default: {
      http: [process.env.NEXT_PUBLIC_MONAD_TESTNET_RPC_URL || "https://testnet-rpc.monad.xyz"],
    },
  },
  blockExplorers: {
    default: {
      name: "Monad Explorer",
      url: process.env.NEXT_PUBLIC_MONAD_TESTNET_EXPLORER || "https://testnet.monadexplorer.com",
    },
  },
} as const;

// Determine which network to use
const network = process.env.NEXT_PUBLIC_NETWORK || "testnet";
const selectedChain = monadTestnetChain;

// Create wagmi config
const config = createConfig({
  chains: [selectedChain],
  connectors: [
    injected(),
    metaMask(),
    ...(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID 
      ? [walletConnect({ projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID })]
      : []
    ),
  ],
  transports: {
    [selectedChain.id]: http(),
  },
  ssr: true,
  storage: createStorage({
    storage: typeof window !== "undefined" ? window.localStorage : undefined,
  }),
});

const queryClient = new QueryClient();

type Props = { children: React.ReactNode };

// Wallet Context for backward compatibility
interface WalletContextType {
  connected: boolean;
  address: string | undefined;
  disconnect: () => void;
  connect: (connectorId?: string) => void;
  isConnecting: boolean;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

function WalletProviderContent({ children }: Props) {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();

  const handleConnect = useCallback(
    (connectorId?: string) => {
      const connector = connectorId
        ? connectors.find((c) => c.id === connectorId)
        : connectors[0];
      if (connector) {
        connect({ connector });
      }
    },
    [connectors, connect]
  );

  const value: WalletContextType = {
    connected: isConnected,
    address,
    disconnect,
    connect: handleConnect,
    isConnecting: isPending,
  };

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

export function WalletConnectionProvider({ children }: Props) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <WalletProviderContent>{children}</WalletProviderContent>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error("useWallet must be used within WalletConnectionProvider");
  }
  return context;
}

export function useWalletBalance() {
  const { address } = useAccount();
  const { data: balance } = useBalance({
    address,
  });
  return balance;
}

// Export wagmi hooks for direct use
export { useAccount, useConnect, useDisconnect, useBalance };
export { config as wagmiConfig };
