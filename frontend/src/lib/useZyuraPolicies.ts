"use client";

import { useReadContract } from "wagmi";
import { useAccount } from "wagmi";
import { CONTRACT_ADDRESSES, ZYURA_ABI, getContractAddresses } from "./contracts";
import { useMemo, useEffect, useState } from "react";

/**
 * Hook to fetch user's policies
 * Note: For MVP, we'll need to track policy IDs (could use events or maintain a list)
 * This is a simplified version - in production, you'd want to index PolicyPurchased events
 */
export function useZyuraPolicies() {
  const { address } = useAccount();
  const addresses = useMemo(() => {
    try {
      return getContractAddresses();
    } catch {
      return null;
    }
  }, []);

  const [policyIds, setPolicyIds] = useState<bigint[]>([]);

  // For MVP: Try policy IDs 0-100 (you'd normally index events in production)
  useEffect(() => {
    if (!addresses || !address) return;
    
    // Fetch policy IDs from local storage or try scanning
    const stored = localStorage.getItem(`zyura_policies_${address}`);
    if (stored) {
      try {
        const ids = JSON.parse(stored).map((id: string) => BigInt(id));
        setPolicyIds(ids);
        return;
      } catch {}
    }

    // Try IDs 0-100 for MVP (scan recent policies)
    const ids: bigint[] = [];
    const now = Math.floor(Date.now() / 1000);
    // Try IDs around current timestamp
    for (let i = 0; i < 100; i++) {
      ids.push(BigInt((now % 1000000) - i));
    }
    setPolicyIds(ids);
  }, [addresses, address]);

  // Fetch all policies
  const contracts = useMemo(() => {
    if (!addresses || policyIds.length === 0) return [];
    return policyIds.map((policyId) => ({
      address: addresses.ZYURA as `0x${string}`,
      abi: ZYURA_ABI,
      functionName: "getPolicy" as const,
      args: [policyId],
    }));
  }, [addresses, policyIds]);

  // Filter policies for current user
  const userPolicies = useMemo(() => {
    // This would need to be implemented with actual contract reads
    // For now, return empty array - will be populated when we convert dashboard
    return [];
  }, []);

  return {
    policies: userPolicies,
    isLoading: false,
    error: null,
    isReady: !!addresses && !!address,
  };
}

/**
 * Hook to fetch a single policy by ID
 */
export function useZyuraPolicy(policyId: bigint | string) {
  const addresses = useMemo(() => {
    try {
      return getContractAddresses();
    } catch {
      return null;
    }
  }, []);

  const id = typeof policyId === "string" ? BigInt(policyId) : policyId;

  const { data, isLoading, error } = useReadContract({
    address: addresses?.ZYURA as `0x${string}`,
    abi: ZYURA_ABI,
    functionName: "getPolicy",
    args: [id],
    query: {
      enabled: !!addresses,
    },
  });

  return {
    policy: data as any,
    isLoading,
    error,
    isReady: !!addresses,
  };
}

