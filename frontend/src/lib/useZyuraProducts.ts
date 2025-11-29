"use client";

import { useReadContract, useReadContracts } from "wagmi";
import { CONTRACT_ADDRESSES, ZYURA_ABI, getContractAddresses } from "./contracts";
import { useMemo } from "react";

/**
 * Hook to fetch all products from ZYURA contract
 * Note: For MVP, we'll use a simple approach - try product IDs 0-10
 * In production, you'd want to emit events or maintain a product registry
 */
export function useZyuraProducts() {
  const addresses = useMemo(() => {
    try {
      return getContractAddresses();
    } catch {
      return null;
    }
  }, []);

  // Optimized: Only check IDs 1-5 (we know we have 5 products)
  const productIds = useMemo(() => Array.from({ length: 5 }, (_, i) => BigInt(i + 1)), []);
  
  const contracts = useMemo(() => {
    if (!addresses) return [];
    return productIds.map((productId) => ({
      address: addresses.ZYURA as `0x${string}`,
      abi: ZYURA_ABI,
      functionName: "getProduct" as const,
      args: [productId],
    })) as any;
  }, [addresses, productIds]);

  const { data: productsData, isLoading, error } = useReadContracts({
    contracts,
    query: {
      enabled: !!addresses && contracts.length > 0,
      retry: 1, // Retry once on failure
      staleTime: 30000, // Cache for 30 seconds
      gcTime: 60000, // Keep in cache for 1 minute
    },
  });

  const products = useMemo(() => {
    if (!productsData) return [];
    
    const validProducts: Array<{ id: string; product: any }> = [];
    
    productsData.forEach((result, index) => {
      if (result.status === "success" && result.result) {
        const product = result.result as any;
        
        // Log first product to see actual structure
        if (index === 0 && typeof window !== 'undefined') {
          console.log('[useZyuraProducts] First product raw:', product);
          console.log('[useZyuraProducts] Is array?', Array.isArray(product));
          console.log('[useZyuraProducts] Keys:', Object.keys(product || {}));
        }
        
        // Viem can return structs as arrays or objects depending on ABI format
        // Try object format first (named properties), then array format
        let productId: bigint | undefined;
        let isActive: boolean | undefined;
        
        if (product && typeof product === 'object') {
          // Object format: { id, delayThresholdMinutes, coverageAmount, ... }
          if ('id' in product) {
            productId = product.id;
            isActive = product.active;
          } 
          // Array format: [id, delayThresholdMinutes, coverageAmount, premiumRateBps, claimWindowHours, active]
          else if (Array.isArray(product) && product.length >= 6) {
            productId = product[0];
            isActive = product[5];
          }
          // Try indexed access as fallback
          else {
            productId = product[0] ?? product.id;
            isActive = product[5] ?? product.active;
          }
        }
        
        // Check if product exists (id !== 0) and is active
        if (productId && productId.toString() !== "0") {
          const parsedProduct = {
            id: product.id ?? product[0] ?? productId,
            delayThresholdMinutes: product.delayThresholdMinutes ?? product[1],
            coverageAmount: product.coverageAmount ?? product[2],
            premiumRateBps: product.premiumRateBps ?? product[3],
            claimWindowHours: product.claimWindowHours ?? product[4],
            active: product.active ?? product[5] ?? isActive ?? false,
          };
          
          // Only add if active (or if we can't determine, add it anyway for debugging)
          if (parsedProduct.active === true || parsedProduct.active === undefined) {
            validProducts.push({
              id: productIds[index].toString(),
              product: parsedProduct,
            });
          } else if (index === 0 && typeof window !== 'undefined') {
            console.warn('[useZyuraProducts] Product filtered (not active):', parsedProduct);
          }
        } else if (index === 0 && typeof window !== 'undefined') {
          console.warn('[useZyuraProducts] Product filtered (id is 0):', product);
        }
      } else if (result.status === "failure") {
        if (index === 0 && typeof window !== 'undefined') {
          console.error('[useZyuraProducts] Product fetch failed:', result.error);
        }
      }
    });

    return validProducts.sort((a, b) => Number(a.id) - Number(b.id));
  }, [productsData, productIds]);

  // Only show loading if we're actually waiting for data
  // If addresses aren't ready, don't show loading (show error state instead)
  const actualIsLoading = isLoading && !!addresses && contracts.length > 0;


  return {
    products,
    isLoading: actualIsLoading,
    error,
    isReady: !!addresses,
  };
}

/**
 * Hook to fetch a single product by ID
 */
export function useZyuraProduct(productId: bigint | string) {
  const addresses = useMemo(() => {
    try {
      return getContractAddresses();
    } catch {
      return null;
    }
  }, []);

  const id = typeof productId === "string" ? BigInt(productId) : productId;

  const { data, isLoading, error } = useReadContract({
    address: addresses?.ZYURA as `0x${string}`,
    abi: ZYURA_ABI,
    functionName: "getProduct",
    args: [id],
    query: {
      enabled: !!addresses,
    },
  });

  return {
    product: data as any,
    isLoading,
    error,
    isReady: !!addresses,
  };
}

