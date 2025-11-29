"use client";

import { useReadContract, useWriteContract, useWaitForTransactionReceipt, useAccount, useWalletClient } from "wagmi";
import { parseAbiItem, encodeFunctionData } from "viem";
import { CONTRACT_ADDRESSES, ZYURA_ABI, NFT_ABI, ERC20_ABI, getContractAddresses } from "./contracts";
import { useMemo } from "react";

/**
 * Hook for interacting with ZYURA protocol contract
 */
export function useZyuraContract() {
  const { address } = useAccount();
  const { data: walletClient } = useWalletClient();
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash,
  });

  const addresses = useMemo(() => {
    try {
      return getContractAddresses();
    } catch (e) {
      return null;
    }
  }, []);

  // Purchase policy
  const purchasePolicy = async (
    productId: bigint,
    policyId: bigint,
    flightNumber: string,
    departureTime: bigint,
    metadataURI: string
  ): Promise<`0x${string}`> => {
    if (!addresses) throw new Error("Contract addresses not configured");
    if (!address) throw new Error("Wallet not connected");
    if (!walletClient) throw new Error("Wallet client not available");

    const hash = await walletClient.writeContract({
      address: addresses.ZYURA as `0x${string}`,
      abi: ZYURA_ABI,
      functionName: "purchasePolicy",
      args: [productId, policyId, flightNumber, departureTime, metadataURI],
    });

    return hash;
  };

  // Get policy
  const getPolicy = (policyId: bigint) => {
    if (!addresses) return null;
    
    const { data, isLoading, error } = useReadContract({
      address: addresses.ZYURA as `0x${string}`,
      abi: ZYURA_ABI,
      functionName: "getPolicy",
      args: [policyId],
    });

    return { data, isLoading, error };
  };

  // Get product
  const getProduct = (productId: bigint) => {
    if (!addresses) return null;
    
    const { data, isLoading, error } = useReadContract({
      address: addresses.ZYURA as `0x${string}`,
      abi: ZYURA_ABI,
      functionName: "getProduct",
      args: [productId],
    });

    return { data, isLoading, error };
  };

  // Calculate premium
  const calculatePremium = (productId: bigint) => {
    if (!addresses) return null;
    
    const { data, isLoading, error } = useReadContract({
      address: addresses.ZYURA as `0x${string}`,
      abi: ZYURA_ABI,
      functionName: "calculatePremium",
      args: [productId],
    });

    return { data, isLoading, error };
  };

  // Approve USDC spending
  const approveUSDC = async (amount: bigint): Promise<`0x${string}`> => {
    if (!addresses) throw new Error("Contract addresses not configured");
    if (!address) throw new Error("Wallet not connected");
    if (!walletClient) throw new Error("Wallet client not available");

    const hash = await walletClient.writeContract({
      address: addresses.USDC as `0x${string}`,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [addresses.ZYURA as `0x${string}`, amount],
    });

    return hash;
  };

  // Get USDC balance
  const getUSDCBalance = () => {
    if (!addresses || !address) return null;
    
    const { data, isLoading, error } = useReadContract({
      address: addresses.USDC as `0x${string}`,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [address],
    });

    return { data, isLoading, error };
  };

  // Get USDC allowance
  const getUSDCAllowance = () => {
    if (!addresses || !address) return null;
    
    const { data, isLoading, error } = useReadContract({
      address: addresses.USDC as `0x${string}`,
      abi: ERC20_ABI,
      functionName: "allowance",
      args: [address, addresses.ZYURA as `0x${string}`],
    });

    return { data, isLoading, error };
  };

  return {
    purchasePolicy,
    getPolicy,
    getProduct,
    calculatePremium,
    approveUSDC,
    getUSDCBalance,
    getUSDCAllowance,
    txHash: hash,
    isPending,
    isConfirming,
    isConfirmed,
    error,
    isReady: !!addresses && !!address,
  };
}

