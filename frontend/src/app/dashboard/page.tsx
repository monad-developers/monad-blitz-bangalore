'use client';

import React, { useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Plane, ShieldCheck, Clock, FileText, Plus, ChevronDown, AlertCircle, CheckCircle2 } from "lucide-react";
import { Navbar1 } from "@/components/ui/navbar-1";
import { useAccount, useReadContract, useReadContracts, usePublicClient } from "wagmi";
import { toast } from "sonner";
import { formatEther, parseEther } from "viem";
import { motion, AnimatePresence } from "framer-motion";
import { useZyuraContract } from "@/lib/useZyuraContract";
import { useZyuraProducts } from "@/lib/useZyuraProducts";
import { CONTRACT_ADDRESSES, ZYURA_ABI, ERC20_ABI, NETWORK_CONFIG, getContractAddresses } from "@/lib/contracts";

// Import new components
import { PolicyCard } from "@/components/dashboard/PolicyCard";
import { SkeletonCard } from "@/components/dashboard/SkeletonCard";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { FormField } from "@/components/dashboard/FormField";
import { ProductStatsCard } from "@/components/dashboard/ProductStatsCard";
import { PolicyModal } from "@/components/dashboard/PolicyModal";
import { InteractiveTutorial } from "@/components/dashboard/InteractiveTutorial";
import { GlowingEffect } from "@/components/ui/glowing-effect";
import { Card, CardContent } from "@/components/ui/card";

