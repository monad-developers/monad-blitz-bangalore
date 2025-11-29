/**
 * Script to sync existing policies from blockchain to GitHub flight metadata
 * 
 * This script:
 * 1. Fetches all PolicyPurchased events from the blockchain
 * 2. For each policy, fetches the full policy details
 * 3. Updates the GitHub flight metadata with policy information
 * 
 * Usage:
 *   cd frontend
 *   GITHUB_TOKEN=your_token npx tsx scripts/sync-policies-to-github.ts
 * 
 * Environment variables:
 * - GITHUB_TOKEN: Required
 * - GITHUB_FLIGHT_REPO: Defaults to alienx5499/zyura-monad-flight-metadata
 * - ZYURA_CONTRACT_ADDRESS: Optional, will read from .env
 * - RPC_URL: Optional, defaults to Monad Testnet RPC
 */

import { readFileSync } from "fs";
import { join } from "path";

// Load .env file BEFORE importing contracts.ts (which reads env vars at module load time)
try {
  const envPath = join(process.cwd(), ".env");
  const envFile = readFileSync(envPath, "utf-8");
  envFile.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const match = trimmed.match(/^([^=:#]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        const value = match[2].trim();
        // Remove quotes if present
        const unquoted = value.replace(/^["']|["']$/g, "");
        // Always set, even if already exists (allows override)
        process.env[key] = unquoted;
      }
    }
  });
  console.log("✅ Loaded .env file");
} catch (error) {
  console.warn("⚠️  .env file not found, using environment variables directly");
}

// Now import after .env is loaded
import { createPublicClient, http } from "viem";
import { getContractAddresses, ZYURA_ABI } from "../src/lib/contracts";

const GITHUB_REPO = process.env.GITHUB_FLIGHT_REPO || "alienx5499/zyura-monad-flight-metadata";
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

if (!GITHUB_TOKEN) {
  throw new Error("GITHUB_TOKEN environment variable is required");
}

// Zyura ABI for PolicyPurchased event
const POLICY_PURCHASED_EVENT = {
  type: "event",
  name: "PolicyPurchased",
  inputs: [
    { name: "policyId", type: "uint64", indexed: true },
    { name: "policyholder", type: "address", indexed: true },
    { name: "productId", type: "uint64", indexed: true },
    { name: "flightNumber", type: "string" },
    { name: "premiumPaid", type: "uint256" },
    { name: "nftTokenId", type: "uint256" },
  ],
} as const;

type PolicyPurchasedEvent = {
  policyId: bigint;
  policyholder: `0x${string}`;
  productId: bigint;
  flightNumber: string;
  premiumPaid: bigint;
  nftTokenId: bigint;
};

type FlightRecord = {
  flight_number: string;
  date: string;
  scheduled_departure_unix?: number;
  actual_departure_unix?: number;
  origin?: string;
  destination?: string;
  status?: string;
  delay_minutes?: number;
  pnrs: Array<{
    pnr: string;
    policyId?: number | "NA";
    policyholder?: string | "NA";
    wallet?: string | "NA";
    passenger: any;
    nft_metadata_url?: string | "NA";
    created_at: number;
    updated_at: number;
  }>;
  created_at: number;
  updated_at: number;
};

async function upsertGithubJson(filePath: string, data: any, message: string) {
  const fullPath = filePath;
  const checkUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${fullPath}?ref=${GITHUB_BRANCH}`;
  let existingSha: string | null = null;
  let existingJson: any = null;

  const checkRes = await fetch(checkUrl, {
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
    },
    cache: "no-store",
  });

  if (checkRes.ok) {
    const file = await checkRes.json();
    existingSha = file.sha;
    try {
      const content = Buffer.from(file.content, file.encoding || "base64").toString("utf8");
      existingJson = JSON.parse(content);
    } catch {}
  }

  // Merge: keep existing fields, update with new data
  const merged = existingJson
    ? {
        ...existingJson,
        ...data,
        // Merge pnrs array by PNR
        pnrs: data.pnrs
          ? (() => {
              const existingPnrs = existingJson.pnrs || [];
              const newPnrs = data.pnrs || [];
              const pnrMap = new Map<string, any>();

              // Add existing PNRs
              existingPnrs.forEach((p: any) => {
                pnrMap.set(p.pnr, p);
              });

              // Add/update new PNRs
              newPnrs.forEach((p: any) => {
                const existing = pnrMap.get(p.pnr);
                const merged: any = existing
                  ? {
                      ...existing,
                      ...p,
                      // Update policy fields if new value is provided and not empty/"NA"
                      policyId:
                        p.policyId !== undefined && p.policyId !== "NA"
                          ? p.policyId
                          : existing.policyId,
                      policyholder:
                        p.policyholder !== undefined &&
                        p.policyholder !== "" &&
                        p.policyholder !== "NA"
                          ? p.policyholder
                          : existing.policyholder,
                      wallet:
                        p.wallet !== undefined && p.wallet !== "" && p.wallet !== "NA"
                          ? p.wallet
                          : existing.wallet,
                      nft_metadata_url:
                        p.nft_metadata_url !== undefined &&
                        p.nft_metadata_url !== "" &&
                        p.nft_metadata_url !== "NA"
                          ? p.nft_metadata_url
                          : existing.nft_metadata_url,
                      passenger: p.passenger || existing.passenger,
                      updated_at: Math.floor(Date.now() / 1000),
                    }
                  : p;
                pnrMap.set(p.pnr, merged);
              });

              return Array.from(pnrMap.values());
            })()
          : existingJson.pnrs || [],
        updated_at: Math.floor(Date.now() / 1000),
      }
    : {
        ...data,
        pnrs: data.pnrs || [],
        created_at: Math.floor(Date.now() / 1000),
        updated_at: Math.floor(Date.now() / 1000),
      };

  const contentBase64 = Buffer.from(JSON.stringify(merged, null, 2), "utf8").toString("base64");
  const uploadUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${fullPath}`;
  const body: any = { message, content: contentBase64, branch: GITHUB_BRANCH };
  if (existingSha) body.sha = existingSha;

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!putRes.ok) {
    const err = await putRes.text();
    throw new Error(`GitHub upload failed: ${putRes.status} ${err}`);
  }

  return { url: `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/${fullPath}` };
}