export default function DashboardPage() {
  const router = useRouter();
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const zyuraContract = useZyuraContract();

  // Track if we've given wallet connect time to initialize (prevents blocking wallet connect)
  const [walletInitComplete, setWalletInitComplete] = useState(false);

  // Allow wallet connect to initialize - don't block immediately
  useEffect(() => {
    // Give wallet connect (autoConnect) time to initialize before checking connection
    // This prevents blocking wallet connect when it tries to access URLs with hash fragments
    const initTimer = setTimeout(() => {
      setWalletInitComplete(true);
    }, 1500); // Wait 1.5 seconds for wallet connect to initialize

    return () => clearTimeout(initTimer);
  }, []);

  // Redirect to home if wallet is not isConnected (after wallet connect has had time to initialize)
  useEffect(() => {
    // Only redirect after wallet connect has had time to initialize
    if (walletInitComplete && (!isConnected || !address)) {
      router.push('/');
    }
  }, [walletInitComplete, isConnected, address, router]);

  // Form state
  const [flightNumber, setFlightNumber] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [departureTime, setDepartureTime] = useState("");
  const [productId, setProductId] = useState("");
  const [pnr, setPnr] = useState("");

  // UI state
  const [showBuyForm, setShowBuyForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [isLoadingPolicies, setIsLoadingPolicies] = useState(false);
  const [lastTxSig, setLastTxSig] = useState<string | null>(null);

  // Data state
  const [products, setProducts] = useState<Array<{ id: string }>>([]);
  const [selectedProductInfo, setSelectedProductInfo] = useState<any | null>(null);
  const [myPolicies, setMyPolicies] = useState<any[]>([]);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [policyModalData, setPolicyModalData] = useState<any>(null);
  const [fetchedPassenger, setFetchedPassenger] = useState<any | null>(null);
  const [isFetchingPnr, setIsFetchingPnr] = useState(false);
  const [pnrStatus, setPnrStatus] = useState<"fetching" | "found" | "not-found" | null>(null);
  const [activeSection, setActiveSection] = useState<string>("dashboard");
  const [showAllPolicies, setShowAllPolicies] = useState(false);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);

  // Funny loading messages
  const loadingMessages = [
    "We're currently on devent, please hold on...",
    "Fetching policies from the blockchain...",
    "Counting your insurance policies...",
    "Loading your flight protection data...",
    "Almost there! Just a moment...",
    "Scanning the blockchain for your policies...",
    "Gathering your insurance details...",
    "Hold tight! We're fetching your policies...",
    "Loading your coverage information...",
    "Just a sec, we're on it!",
  ];

  // Rotate loading messages while policies are loading
  useEffect(() => {
    if (!isLoadingPolicies) {
      setLoadingMessageIndex(0);
      return;
    }

    const interval = setInterval(() => {
      setLoadingMessageIndex((prev) => (prev + 1) % loadingMessages.length);
    }, 2000); // Change message every 2 seconds

    return () => clearInterval(interval);
  }, [isLoadingPolicies, loadingMessages.length]);

  // Time options for departure time selector
  const timeOptions = React.useMemo(() => {
    const options: { value: string; label: string }[] = [];
    for (let h = 0; h < 24; h++) {
      for (let m = 0; m < 60; m += 30) {
        const hh = String(h).padStart(2, "0");
        const mm = String(m).padStart(2, "0");
        const value = `${hh}:${mm}`;
        const date = new Date();
        date.setHours(h, m, 0, 0);
        const label = date.toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
        });
        options.push({ value, label });
      }
    }
    return options;
  }, []);

  // Products are now loaded via useZyuraProducts hook (no need to call fetchProducts)
  // The hook handles loading automatically with parallel requests

  // Fetch policies when wallet connects
  useEffect(() => {
    if (isConnected && address) {
      fetchMyPolicies();
    } else {
      setMyPolicies([]);
    }
  }, [isConnected, address]);

  // Scroll spy to track active section
  useEffect(() => {
    const handleScroll = () => {
      const sections = ['dashboard', 'buy', 'policies'];
      const scrollPosition = window.scrollY + 150; // Offset for navbar

      for (let i = sections.length - 1; i >= 0; i--) {
        const section = document.getElementById(sections[i]);
        if (section) {
          const offsetTop = section.offsetTop;
          if (scrollPosition >= offsetTop) {
            setActiveSection(sections[i]);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll);
    handleScroll(); // Check on mount

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Handle hash navigation on mount and when navigating from other pages
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash && ['dashboard', 'buy', 'policies'].includes(hash)) {
      setTimeout(() => {
        const element = document.getElementById(hash);
        if (element) {
          const offset = 120; // Navbar height + padding
          const elementPosition = element.getBoundingClientRect().top + window.pageYOffset;
          const offsetPosition = elementPosition - offset;

          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
          });
          setActiveSection(hash);
        }
      }, 300); // Wait for page to render
    }
  }, []);

  // Listen for hash changes (e.g., browser back/forward)
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.slice(1);
      if (hash && ['dashboard', 'buy', 'policies'].includes(hash)) {
        setTimeout(() => {
          const element = document.getElementById(hash);
          if (element) {
            const offset = 120;
            const elementPosition = element.getBoundingClientRect().top + window.pageYOffset;
            const offsetPosition = elementPosition - offset;
            window.scrollTo({
              top: offsetPosition,
              behavior: 'smooth'
            });
            setActiveSection(hash);
          }
        }, 100);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Auto-fetch PNR data when user enters 6-character PNR
  useEffect(() => {
    if (!pnr || pnr.length !== 6) {
      setFetchedPassenger(null);
      setPnrStatus(null);
      return;
    }

    const fetchPnrData = async () => {
      setIsFetchingPnr(true);
      setPnrStatus("fetching");
      try {
        const response = await fetch(`/api/zyura/pnr/search?pnr=${encodeURIComponent(pnr)}`);
        if (response.ok) {
          const data = await response.json();
          if (data.flight_number) setFlightNumber(data.flight_number);
          if (data.date) setDepartureDate(data.date);
          if (data.scheduled_departure_unix) {
            const depDate = new Date(data.scheduled_departure_unix * 1000);
            const hours = String(depDate.getUTCHours()).padStart(2, "0");
            const minutes = String(depDate.getUTCMinutes()).padStart(2, "0");
            setDepartureTime(`${hours}:${minutes}`);
          }
          if (data.passenger) {
            setFetchedPassenger(data.passenger);
          }
          setPnrStatus("found");
          toast.success("PNR found! Details auto-filled.");
        } else {
          setPnrStatus("not-found");
        }
      } catch (error) {
        console.error("Error fetching PNR:", error);
        setPnrStatus("not-found");
      } finally {
        setIsFetchingPnr(false);
      }
    };

    fetchPnrData();
  }, [pnr]);

  // Use the products hook (optimized - parallel requests)
  const { products: productsData, isLoading: isLoadingProductsData } = useZyuraProducts();

  // Update products state from hook data (optimized - uses parallel requests)
  useEffect(() => {
    console.log('[Dashboard] Products update:', {
      productsDataLength: productsData?.length || 0,
      isLoadingProductsData,
      currentProducts: products.length,
      hasProductsData: !!productsData,
    });

    // Always update loading state based on hook
    setIsLoadingProducts(isLoadingProductsData);

    if (productsData && productsData.length > 0) {
      const productIds = productsData.map(p => ({ id: p.id }));
      setProducts(productIds);
      
      // Auto-select first product if none selected
      if (!productId && productIds.length > 0) {
        const firstId = productIds[0].id;
        setProductId(firstId);
        // Load product details
        showProductById(firstId).catch(() => {});
      }
    } else if (!isLoadingProductsData && productsData !== undefined) {
      // Query completed but no products found
      console.warn('[Dashboard] Query completed but no products found');
      // Keep existing products or set empty array
      if (products.length === 0) {
        setProducts([]);
      }
    }
  }, [productsData, isLoadingProductsData, productId]);

  // Legacy fetchProducts - now just uses hook data
  const fetchProducts = async () => {
    // Products are now loaded via useZyuraProducts hook
    // This function is kept for compatibility but does nothing
      setIsLoadingProducts(false);
  };

  const fetchMyPolicies = async () => {
    try {
      setIsLoadingPolicies(true);
      if (!address) {
        setMyPolicies([]);
        return;
      }
      
      const addresses = getContractAddresses();
      const items: any[] = [];
      let policyIds: bigint[] = [];
      
      // STEP 1: Fetch from GitHub first for instant display (fast!)
      // GitHub structure: metadata/{walletAddress}/{policyId}/policy.json
      const GITHUB_NFT_REPO = process.env.NEXT_PUBLIC_GITHUB_NFT_REPO || "alienx5499/zyura-monad-nft-metadata";
      const GITHUB_BRANCH = process.env.NEXT_PUBLIC_GITHUB_BRANCH || "main";
      
      try {
        // GitHub stores wallet addresses in checksummed format (mixed case)
        // First, list all wallet directories and find the one matching our address (case-insensitive)
        const metadataListUrl = `https://api.github.com/repos/${GITHUB_NFT_REPO}/contents/metadata?ref=${GITHUB_BRANCH}`;
        const metadataListResponse = await fetch(metadataListUrl, { 
          cache: "no-store",
          headers: {
            Accept: "application/vnd.github.v3+json",
          }
        });
        
        let walletAddressInGitHub: string | null = null;
        
        if (metadataListResponse.ok) {
          const walletDirs = await metadataListResponse.json();
          if (Array.isArray(walletDirs)) {
            // Find wallet directory that matches our address (case-insensitive)
            const matchingWallet = walletDirs.find((item: any) => 
              item.type === "dir" && item.name.toLowerCase() === address.toLowerCase()
            );
            
            if (matchingWallet) {
              walletAddressInGitHub = matchingWallet.name; // Use the exact format from GitHub
            }
          }
        }
        
        // If we found the wallet directory, fetch its policies
        if (walletAddressInGitHub) {
          const metadataUrl = `https://raw.githubusercontent.com/${GITHUB_NFT_REPO}/${GITHUB_BRANCH}/metadata/${walletAddressInGitHub}`;
          const listUrl = `https://api.github.com/repos/${GITHUB_NFT_REPO}/contents/metadata/${walletAddressInGitHub}?ref=${GITHUB_BRANCH}`;
          const listResponse = await fetch(listUrl, { 
            cache: "no-store",
            headers: {
              Accept: "application/vnd.github.v3+json",
            }
          });
          
          if (listResponse.ok) {
            const policyDirs = await listResponse.json();
            if (Array.isArray(policyDirs)) {
              // Fetch policy.json for each policy
              const githubPolicies = await Promise.all(
                policyDirs
                  .filter((item: any) => item.type === "dir")
                  .map(async (policyDir: any) => {
                    const policyIdStr = policyDir.name;
                    const policyJsonUrl = `${metadataUrl}/${policyIdStr}/policy.json?t=${Date.now()}`;
                    
                    try {
                      const policyResponse = await fetch(policyJsonUrl, { cache: "no-store" });
                      if (policyResponse.ok) {
                        const policyMetadata = await policyResponse.json();
                        const policyId = BigInt(policyIdStr);
                        policyIds.push(policyId);
                        
                        // Extract data from metadata
                        const flightAttr = policyMetadata.attributes?.find((attr: any) => 
                          attr.trait_type === "Flight" && attr.value && attr.value !== "—"
                        );
                        const departureAttr = policyMetadata.attributes?.find((attr: any) => 
                          attr.trait_type === "Departure" && attr.value && attr.value !== "—"
                        );
                        
                        return {
                          id: policyIdStr,
                          fromGitHub: true,
                          flight_number: flightAttr?.value || policyMetadata.flight_number || "",
                          departure_time: departureAttr?.value 
                            ? Math.floor(new Date(departureAttr.value).getTime() / 1000).toString()
                            : policyMetadata.departure_time?.toString() || "",
                          metadata: policyMetadata,
                        };
                      }
                    } catch (error) {
                      console.warn(`Error fetching policy ${policyIdStr} from GitHub:`, error);
                    }
                    return null;
                  })
              );
              
              // Filter out nulls - we'll use these as initial display
              const validGithubPolicies = githubPolicies.filter((p: any): p is NonNullable<typeof p> => p !== null);
              if (validGithubPolicies.length > 0) {
                console.log(`Found ${validGithubPolicies.length} policies from GitHub - showing instantly`);
                // Store GitHub policies temporarily - will be updated with blockchain data below
                for (const ghPolicy of validGithubPolicies) {
                  // Add placeholder data from GitHub (will be replaced with blockchain data)
                  items.push({
                    id: ghPolicy.id,
                    product_id: ghPolicy.metadata?.attributes?.find((a: any) => a.trait_type === "Product ID")?.value || "",
                    flight_number: ghPolicy.flight_number,
                    departure_time: ghPolicy.departure_time,
                    premium_paid: "0", // Will be updated from blockchain
                    coverage_amount: "0", // Will be updated from blockchain
                    status: 0, // Will be updated from blockchain
                    created_at: "0", // Will be updated from blockchain
                    nftTokenId: ghPolicy.metadata?.tokenId?.toString() || "",
                    fromGitHub: true,
                  });
                }
              }
            }
          }
        } else {
          console.log(`No GitHub metadata directory found for wallet ${address} - will fetch from blockchain`);
        }
      } catch (error) {
        console.warn("Error fetching policies from GitHub (will fallback to blockchain):", error);
      }
      
      // STEP 2: If no policies from GitHub, fallback to blockchain query
      // Also fetch payout transaction hashes and verify/update policy data from blockchain
      const payoutTxMap = new Map<string, string>();
      let currentBlock: bigint | undefined;
      
      if (publicClient) {
        try {
          currentBlock = await publicClient.getBlockNumber();
        } catch (error) {
          console.error("Error getting current block number:", error);
        }
      }
      
      // If we didn't get policies from GitHub, query blockchain events
      if (policyIds.length === 0 && publicClient && currentBlock) {
        try {
          const policyPurchasedEvent = ZYURA_ABI.find(
            (item: any) => item.type === "event" && item.name === "PolicyPurchased"
          );

          if (policyPurchasedEvent) {
            // Query recent blocks (last 50,000 blocks) in batches of 100 (RPC limit)
            const lookbackBlocks = BigInt(50000);
            const fromBlock = currentBlock > lookbackBlocks ? currentBlock - lookbackBlocks : BigInt(0);
            const batchSize = BigInt(100);
            const allPurchaseEvents: any[] = [];

            // Query events in batches
            let blockStart = fromBlock;
            while (blockStart < currentBlock) {
              const blockEnd = blockStart + batchSize - BigInt(1) > currentBlock 
                ? currentBlock 
                : blockStart + batchSize - BigInt(1);
              
              try {
                const batchEvents = await publicClient.getLogs({
                  address: addresses.ZYURA as `0x${string}`,
                  event: policyPurchasedEvent as any,
                  args: {
                    policyholder: address as `0x${string}`,
                  },
                  fromBlock: blockStart,
                  toBlock: blockEnd,
                });
                allPurchaseEvents.push(...batchEvents);
              } catch (error) {
                // Skip this batch and continue
                console.warn(`Error fetching events from block ${blockStart} to ${blockEnd}:`, error);
              }
              
              blockStart = blockEnd + BigInt(1);
            }

            // Extract policy IDs from events
            for (const event of allPurchaseEvents) {
              const eventWithArgs = event as any;
              const policyId = eventWithArgs.args?.policyId;
              if (policyId) {
                policyIds.push(BigInt(policyId.toString()));
              }
            }
          }
        } catch (error) {
          console.error("Error fetching PolicyPurchased events:", error);
        }
      }
      
      // Query PayoutProcessed events to get transaction hashes for paid-out policies
      try {
        // Get the event ABI from ZYURA_ABI
        const payoutProcessedEvent = ZYURA_ABI.find(
          (item: any) => item.type === "event" && item.name === "PayoutProcessed"
        );

        if (payoutProcessedEvent && publicClient && currentBlock) {
          // Query recent blocks (last 50,000 blocks) in batches of 100 (RPC limit)
          const lookbackBlocks = BigInt(50000);
          const fromBlock = currentBlock > lookbackBlocks ? currentBlock - lookbackBlocks : BigInt(0);
          const batchSize = BigInt(100);
          const allPayoutEvents: any[] = [];

          // Query events in batches
          let blockStart = fromBlock;
          while (blockStart < currentBlock) {
            const blockEnd = blockStart + batchSize - BigInt(1) > currentBlock 
              ? currentBlock 
              : blockStart + batchSize - BigInt(1);
            
            try {
              const batchEvents = await publicClient.getLogs({
                address: addresses.ZYURA as `0x${string}`,
                event: payoutProcessedEvent as any,
                args: {
                  policyholder: address as `0x${string}`,
                },
                fromBlock: blockStart,
                toBlock: blockEnd,
              });
              allPayoutEvents.push(...batchEvents);
            } catch (error) {
              // Skip this batch and continue
              console.warn(`Error fetching payout events from block ${blockStart} to ${blockEnd}:`, error);
            }
            
            blockStart = blockEnd + BigInt(1);
          }

          for (const event of allPayoutEvents) {
            const eventWithArgs = event as any;
            const policyId = eventWithArgs.args?.policyId?.toString();
            if (policyId && event.transactionHash) {
              payoutTxMap.set(policyId, event.transactionHash);
            }
          }
        }
      } catch (error) {
        console.error("Error fetching payout events:", error);
      }

      // STEP 3: Fetch full policy data from blockchain for all policy IDs
      // This updates GitHub data with accurate on-chain status, amounts, etc.
      const blockchainPolicyMap = new Map<string, any>();
      
      // Fetch all policies from blockchain in parallel
      const policyPromises = policyIds.map(async (policyId) => {
        try {
          const policy = await publicClient?.readContract({
            address: addresses.ZYURA as `0x${string}`,
            abi: ZYURA_ABI,
            functionName: "getPolicy",
            args: [policyId],
          }) as any;
          
          if (policy && policy.policyholder && policy.policyholder.toLowerCase() === address.toLowerCase()) {
            const policyIdStr = policy.id?.toString();
            return {
              id: policyIdStr,
              product_id: policy.productId?.toString(),
              flight_number: policy.flightNumber,
              departure_time: policy.departureTime?.toString(),
              premium_paid: policy.premiumPaid?.toString(),
              coverage_amount: policy.coverageAmount?.toString(),
              status: policy.status,
              created_at: policy.createdAt?.toString(),
              nftTokenId: policy.nftTokenId?.toString(),
              payoutTxHash: payoutTxMap.get(policyIdStr) || null,
            };
          }
        } catch {
          // Policy doesn't exist - skip
        }
        return null;
      });
      
      const blockchainPolicies = (await Promise.all(policyPromises)).filter((p: any): p is NonNullable<typeof p> => p !== null);
      
      // Create a map of blockchain policies by ID
      for (const blockchainPolicy of blockchainPolicies) {
        if (blockchainPolicy) {
          blockchainPolicyMap.set(blockchainPolicy.id, blockchainPolicy);
        }
      }
      
      // Merge: Replace GitHub items with blockchain data (more accurate)
      // If blockchain fetch failed for a policy, keep the GitHub data
      const finalItems: any[] = [];
      const processedIds = new Set<string>();
      
      // First, add all blockchain policies (most accurate)
      for (const blockchainPolicy of blockchainPolicies) {
        if (blockchainPolicy) {
          finalItems.push(blockchainPolicy);
          processedIds.add(blockchainPolicy.id);
        }
      }
      
      // Then, add GitHub policies that weren't found in blockchain (fallback)
      for (const item of items) {
        if (item.fromGitHub && !processedIds.has(item.id)) {
          finalItems.push(item);
        }
      }
      
      items.length = 0;
      items.push(...finalItems);
      
      items.sort((a, b) => Number((b.created_at ?? 0)) - Number((a.created_at ?? 0)));
      setMyPolicies(items);
    } catch (e) {
      console.error("Error fetching policies:", e);
    } finally {
      setIsLoadingPolicies(false);
    }
  };

  const showProductById = async (id: string) => {
    try {
      const idNum = parseInt(id, 10);
      if (Number.isNaN(idNum)) return;
      
      const addresses = getContractAddresses();
      const product = await publicClient?.readContract({
        address: addresses.ZYURA as `0x${string}`,
        abi: ZYURA_ABI,
        functionName: "getProduct",
        args: [BigInt(idNum)],
      }) as any;
      
      if (!product) {
        toast.error("Product not found");
        return;
      }
      
      // Extract product data - viem returns structs as objects with named properties
      let productId: bigint | undefined;
      let delayThresholdMinutes: number | undefined;
      let coverageAmount: bigint | undefined;
      let premiumRateBps: number | undefined;
      let claimWindowHours: number | undefined;
      let active: boolean | undefined;
      
      if (Array.isArray(product) && product.length >= 6) {
        // Array format: [id, delayThresholdMinutes, coverageAmount, premiumRateBps, claimWindowHours, active]
        productId = product[0];
        delayThresholdMinutes = Number(product[1]);
        coverageAmount = product[2];
        premiumRateBps = Number(product[3]);
        claimWindowHours = Number(product[4]);
        active = Boolean(product[5]);
      } else if (product && typeof product === 'object') {
        // Object format with named properties
        productId = product.id ?? product[0];
        delayThresholdMinutes = product.delayThresholdMinutes !== undefined ? Number(product.delayThresholdMinutes) : (product[1] !== undefined ? Number(product[1]) : undefined);
        coverageAmount = product.coverageAmount ?? product[2];
        premiumRateBps = product.premiumRateBps !== undefined ? Number(product.premiumRateBps) : (product[3] !== undefined ? Number(product[3]) : undefined);
        claimWindowHours = product.claimWindowHours !== undefined ? Number(product.claimWindowHours) : (product[4] !== undefined ? Number(product[4]) : undefined);
        active = product.active !== undefined ? Boolean(product.active) : (product[5] !== undefined ? Boolean(product[5]) : undefined);
      }
      
      if (!productId || productId.toString() === "0") {
        toast.error("Product not found");
        return;
      }
      
      // Create normalized product with all field name variations
      const normalizedProduct = {
        id: productId,
        product_id: productId,
        productId: productId,
        delayThresholdMinutes,
        delay_threshold_minutes: delayThresholdMinutes,
        coverageAmount,
        coverage_amount: coverageAmount,
        premiumRateBps,
        premium_rate_bps: premiumRateBps,
        claimWindowHours,
        claim_window_hours: claimWindowHours,
        active,
      };
      
      setSelectedProductInfo(normalizedProduct);
    } catch (e: any) {
      console.error('[showProductById] Error:', e);
      toast.error("Failed to load product", { description: e.message });
    }
  };

  const handleBuy = async () => {
    if (!pnr || !flightNumber || !departureDate || !departureTime || !productId) {
      toast.error("Please fill all required fields");
      return;
    }
    
    if (pnr.length !== 6) {
      toast.error("PNR must be exactly 6 characters");
      return;
    }

    if (!isConnected || !address) {
      toast.error("Please connect your wallet");
      return;
    }

    setIsSubmitting(true);
    
    // Track uploaded files for cleanup on failure
    const uploadedFiles: string[] = [];
    
    const cleanupUploadedFiles = async () => {
      if (uploadedFiles.length === 0) return;
      
      console.log("Cleaning up uploaded files due to transaction failure...");
      for (const filePath of uploadedFiles) {
        try {
          await fetch("/api/github/delete", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filePath,
              message: `Cleanup: Remove orphaned file due to failed transaction`,
            }),
          });
          console.log(`Cleaned up: ${filePath}`);
        } catch (cleanupError) {
          console.warn(`Failed to cleanup ${filePath}:`, cleanupError);
        }
      }
    };
    
    try {
      if (!publicClient || !zyuraContract.isReady) {
        throw new Error("Contract not ready. Please check your connection.");
      }

      const addresses = getContractAddresses();
      const departureDateTime = new Date(`${departureDate}T${departureTime}:00Z`);
      const departureUnix = Math.floor(departureDateTime.getTime() / 1000);
      const policyId = BigInt(Math.floor(Date.now() / 1000) % 1000000);
      const productIdNum = BigInt(parseInt(productId, 10));

      // Get product info from contract
      toast.info("Fetching product information...");
      const product = await publicClient.readContract({
        address: addresses.ZYURA as `0x${string}`,
        abi: ZYURA_ABI,
        functionName: "getProduct",
        args: [productIdNum],
      }) as any;

      if (!product || !product.id || product.id.toString() === "0" || !product.active) {
        throw new Error("Selected product not found or inactive");
      }

      // Calculate premium using contract function
      const premiumAmount = await publicClient.readContract({
        address: addresses.ZYURA as `0x${string}`,
        abi: ZYURA_ABI,
        functionName: "calculatePremium",
        args: [productIdNum],
      }) as bigint;

      toast.info("Preparing metadata and assets...");

      // Load and customize SVG template
      const svgResponse = await fetch("/zyura-nft-insurance.svg");
      let svg = await svgResponse.text();
      const departureIso = new Date(departureDateTime.getTime()).toISOString();

      // Get USDC decimals (assuming 6 for USDC, adjust if needed)
      const usdcDecimals = BigInt(6);
      const decimalsMultiplier = BigInt(10) ** usdcDecimals;
      const premiumUsd = (Number(premiumAmount) / Number(decimalsMultiplier)).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const coverageUsd = (Number(product.coverageAmount) / Number(decimalsMultiplier)).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

      svg = svg
        .replaceAll("[FLIGHT_NUMBER]", flightNumber)
        .replaceAll("[POLICY_ID]", policyId.toString())
        .replaceAll("[PRODUCT_ID]", productId)
        .replaceAll("[DEPARTURE_ISO]", departureIso)
        .replaceAll("[PREMIUM_6DP]", premiumUsd)
        .replaceAll("[COVERAGE_6DP]", coverageUsd)
        .replaceAll("[PNR]", pnr || "[PNR]");

      // Upload SVG
      const svgFilename = `${address}/${policyId}/policy.svg`;
      const svgUploadResponse = await fetch("/api/github/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: svg,
          filePath: svgFilename,
          message: `Add SVG image for ZYURA Policy ${policyId}`,
        }),
      });

      if (!svgUploadResponse.ok) {
        const error = await svgUploadResponse.json();
        throw new Error(`Failed to upload SVG: ${error.error || "Unknown error"}`);
      }

      const { url: svgUrl } = await svgUploadResponse.json();
      uploadedFiles.push(svgFilename); // Track for cleanup

      // Create metadata
      const metadata = {
        name: `ZYURA Policy ${policyId} ${flightNumber}`,
        symbol: "ZYURA",
        image: svgUrl,
        attributes: [
          { trait_type: "Product ID", value: productId },
          { trait_type: "Policy ID", value: policyId.toString() },
          { trait_type: "Flight", value: flightNumber },
          { trait_type: "PNR", value: pnr || "N/A" },
          { trait_type: "Departure", value: departureIso },
          { trait_type: "Premium", value: premiumAmount.toString() },
          { trait_type: "Wallet Address", value: address || "" },
        ],
      };

      // Upload metadata
      const metadataFilename = `${address}/${policyId}/policy.json`;
      const metadataUploadResponse = await fetch("/api/github/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: JSON.stringify(metadata, null, 2),
          filePath: metadataFilename,
          message: `Add/update metadata for ZYURA Policy ${policyId}`,
        }),
      });

      if (!metadataUploadResponse.ok) {
        const error = await metadataUploadResponse.json();
        throw new Error(`Failed to upload metadata: ${error.error || "Unknown error"}`);
      }

      const { url: metadataUri } = await metadataUploadResponse.json();
      uploadedFiles.push(metadataFilename); // Track for cleanup

      toast.info("Checking USDC allowance...");

      // Check current USDC allowance
      const currentAllowance = await publicClient.readContract({
        address: addresses.USDC as `0x${string}`,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [address!, addresses.ZYURA as `0x${string}`],
      }) as bigint;

      // Approve USDC if needed
      if (currentAllowance < premiumAmount) {
        toast.info("Approving USDC spending...");
        const approveHash = await zyuraContract.approveUSDC(premiumAmount);
        if (!publicClient) throw new Error("Public client not available");
        toast.info("Waiting for approval confirmation...");
        await publicClient.waitForTransactionReceipt({ hash: approveHash });
        toast.success("USDC approved!");
      }

      toast.info("Purchasing policy...");

      // Purchase policy
      const purchaseHash = await zyuraContract.purchasePolicy(
        productIdNum,
        policyId,
        flightNumber,
        BigInt(departureUnix),
        metadataUri
      );

      if (!publicClient) {
        throw new Error("Public client not available");
      }

      toast.info("Waiting for transaction confirmation...");
      const receipt = await publicClient.waitForTransactionReceipt({ hash: purchaseHash });

      if (receipt.status === "reverted") {
        throw new Error("Transaction reverted. Please check your inputs and try again.");
      }

      setLastTxSig(purchaseHash);

      // Save policy ID to localStorage for future fetching
      if (address) {
        const stored = localStorage.getItem(`zyura_policies_${address}`);
        const policyIds = stored ? JSON.parse(stored) : [];
        if (!policyIds.includes(policyId.toString())) {
          policyIds.push(policyId.toString());
          localStorage.setItem(`zyura_policies_${address}`, JSON.stringify(policyIds));
        }
      }

      toast.success("Insurance purchased successfully!", {
        description: `Transaction: ${purchaseHash.slice(0, 8)}...${purchaseHash.slice(-8)}`
      });

      // Update flight repository with policy information
      try {
        toast.info("Updating flight records...");
        
        const flightUpdateResponse = await fetch("/api/zyura/flight/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            flight_number: flightNumber,
            date: departureDate, // YYYY-MM-DD format
            departure_unix: departureUnix, // Scheduled departure time
            policyId: Number(policyId), // Convert BigInt to number for JSON serialization
            pnr: pnr,
            passenger: fetchedPassenger,
            wallet: address || "",
            nft_metadata_url: metadataUri,
          }),
        });

        if (!flightUpdateResponse.ok) {
          const error = await flightUpdateResponse.json();
          console.warn("Failed to update flight repository:", error);
          // Don't throw error here - policy purchase was successful
        } else {
          console.log("Flight repository updated with policy information");
        }
      } catch (flightUpdateError) {
        console.warn("Failed to update flight repository:", flightUpdateError);
        // Don't throw error here - policy purchase was successful
      }

      // Reset form
      setFlightNumber("");
      setDepartureDate("");
      setDepartureTime("");
      setPnr("");
      setProductId("");
      setFetchedPassenger(null);
      setPnrStatus(null);
      setShowBuyForm(false);

      // Refresh policies
      fetchMyPolicies();
    } catch (error: any) {
      console.error("Purchase error:", error);
      
      // Clean up any uploaded files since the transaction failed
      await cleanupUploadedFiles();
      
      toast.error("Purchase failed", {
        description: error.message || "Please try again"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openPolicyModal = async (policy: any) => {
    const toNum = (v: any) => Number((v ?? 0).toString());
    const policyId = toNum(policy.id);
    const productIdAttr = toNum(policy.product_id);
    const dep = toNum(policy.departure_time);
    const premium6 = toNum(policy.premium_paid);
    const coverage6 = toNum(policy.coverage_amount);

    let status = 'Unknown';
    if (policy.status !== undefined && policy.status !== null) {
      // Handle numeric enum values (0=Active, 1=PaidOut, 2=Expired)
      if (typeof policy.status === 'number') {
        if (policy.status === 0) status = 'Active';
        else if (policy.status === 1) status = 'PaidOut';
        else if (policy.status === 2) status = 'Expired';
      }
      // Handle BigInt enum values
      else if (typeof policy.status === 'bigint') {
        if (policy.status === BigInt(0)) status = 'Active';
        else if (policy.status === BigInt(1)) status = 'PaidOut';
        else if (policy.status === BigInt(2)) status = 'Expired';
      }
      // Handle object format (ethers.js might return enum as object)
      else if (typeof policy.status === 'object') {
        if (policy.status.Active !== undefined || policy.status.active !== undefined) {
          status = 'Active';
        } else if (policy.status.PaidOut !== undefined || policy.status.paidOut !== undefined || policy.status.paid_out !== undefined) {
          status = 'PaidOut';
        } else if (policy.status.Expired !== undefined || policy.status.expired !== undefined) {
          status = 'Expired';
        } else {
          const keys = Object.keys(policy.status);
          if (keys.length > 0) {
            status = keys[0];
          }
        }
      }
      // Handle string format
      else if (typeof policy.status === 'string') {
        status = policy.status;
      }
    }

    const departureIso = new Date(dep * 1000).toISOString();
    const premiumUsd = (premium6 / 1_000_000).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    const coverageUsd = (coverage6 / 1_000_000).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

    const explorerBase = NETWORK_CONFIG.explorer;
    const explorerUrl = `${explorerBase}/address/${address}`;

    // Try to fetch NFT metadata and image
    let imageUrl: string | undefined;
    let metadataUrl: string | undefined;

    // Generate expected URLs based on GitHub structure (with /metadata/ folder)
    const expectedSvgUrl = `https://raw.githubusercontent.com/alienx5499/zyura-monad-nft-metadata/main/metadata/${address}/${policyId}/policy.svg`;
    const expectedJsonUrl = `https://raw.githubusercontent.com/alienx5499/zyura-monad-nft-metadata/main/metadata/${address}/${policyId}/policy.json`;

    try {
      // Try to fetch the metadata JSON
      const metadataResponse = await fetch(expectedJsonUrl);
      if (metadataResponse.ok) {
        const metadata = await metadataResponse.json();
        imageUrl = metadata.image || expectedSvgUrl;
        metadataUrl = expectedJsonUrl;
        console.log('NFT metadata loaded:', expectedJsonUrl);
      } else {
        // Fallback to expected SVG URL
        imageUrl = expectedSvgUrl;
        console.log('JSON not found, trying SVG directly:', expectedSvgUrl);
      }
    } catch (error) {
      console.log('Could not fetch NFT metadata, using fallback:', error);
      imageUrl = expectedSvgUrl;
    }

    setPolicyModalData({
      policyId,
      productId: productIdAttr,
      status,
      flight: policy.flight_number || '',
      departureIso,
      premiumUsd,
      coverageUsd,
      explorerUrl,
      imageUrl,
      metadataUrl,
      expectedJsonUrl,
      expectedSvgUrl,
    });
    setShowPolicyModal(true);
  };

  // Don't show dashboard content to unisConnected users
  // But allow page to mount so wallet connect can initialize
  // Redirect will happen via useEffect above after wallet connect has initialized
  if (!isConnected || !address) {
    // Show blank/loading screen - don't render dashboard content
    // Page still mounts in background for wallet connect to initialize
    return null;
  }

  return (
    <>
      <Navbar1 />
      <main className="min-h-screen bg-black pt-24 pb-16">
        <div className="container mx-auto max-w-7xl px-4 md:px-6 lg:px-8">
          {/* Header */}
          <motion.div
            id="dashboard"
            data-section="dashboard"
            initial={{ opacity: 0, y: -30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ 
              type: "spring", 
              stiffness: 100, 
              damping: 15,
              duration: 0.6 
            }}
            className="mb-8 md:mb-12 scroll-mt-32"
          >
            <motion.h1 
              className="text-4xl md:text-5xl font-bold text-white mb-3"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1, type: "spring", stiffness: 100 }}
            >
              Dashboard
            </motion.h1>
            <motion.p 
              className="text-gray-400 text-lg"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 100 }}
            >
              Manage your flight delay insurance policies
            </motion.p>
          </motion.div>

          {/* Last Transaction Banner */}
          <AnimatePresence mode="wait">
            {lastTxSig && (
              <motion.div
                initial={{ opacity: 0, y: -20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                transition={{ 
                  type: "spring", 
                  stiffness: 300, 
                  damping: 25,
                  duration: 0.4 
                }}
                className="mb-6 rounded-xl border border-dark-border-strong bg-accent-success/10 p-4 flex items-center justify-between gap-3 backdrop-blur-sm"
              >
                <motion.div 
                  className="flex items-center gap-3"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 }}
                >
                  <motion.div 
                    className="w-2 h-2 rounded-full bg-accent-success"
                    animate={{ 
                      scale: [1, 1.2, 1],
                      opacity: [1, 0.7, 1]
                    }}
                    transition={{ 
                      duration: 2, 
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  />
                  <div>
                    <motion.p 
                      className="text-sm font-medium text-white"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.15 }}
                    >
                      Policy Purchased Successfully
                    </motion.p>
                    <motion.p 
                      className="text-xs text-gray-400 font-mono"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.2 }}
                    >
                      {lastTxSig.slice(0, 8)}...{lastTxSig.slice(-8)}
                    </motion.p>
                  </div>
                </motion.div>
                {(() => {
                  const explorerBase = NETWORK_CONFIG.explorer;
                  const url = `${explorerBase}/tx/${lastTxSig}`;
                  return (
                    <motion.a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2 rounded-lg bg-black hover:bg-gray-800 border border-gray-700 text-white text-sm font-medium transition-all duration-200"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.25 }}
                    >
                      View on Explorer
                    </motion.a>
                  );
                })()}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
            {/* Left Column - Primary Content */}
            <div className="lg:col-span-2 space-y-6">
              {/* Buy Insurance Section */}
              <motion.section
                id="buy"
                data-section="buy"
                initial={{ opacity: 0, y: 30 }}
                animate={{ 
                  opacity: 1, 
                  y: 0,
                  borderColor: activeSection === 'buy' ? 'rgba(99, 102, 241, 0.5)' : undefined
                }}
                transition={{ 
                  delay: 0.1,
                  type: "spring", 
                  stiffness: 100, 
                  damping: 15 
                }}
                className="relative rounded-[1.25rem] border-[0.75px] border-gray-800 p-2 md:rounded-3xl md:p-3 scroll-mt-32"
              >
                <GlowingEffect
                  spread={40}
                  glow={true}
                  disabled={false}
                  proximity={64}
                  inactiveZone={0.01}
                  borderWidth={3}
                />
                <Card className="relative overflow-hidden rounded-xl border-[0.75px] border-gray-800 bg-black">
                  <CardContent className="p-6 md:p-8">
                <div className="flex items-center justify-between mb-6">
                  <motion.div 
                    className="flex items-center gap-3"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2, type: "spring" }}
                  >
                    <motion.div 
                      className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center"
                      whileHover={{ 
                        scale: 1.1, 
                        rotate: [0, -5, 5, -5, 0],
                        transition: { duration: 0.5 }
                      }}
                    >
                      <ShieldCheck className="w-5 h-5 text-indigo-400" />
                    </motion.div>
                    <h2 className="text-2xl font-semibold text-white">Buy Insurance</h2>
                  </motion.div>
                  <motion.button
                    onClick={() => setShowBuyForm((s) => !s)}
                    className={`px-4 py-2 rounded-lg font-medium transition-all flex items-center gap-2 ${showBuyForm
                        ? 'bg-gray-800 border border-gray-700 text-gray-300 hover:text-white'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2, type: "spring" }}
                  >
                    {showBuyForm ? (
                      <>
                        <motion.span
                          animate={{ rotate: 180 }}
                          transition={{ duration: 0.3 }}
                        >
                          <ChevronDown className="w-4 h-4 inline" />
                        </motion.span>
                        Hide Form
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4 inline" />
                        Buy Policy
                      </>
                    )}
                  </motion.button>
                </div>

                <AnimatePresence>
                  {!isConnected && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.3 }}
                      className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3"
                    >
                      <motion.div
                        animate={{ 
                          rotate: [0, -10, 10, -10, 0],
                        }}
                        transition={{ 
                          duration: 2, 
                          repeat: Infinity,
                          repeatDelay: 3
                        }}
                      >
                        <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      </motion.div>
                      <div>
                        <p className="text-sm font-medium text-white">Wallet Not Connected</p>
                        <p className="text-xs text-gray-300 mt-1">
                          Connect your wallet to purchase insurance policies.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence mode="wait">
                  {showBuyForm && (
                    <motion.div
                      initial={{ height: 0, opacity: 0, scale: 0.98 }}
                      animate={{ height: "auto", opacity: 1, scale: 1 }}
                      exit={{ height: 0, opacity: 0, scale: 0.98 }}
                      transition={{ 
                        type: "spring", 
                        stiffness: 400, 
                        damping: 30,
                        mass: 0.8
                      }}
                      className="overflow-hidden"
                    >
                      <motion.div 
                        className="space-y-6"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ 
                          delay: 0.15,
                          type: "spring",
                          stiffness: 300,
                          damping: 25
                        }}
                      >
                        {/* Form Fields */}
                        <motion.div 
                          className="space-y-4"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.15 }}
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Product Selection */}
                            <div className="space-y-2">
                              <label className="block text-sm font-medium text-white">
                                Product *
                              </label>
                              <select
                                value={productId}
                                onChange={async (e) => {
                                  const v = e.target.value;
                                  setProductId(v);
                                  if (v) await showProductById(v);
                                }}
                                disabled={!isConnected || isSubmitting || isLoadingProducts}
                                className="w-full px-4 py-2.5 bg-black border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all disabled:opacity-50"
                              >
                                <option value="" disabled>
                                  {products.length ? 'Select a product' : 'Loading...'}
                                </option>
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>Product {p.id}</option>
                                ))}
                              </select>
                            </div>

                            {/* PNR Field */}
                            <motion.div
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: 0.2 }}
                            >
                              <FormField
                                label="PNR"
                                required
                                value={pnr}
                                onChange={(e) => {
                                  setPnr(e.target.value.toUpperCase());
                                  if (e.target.value.length !== 6) {
                                    setPnrStatus(null);
                                    setFetchedPassenger(null);
                                  }
                                }}
                                placeholder="6-character code"
                                disabled={!isConnected || isSubmitting}
                                className={pnrStatus === "fetching" ? "relative" : ""}
                                helperText={
                                  pnrStatus === "fetching" ? (
                                    <motion.span
                                      className="flex items-center gap-2 text-indigo-400"
                                      initial={{ opacity: 0 }}
                                      animate={{ opacity: 1 }}
                                    >
                                      <motion.div
                                        className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full"
                                        animate={{ rotate: 360 }}
                                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                                      />
                                      Fetching PNR details...
                                    </motion.span>
                                  ) : pnrStatus === "found" ? (
                                    <motion.span
                                      className="flex items-center gap-2 text-emerald-400"
                                      initial={{ opacity: 0, scale: 0.8 }}
                                      animate={{ opacity: 1, scale: 1 }}
                                      transition={{ type: "spring", stiffness: 300 }}
                                    >
                                      <motion.div
                                        initial={{ scale: 0 }}
                                        animate={{ scale: 1 }}
                                        transition={{ delay: 0.2, type: "spring", stiffness: 400 }}
                                      >
                                        ✓
                                      </motion.div>
                                      PNR found, details auto-filled
                                    </motion.span>
                                  ) : pnrStatus === "not-found" ? (
                                    <span className="text-amber-400">PNR not found, enter manually</span>
                                  ) : (
                                    "Enter your 6-character PNR for auto-fill"
                                  ) as React.ReactNode
                                }
                              />
                            </motion.div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <motion.div
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ 
                                opacity: 1, 
                                x: 0,
                                scale: pnrStatus === "found" ? [1, 1.02, 1] : 1
                              }}
                              transition={{ 
                                delay: 0.25,
                                scale: pnrStatus === "found" ? {
                                  duration: 0.6,
                                  times: [0, 0.5, 1]
                                } : {}
                              }}
                            >
                              <FormField
                                label="Flight Number"
                                required
                                value={flightNumber}
                                onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
                                placeholder="e.g., AI202, AP986"
                                disabled={!isConnected || isSubmitting || pnrStatus === "found"}
                                showLockIcon={pnrStatus === "found"}
                                className={pnrStatus === "found" ? "border-2 border-amber-500/50 shadow-[0_0_0_2px_rgba(251,191,36,0.2)]" : ""}
                              />
                            </motion.div>

                            <motion.div
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ 
                                opacity: 1, 
                                x: 0,
                                scale: pnrStatus === "found" ? [1, 1.02, 1] : 1
                              }}
                              transition={{ 
                                delay: 0.3,
                                scale: pnrStatus === "found" ? {
                                  duration: 0.6,
                                  times: [0, 0.5, 1]
                                } : {}
                              }}
                            >
                              <FormField
                                label="Departure Date"
                                required
                                type="date"
                                value={departureDate}
                                onChange={(e) => setDepartureDate(e.target.value)}
                                disabled={!isConnected || isSubmitting || pnrStatus === "found"}
                                showLockIcon={pnrStatus === "found"}
                                className={pnrStatus === "found" ? "border-2 border-amber-500/50 shadow-[0_0_0_2px_rgba(251,191,36,0.2)]" : ""}
                              />
                            </motion.div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <motion.div
                              className="space-y-2"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ 
                                opacity: 1, 
                                y: 0,
                                scale: pnrStatus === "found" ? [1, 1.02, 1] : 1
                              }}
                              transition={{ 
                                delay: 0.35,
                                scale: pnrStatus === "found" ? {
                                  duration: 0.6,
                                  times: [0, 0.5, 1]
                                } : {}
                              }}
                            >
                              <label className="block text-sm font-medium text-white">
                                Departure Time *
                              </label>
                              <div className="relative">
                                <select
                                  value={departureTime}
                                  onChange={(e) => setDepartureTime(e.target.value)}
                                  disabled={!isConnected || isSubmitting || pnrStatus === "found"}
                                  className={`w-full px-4 py-2.5 bg-black border rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all ${
                                    pnrStatus === "found" 
                                      ? "border-2 border-amber-500/50 shadow-[0_0_0_2px_rgba(251,191,36,0.2)] pr-10 appearance-none" 
                                      : "border border-gray-700 disabled:opacity-50"
                                  }`}
                                >
                                  <option value="" disabled>Select time</option>
                                  {timeOptions.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                  ))}
                                </select>
                                {pnrStatus === "found" && (
                                  <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                                    <CheckCircle2 className="w-4 h-4 text-amber-400" />
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          </div>
                        </motion.div>

                        {/* Passenger Info (if PNR found) */}
                        <AnimatePresence>
                          {fetchedPassenger && pnrStatus === "found" && (
                            <motion.div
                              initial={{ opacity: 0, height: 0, scale: 0.9, y: -20 }}
                              animate={{ opacity: 1, height: "auto", scale: 1, y: 0 }}
                              exit={{ opacity: 0, height: 0, scale: 0.9, y: -20 }}
                              transition={{ 
                                type: "spring", 
                                stiffness: 400, 
                                damping: 30,
                                mass: 0.8
                              }}
                              className="rounded-lg border border-accent-success/20 bg-accent-success/5 p-4 relative overflow-hidden"
                            >
                              {/* Animated background glow */}
                              <motion.div
                                className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 via-transparent to-emerald-500/10"
                                initial={{ x: "-100%" }}
                                animate={{ x: "100%" }}
                                transition={{
                                  duration: 2,
                                  repeat: Infinity,
                                  repeatDelay: 1,
                                  ease: "easeInOut"
                                }}
                              />
                              <motion.h4 
                                className="text-sm font-semibold text-white mb-3 flex items-center gap-2 relative z-10"
                                initial={{ opacity: 0, x: -20, scale: 0.9 }}
                                animate={{ opacity: 1, x: 0, scale: 1 }}
                                transition={{ 
                                  delay: 0.2,
                                  type: "spring",
                                  stiffness: 300,
                                  damping: 20
                                }}
                              >
                                <motion.div
                                  animate={{ 
                                    rotate: [0, 10, -10, 0],
                                    scale: [1, 1.1, 1]
                                  }}
                                  transition={{ 
                                    duration: 2,
                                    repeat: Infinity,
                                    ease: "easeInOut"
                                  }}
                                  className="w-4 h-4 relative z-10"
                                >
                                  <img 
                                    src="/logo.svg" 
                                    alt="ZYURA" 
                                    className="w-full h-full object-contain"
                                  />
                                </motion.div>
                                <motion.span
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  transition={{ delay: 0.3 }}
                                  className="relative z-10"
                                >
                                  Passenger Details (Auto-filled)
                                </motion.span>
                              </motion.h4>
                              <motion.div 
                                className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm relative z-10"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.3 }}
                              >
                                <motion.div
                                  initial={{ opacity: 0, x: -20, scale: 0.95 }}
                                  animate={{ opacity: 1, x: 0, scale: 1 }}
                                  transition={{ 
                                    delay: 0.4,
                                    type: "spring",
                                    stiffness: 300,
                                    damping: 20
                                  }}
                                  className="relative"
                                >
                                  <motion.span
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    transition={{ delay: 0.5 }}
                                    className="text-gray-400"
                                  >
                                    Name:
                                  </motion.span>
                                  {' '}
                                  <motion.span
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ 
                                      delay: 0.6,
                                      type: "spring",
                                      stiffness: 400
                                    }}
                                    className="text-white font-medium"
                                  >
                                    {fetchedPassenger.fullName || fetchedPassenger.full_name || 'N/A'}
                                  </motion.span>
                                </motion.div>
                                {fetchedPassenger.email && (
                                  <motion.div
                                    initial={{ opacity: 0, x: 20, scale: 0.95 }}
                                    animate={{ opacity: 1, x: 0, scale: 1 }}
                                    transition={{ 
                                      delay: 0.45,
                                      type: "spring",
                                      stiffness: 300,
                                      damping: 20
                                    }}
                                    className="relative"
                                  >
                                    <motion.span
                                      initial={{ opacity: 0 }}
                                      animate={{ opacity: 1 }}
                                      transition={{ delay: 0.55 }}
                                      className="text-gray-400"
                                    >
                                      Email:
                                    </motion.span>
                                    {' '}
                                    <motion.span
                                      initial={{ opacity: 0, x: -10 }}
                                      animate={{ opacity: 1, x: 0 }}
                                      transition={{ 
                                        delay: 0.65,
                                        type: "spring",
                                        stiffness: 400
                                      }}
                                      className="text-white font-medium"
                                    >
                                      {fetchedPassenger.email}
                                    </motion.span>
                                  </motion.div>
                                )}
                              </motion.div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Submit Button */}
                        <motion.div 
                          className="flex justify-end pt-4 border-t border-dark-border"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.2 }}
                        >
                          <motion.button
                            onClick={handleBuy}
                            disabled={!productId || !flightNumber || !departureDate || !departureTime || isSubmitting || !isConnected}
                            className="px-8 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-indigo-500/20 flex items-center"
                            whileHover={!isSubmitting && !(!productId || !flightNumber || !departureDate || !departureTime || !isConnected) ? { 
                              scale: 1.05,
                              boxShadow: "0 10px 25px rgba(99, 102, 241, 0.4)"
                            } : {}}
                            whileTap={!isSubmitting ? { scale: 0.95 } : {}}
                          >
                            {isSubmitting ? (
                              <>
                                <motion.div 
                                  className="inline-block w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full"
                                  animate={{ rotate: 360 }}
                                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                                />
                                Processing...
                              </>
                            ) : (
                              <>
                                <motion.span
                                  initial={{ opacity: 0, x: -5 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: 0.1 }}
                                >
                                  Purchase Insurance
                                </motion.span>
                              </>
                            )}
                          </motion.button>
                        </motion.div>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence mode="wait">
                  {!showBuyForm && (
                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.3 }}
                      className="text-gray-400 text-sm"
                    >
                      Protect your flight with instant, automated delay insurance. Click "Buy Policy" to get started.
                    </motion.p>
                  )}
                </AnimatePresence>
                  </CardContent>
                </Card>
              </motion.section>

              {/* My Policies Section */}
              <motion.section
                id="policies"
                data-section="policies"
                initial={{ opacity: 0, y: 30 }}
                animate={{ 
                  opacity: 1, 
                  y: 0,
                  borderColor: activeSection === 'policies' ? 'rgba(16, 185, 129, 0.5)' : undefined
                }}
                transition={{ 
                  delay: 0.2,
                  type: "spring", 
                  stiffness: 100, 
                  damping: 15 
                }}
                className="relative rounded-[1.25rem] border-[0.75px] border-gray-800 p-2 md:rounded-3xl md:p-3 scroll-mt-32"
              >
                <GlowingEffect
                  spread={40}
                  glow={true}
                  disabled={false}
                  proximity={64}
                  inactiveZone={0.01}
                  borderWidth={3}
                />
                <Card className="relative overflow-hidden rounded-xl border-[0.75px] border-gray-800 bg-black">
                  <CardContent className="p-6 md:p-8">
                <div className="flex items-center gap-3 mb-6">
                  <motion.div 
                    className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center"
                    whileHover={{ 
                      scale: 1.1, 
                      rotate: [0, -5, 5, -5, 0],
                      transition: { duration: 0.5 }
                    }}
                  >
                    <FileText className="w-5 h-5 text-emerald-400" />
                  </motion.div>
                  <h2 className="text-2xl font-semibold text-white">My Policies</h2>
                  <AnimatePresence>
                    {myPolicies.length > 0 && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0 }}
                        transition={{ type: "spring", stiffness: 200 }}
                        className="ml-auto px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-sm font-medium border border-emerald-500/30"
                      >
                        {myPolicies.length}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                {!isConnected ? (
                  <EmptyState
                    icon={ShieldCheck}
                    title="Connect Your Wallet"
                    description="Connect your wallet to view your insurance policies"
                  />
                ) : isLoadingPolicies ? (
                  <div className="space-y-4">
                    {/* Dynamic Loading Message */}
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={loadingMessageIndex}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.3 }}
                        className="flex items-center justify-center gap-3 py-4"
                      >
                        <motion.div
                          className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full"
                          animate={{ rotate: 360 }}
                          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        />
                        <motion.p
                          className="text-gray-400 text-sm font-medium"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: 0.1 }}
                        >
                          {loadingMessages[loadingMessageIndex]}
                        </motion.p>
                      </motion.div>
                    </AnimatePresence>
                    
                    {/* Skeleton Cards */}
                    <motion.div 
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                    >
                      {[0, 1, 2, 3].map((i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                        >
                          <SkeletonCard />
                        </motion.div>
                      ))}
                    </motion.div>
                  </div>
                ) : myPolicies.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="No Policies Yet"
                    description="Purchase your first flight delay insurance policy to get started"
                    action={{
                      label: "Buy Policy",
                      onClick: () => setShowBuyForm(true)
                    }}
                  />
                ) : (
                  <motion.div 
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    initial="hidden"
                    animate="visible"
                    variants={{
                      visible: {
                        transition: {
                          staggerChildren: 0.1
                        }
                      }
                    }}
                  >
                    {(showAllPolicies ? myPolicies : myPolicies.slice(0, 2)).map((p, index) => {
                      const toNum = (v: any) => Number((v ?? 0).toString());
                      const policyId = toNum(p.id);
                      const productIdAttr = toNum(p.product_id);
                      const dep = toNum(p.departure_time);
                      const premium6 = toNum(p.premium_paid);
                      const coverage6 = toNum(p.coverage_amount);

                      let status: 'Active' | 'PaidOut' | 'Expired' = 'Active';
                      if (p.status !== undefined && p.status !== null) {
                        // Handle numeric enum values (0=Active, 1=PaidOut, 2=Expired)
                        if (typeof p.status === 'number') {
                          if (p.status === 0) status = 'Active';
                          else if (p.status === 1) status = 'PaidOut';
                          else if (p.status === 2) status = 'Expired';
                        }
                        // Handle BigInt enum values
                        else if (typeof p.status === 'bigint') {
                          if (p.status === BigInt(0)) status = 'Active';
                          else if (p.status === BigInt(1)) status = 'PaidOut';
                          else if (p.status === BigInt(2)) status = 'Expired';
                        }
                        // Handle object format (ethers.js might return enum as object)
                        else if (typeof p.status === 'object') {
                          if (p.status.Active !== undefined || p.status.active !== undefined) {
                            status = 'Active';
                          } else if (p.status.PaidOut !== undefined || p.status.paidOut !== undefined || p.status.paid_out !== undefined) {
                            status = 'PaidOut';
                          } else if (p.status.Expired !== undefined || p.status.expired !== undefined) {
                            status = 'Expired';
                          } else {
                            const keys = Object.keys(p.status);
                            if (keys.length > 0) {
                              const key = keys[0];
                              if (key.toLowerCase().includes('active')) status = 'Active';
                              else if (key.toLowerCase().includes('paid')) status = 'PaidOut';
                              else if (key.toLowerCase().includes('expired')) status = 'Expired';
                            }
                          }
                        }
                        // Handle string format
                        else if (typeof p.status === 'string') {
                          const statusStr = p.status as string;
                          if (statusStr.toLowerCase().includes('active')) status = 'Active';
                          else if (statusStr.toLowerCase().includes('paid')) status = 'PaidOut';
                          else if (statusStr.toLowerCase().includes('expired')) status = 'Expired';
                        }
                      }

                      const departureIso = new Date(dep * 1000).toISOString();
                      const premiumUsd = (premium6 / 1_000_000).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
                      const coverageUsd = (coverage6 / 1_000_000).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

                      const explorerBase = NETWORK_CONFIG.explorer;
                      const explorerUrl = `${explorerBase}/address/${address}`;

                      return (
                        <motion.div
                          key={policyId}
                          initial={{ opacity: 0, y: 20, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ 
                            delay: index * 0.1,
                            type: "spring", 
                            stiffness: 200, 
                            damping: 20 
                          }}
                          whileHover={{ y: -4 }}
                        >
                          <PolicyCard
                            policyId={policyId}
                            status={status}
                            productId={productIdAttr}
                            flight={p.flight_number || ''}
                            departureIso={departureIso}
                            premiumUsd={premiumUsd}
                            coverageUsd={coverageUsd}
                            explorerUrl={explorerUrl}
                            onOpen={() => openPolicyModal(p)}
                            payoutTxHash={p.payoutTxHash}
                            explorerBase={explorerBase}
                          />
                        </motion.div>
                      );
                    })}
                    
                    {/* Expand/Collapse Button */}
                    {myPolicies.length > 2 && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.3 }}
                        className="mt-4 flex justify-center col-span-full"
                      >
                        <motion.button
                          onClick={() => setShowAllPolicies(!showAllPolicies)}
                          whileHover={{ scale: 1.02, borderColor: "rgba(99, 102, 241, 0.6)" }}
                          whileTap={{ scale: 0.98 }}
                          className="px-4 py-2 rounded-lg bg-gray-800/50 border border-gray-700 text-gray-300 hover:text-white hover:border-indigo-500/50 text-sm font-medium transition-all duration-200 flex items-center gap-2"
                        >
                          {showAllPolicies ? (
                            <>
                              <ChevronDown className="w-4 h-4 rotate-180" />
                              Show Less
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-4 h-4" />
                              Show All Policies ({myPolicies.length})
                            </>
                          )}
                        </motion.button>
                      </motion.div>
                    )}
                  </motion.div>
                )}
                  </CardContent>
                </Card>
              </motion.section>
            </div>

            {/* Right Column - Sidebar */}
            <div className="lg:col-span-1 space-y-6">
              {/* Product Details Card */}
              <AnimatePresence mode="wait">
                {selectedProductInfo && (
                  <motion.div
                    key="product-card"
                    data-tutorial="product-details"
                    initial={{ opacity: 0, x: 30, scale: 0.95 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 30, scale: 0.95 }}
                    transition={{ 
                      delay: 0.3,
                      type: "spring", 
                      stiffness: 200, 
                      damping: 20 
                    }}
                    whileHover={{ y: -2 }}
                  >
                    <ProductStatsCard productInfo={selectedProductInfo} />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Info Card */}
              <motion.div
                data-tutorial="how-it-works"
                initial={{ opacity: 0, x: 30, y: 20 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{ 
                  delay: 0.4,
                  type: "spring", 
                  stiffness: 100, 
                  damping: 15 
                }}
                className="relative rounded-[1.25rem] border-[0.75px] border-gray-800 p-2 md:rounded-3xl md:p-3"
              >
                <GlowingEffect
                  spread={40}
                  glow={true}
                  disabled={false}
                  proximity={64}
                  inactiveZone={0.01}
                  borderWidth={3}
                />
                <Card className="relative overflow-hidden rounded-xl border-[0.75px] border-gray-800 bg-black">
                  <CardContent className="p-6">
                <motion.h4 
                  className="text-lg font-semibold text-white mb-3 flex items-center gap-2"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 }}
                >
                  <motion.span 
                    className="w-1 h-5 bg-blue-500 rounded-full"
                    animate={{ 
                      height: [20, 24, 20],
                      opacity: [1, 0.8, 1]
                    }}
                    transition={{ 
                      duration: 2, 
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  />
                  How It Works
                </motion.h4>
                <motion.ul 
                  className="space-y-3 text-sm text-gray-300"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.6 }}
                >
                  {[
                    "Select an insurance product and enter your flight details",
                    "Pay the premium in USDC through your isConnected wallet",
                    "Receive a policy NFT as proof of your coverage",
                    "Get automatic USDC payouts if your flight is delayed beyond the threshold"
                  ].map((text, index) => (
                    <motion.li
                      key={index}
                      className="flex items-start gap-2"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.65 + index * 0.1 }}
                      whileHover={{ x: 5, transition: { duration: 0.2 } }}
                    >
                      <motion.span 
                        className="text-indigo-400 mt-1 font-semibold"
                        whileHover={{ scale: 1.2 }}
                      >
                        {index + 1}.
                      </motion.span>
                      <span>{text}</span>
                    </motion.li>
                  ))}
                </motion.ul>
                  </CardContent>
                </Card>
              </motion.div>
            </div>
          </div>
        </div>
      </main>

      {/* Policy Modal */}
      <PolicyModal
        isOpen={showPolicyModal}
        onClose={() => setShowPolicyModal(false)}
        data={policyModalData}
      />

      {/* Interactive Tutorial */}
      <InteractiveTutorial 
        formHandlers={{
          setShowBuyForm,
          setPnr,
          setFlightNumber,
          setDepartureDate,
          setDepartureTime,
          setProductId,
          clearForm: () => {
            setPnr('');
            setFlightNumber('');
            setDepartureDate('');
            setDepartureTime('');
            setFetchedPassenger(null);
            setPnrStatus(null);
          },
        }}
      />
    </>
  );
}