async function getNftMetadataUrl(policyholder: string, policyId: bigint): Promise<string | null> {
  // Try to fetch from GitHub NFT metadata repo
  const expectedUrl = `https://raw.githubusercontent.com/alienx5499/zyura-monad-nft-metadata/main/metadata/${policyholder}/${policyId}/policy.json`;
  
  try {
    const response = await fetch(expectedUrl, { cache: "no-store" });
    if (response.ok) {
      return expectedUrl;
    }
  } catch (error) {
    // Ignore errors
  }
  
  return null;
}

async function findPnrForPolicy(
  flightNumber: string,
  scheduledDepartureUnix: number,
  policyholder: string,
  policyId: bigint,
  usedPnrs: Set<string> // Track PNRs already assigned in this sync run
): Promise<string | null> {
  // Try to find PNR in flight metadata
  const flightUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/flights/${flightNumber}/flight.json`;
  
  try {
    const response = await fetch(flightUrl, { cache: "no-store" });
    if (response.ok) {
      const flightData: FlightRecord = await response.json();
      
      if (flightData.pnrs && flightData.pnrs.length > 0) {
        // First, check if any PNR already has this policyId (already synced)
        for (const pnr of flightData.pnrs) {
          if (pnr.policyId === Number(policyId)) {
            console.log(`   ℹ️  PNR ${pnr.pnr} already has this policy ID`);
            return pnr.pnr;
          }
        }
        
        // Second, try to match by policyholder (same wallet = same passenger)
        for (const pnr of flightData.pnrs) {
          if (pnr.wallet && pnr.wallet.toLowerCase() === policyholder.toLowerCase()) {
            // Check if this PNR is already used in this sync run
            if (!usedPnrs.has(pnr.pnr)) {
              console.log(`   ℹ️  Matched PNR ${pnr.pnr} by policyholder`);
              return pnr.pnr;
            }
          }
        }
        
        // Third, find PNR without a policy that hasn't been used yet
        for (const pnr of flightData.pnrs) {
          if ((pnr.policyId === "NA" || pnr.policyId === undefined) && !usedPnrs.has(pnr.pnr)) {
            console.log(`   ℹ️  Found unused PNR ${pnr.pnr} without policy`);
            return pnr.pnr;
          }
        }
        
        // Last resort: find any PNR that hasn't been used yet
        for (const pnr of flightData.pnrs) {
          if (!usedPnrs.has(pnr.pnr)) {
            console.log(`   ⚠️  Using PNR ${pnr.pnr} as fallback (may already have a policy)`);
            return pnr.pnr;
          }
        }
        
        // If all PNRs are used, return the first one (will update existing)
        console.log(`   ⚠️  All PNRs already used, updating first PNR`);
        return flightData.pnrs[0].pnr;
      }
    }
  } catch (error) {
    // Ignore errors
  }
  
  return null;
}

async function main() {
  console.log("🔄 Syncing policies from blockchain to GitHub flight metadata...\n");

  // Get contract address directly from env (since contracts.ts reads at import time)
  const zyuraAddress = process.env.NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS;
  if (!zyuraAddress) {
    throw new Error("NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS not found in environment variables");
  }
  
  const addresses = {
    ZYURA: zyuraAddress,
    NFT: process.env.NEXT_PUBLIC_NFT_CONTRACT_ADDRESS || "",
    USDC: process.env.NEXT_PUBLIC_USDC_TOKEN_ADDRESS || "",
  };
  
  const rpcUrl = process.env.NEXT_PUBLIC_MONAD_TESTNET_RPC_URL || "https://testnet-rpc.monad.xyz";
  
  const publicClient = createPublicClient({
    transport: http(rpcUrl),
  });

  console.log("Contract address:", addresses.ZYURA);
  console.log("RPC URL:", rpcUrl);
  console.log("");

  // Query PolicyPurchased events
  console.log("📡 Fetching PolicyPurchased events...");
  
  // Get the event ABI from ZYURA_ABI
  const policyPurchasedEvent = ZYURA_ABI.find(
    (item: any) => item.type === "event" && item.name === "PolicyPurchased"
  );
  
  if (!policyPurchasedEvent) {
    throw new Error("PolicyPurchased event not found in ABI");
  }
  
  // Get current block number
  const currentBlock = await publicClient.getBlockNumber();
  console.log(`Current block: ${currentBlock.toString()}`);
  
  // For MVP: Query recent blocks only (last 50,000 blocks = ~1 week at ~12s block time)
  // You can adjust this or find the contract deployment block
  const lookbackBlocks = 50000n;
  const fromBlock = currentBlock > lookbackBlocks ? currentBlock - lookbackBlocks : 0n;
  
  console.log(`Querying blocks ${fromBlock.toString()} to ${currentBlock.toString()} (${(currentBlock - fromBlock).toString()} blocks)...`);
  
  // Query events in batches of 100 blocks (RPC limit)
  const batchSize = 100n;
  const allEvents: any[] = [];
  let blockStart = fromBlock;
  let batchCount = 0;
  
  while (blockStart < currentBlock) {
    const blockEnd = blockStart + batchSize - 1n > currentBlock ? currentBlock : blockStart + batchSize - 1n;
    batchCount++;
    
    // Only log every 100 batches to avoid spam
    if (batchCount % 100 === 0) {
      console.log(`  Processed ${batchCount * 100} blocks... (current: ${blockStart.toString()})`);
    }
    
    try {
      const batchEvents = await publicClient.getLogs({
        address: addresses.ZYURA as `0x${string}`,
        event: policyPurchasedEvent as any,
        fromBlock: blockStart,
        toBlock: blockEnd,
      });
      allEvents.push(...batchEvents);
      blockStart = blockEnd + 1n;
    } catch (error: any) {
      // Skip this batch and continue
      blockStart = blockEnd + 1n;
    }
  }
  
  console.log(`  ✅ Queried ${batchCount} batches`);
  const events = allEvents;

  console.log(`Found ${events.length} policy purchase event(s)\n`);

  if (events.length === 0) {
    console.log("No policies found. Exiting.");
    return;
  }

  let updated = 0;
  let skipped = 0;
  let errors = 0;
  const usedPnrs = new Set<string>(); // Track PNRs assigned in this sync run

  for (const event of events) {
    try {
      // Decode event args
      const args = event.args as any;
      const policyId = args.policyId as bigint;
      const policyholder = args.policyholder as `0x${string}`;
      const flightNumber = args.flightNumber as string;
      const nftTokenId = args.nftTokenId as bigint;

      console.log(`\n📋 Processing Policy ${policyId.toString()}:`);
      console.log(`   Flight: ${flightNumber}`);
      console.log(`   Policyholder: ${policyholder}`);

      // Fetch full policy details
      const policy = await publicClient.readContract({
        address: addresses.ZYURA as `0x${string}`,
        abi: ZYURA_ABI,
        functionName: "getPolicy",
        args: [policyId],
      });

      if (!policy) {
        console.log(`   ⚠️  Policy not found on-chain, skipping`);
        skipped++;
        continue;
      }

      const scheduledDepartureUnix = Number(policy.departureTime);
      const departureDate = new Date(scheduledDepartureUnix * 1000)
        .toISOString()
        .split("T")[0];

      // Try to find PNR for this policy
      const pnr = await findPnrForPolicy(flightNumber, scheduledDepartureUnix, policyholder, policyId, usedPnrs);
      
      if (!pnr) {
        console.log(`   ⚠️  No PNR found for flight ${flightNumber}, skipping`);
        skipped++;
        continue;
      }

      console.log(`   PNR: ${pnr}`);
      
      // Mark this PNR as used
      usedPnrs.add(pnr);

      // Get NFT metadata URL
      const nftMetadataUrl = await getNftMetadataUrl(policyholder, policyId);

      // Update flight metadata
      const flightFilePath = `flights/${flightNumber}/flight.json`;
      
      const flightUpdate: Partial<FlightRecord> = {
        flight_number: flightNumber,
        date: departureDate,
        scheduled_departure_unix: scheduledDepartureUnix,
      };

      // Find existing PNR in flight data and update it
      const flightUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/flights/${flightNumber}/flight.json`;
      let existingFlightData: FlightRecord | null = null;
      
      try {
        const response = await fetch(flightUrl, { cache: "no-store" });
        if (response.ok) {
          existingFlightData = await response.json();
        }
      } catch (error) {
        // Ignore
      }

      // Update or add PNR
      const pnrData = {
        pnr: pnr.toUpperCase(),
        policyId: Number(policyId),
        policyholder: policyholder,
        wallet: policyholder,
        nft_metadata_url: nftMetadataUrl || "NA",
        passenger: existingFlightData?.pnrs?.find((p) => p.pnr === pnr)?.passenger || {
          fullName: "Unknown",
        },
        created_at: existingFlightData?.pnrs?.find((p) => p.pnr === pnr)?.created_at || Math.floor(Date.now() / 1000),
        updated_at: Math.floor(Date.now() / 1000),
      };

      flightUpdate.pnrs = [pnrData];

      await upsertGithubJson(
        flightFilePath,
        flightUpdate,
        `Sync policy ${policyId.toString()} for PNR ${pnr} on flight ${flightNumber}`
      );

      console.log(`   ✅ Updated flight metadata`);
      updated++;
    } catch (error: any) {
      console.error(`   ❌ Error: ${error.message}`);
      errors++;
    }
  }

  console.log(`\n📊 Summary:`);
  console.log(`   ✅ Updated: ${updated}`);
  console.log(`   ⚠️  Skipped: ${skipped}`);
  console.log(`   ❌ Errors: ${errors}`);
  console.log(`\n✨ Done!`);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

