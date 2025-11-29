const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

/**
 * Watcher script to monitor flight delays and automatically process payouts
 * 
 * This script:
 * 1. Scans flight metadata for delays
 * 2. Finds policies for those flights
 * 3. Checks if delay meets product threshold
 * 4. Automatically processes payouts for eligible policies
 * 
 * Usage: npx hardhat run scripts/watcher.js --network monadTestnet
 * 
 * Environment variables:
 * - GITHUB_FLIGHT_REPO: GitHub repo for flight metadata (defaults to alienx5499/zyura-monad-flight-metadata)
 * - GITHUB_NFT_REPO: GitHub repo for NFT metadata (defaults to alienx5499/zyura-monad-nft-metadata)
 * - GITHUB_TOKEN: GitHub token (required)
 * - ZYURA_CONTRACT_ADDRESS: Zyura contract address (optional, will read from deployment file)
 * - PRIVATE_KEY: Private key for admin account (required)
 * - SCAN_INTERVAL: Scan interval in seconds (default: 20 - waits 20 seconds after each scan completes)
 * - FLIGHT_NUMBER: Optional - specific flight to watch (if not set, scans all flights)
 */
async function main() {
  const GITHUB_REPO = process.env.GITHUB_FLIGHT_REPO || "alienx5499/zyura-monad-flight-metadata";
  const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  const SCAN_INTERVAL = parseInt(process.env.SCAN_INTERVAL || "20", 10); // Default 20 seconds
  const FLIGHT_NUMBER = process.env.FLIGHT_NUMBER; // Optional - specific flight to watch

  if (!GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN environment variable is required");
  }

  // Get contract address
  let ZYURA_ADDRESS = process.env.ZYURA_CONTRACT_ADDRESS;
  
  if (!ZYURA_ADDRESS) {
    const deploymentPath = path.join(__dirname, `../deployments/${hre.network.name}.json`);
    if (fs.existsSync(deploymentPath)) {
      const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
      ZYURA_ADDRESS = deployment.contracts?.Zyura;
    }
  }
  
  if (!ZYURA_ADDRESS) {
    throw new Error("ZYURA_CONTRACT_ADDRESS not set. Set it in .env or deploy contracts first.");
  }

  const [deployer] = await ethers.getSigners();
  console.log("Watcher started");
  console.log("Admin account:", deployer.address);
  console.log("Zyura Contract:", ZYURA_ADDRESS);
  console.log("Scan interval:", SCAN_INTERVAL, "seconds");
  console.log("Flight repo:", GITHUB_REPO);
  if (FLIGHT_NUMBER) {
    console.log("Watching flight:", FLIGHT_NUMBER);
  }
  console.log("");

  const Zyura = await ethers.getContractAt("Zyura", ZYURA_ADDRESS);
  const processedPolicies = new Set(); // Track processed policies to avoid duplicates

  async function scanFlights() {
    try {
      // List all flight folders
      const flightsDirUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/flights?ref=${GITHUB_BRANCH}`;
      const headers = {
        Authorization: `token ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github.v3+json",
      };

      const dirResponse = await fetch(flightsDirUrl, { headers, cache: "no-store" });
      if (!dirResponse.ok) {
        console.error(`Failed to list flights: ${dirResponse.status}`);
        return;
      }

      const entries = await dirResponse.json();
      const flightFolders = Array.isArray(entries) 
        ? entries.filter(e => e.type === "dir" && (!FLIGHT_NUMBER || e.name === FLIGHT_NUMBER))
        : [];

      console.log(`\n[${new Date().toISOString()}] Scanning ${flightFolders.length} flight(s)...`);

      for (const folder of flightFolders) {
        const flightNumber = folder.name;
        try {
          await processFlight(flightNumber, Zyura, deployer, processedPolicies);
        } catch (error) {
          console.error(`Error processing flight ${flightNumber}:`, error.message);
          console.error(error.stack);
        }
      }
      
      console.log(`[${new Date().toISOString()}] Scan complete\n`);
    } catch (error) {
      console.error("Error in scan:", error.message);
    }
  }

  // Set up scanning loop - wait SCAN_INTERVAL seconds after each scan completes
  let isScanning = false;
  let scanTimeout = null;
  
  const scanWithDelay = async () => {
    if (isScanning) return; // Prevent overlapping scans
    isScanning = true;
    try {
      await scanFlights();
    } finally {
      isScanning = false;
      // Schedule next scan after SCAN_INTERVAL seconds
      scanTimeout = setTimeout(scanWithDelay, SCAN_INTERVAL * 1000);
    }
  };
  
  console.log(`\nWatcher running. Scanning every ${SCAN_INTERVAL} seconds (after each scan completes). Press Ctrl+C to stop.`);
  
  // Start the scanning loop (initial scan happens immediately)
  scanWithDelay();

  // Graceful shutdown
  process.on("SIGINT", () => {
    console.log("\n\nStopping watcher...");
    if (scanTimeout) {
      clearTimeout(scanTimeout);
    }
    process.exit(0);
  });
}

async function processFlight(flightNumber, Zyura, deployer, processedPolicies) {
  // Fetch flight data using GitHub API to avoid CDN caching issues
  const GITHUB_REPO = process.env.GITHUB_FLIGHT_REPO || "alienx5499/zyura-monad-flight-metadata";
  const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  
  const flightFilePath = `flights/${flightNumber}/flight.json`;
  const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${flightFilePath}?ref=${GITHUB_BRANCH}`;
  
  const headers = {
    Authorization: `token ${GITHUB_TOKEN}`,
    Accept: "application/vnd.github.v3+json",
  };
  
  const flightResponse = await fetch(apiUrl, { 
    headers,
    cache: "no-store"
  });
  
  if (!flightResponse.ok) {
    console.log(`  Flight ${flightNumber}: Not found (${flightResponse.status})`);
    return; // Flight not found, skip
  }

  const fileData = await flightResponse.json();
  // Decode base64 content
  const flightData = JSON.parse(Buffer.from(fileData.content, fileData.encoding || "base64").toString("utf8"));
  
  // Debug logging
  console.log(`  Flight ${flightNumber}: delay_minutes=${JSON.stringify(flightData.delay_minutes)}, actual_departure_unix=${JSON.stringify(flightData.actual_departure_unix)}, status=${flightData.status}`);
  
  // Check if flight has delay (handle null, undefined, and 0)
  // Convert to number, treating null/undefined as 0
  const delayMinutes = (flightData.delay_minutes !== null && flightData.delay_minutes !== undefined) ? Number(flightData.delay_minutes) : 0;
  
  if (delayMinutes <= 0) {
    console.log(`  Flight ${flightNumber}: No delay (delay_minutes=${JSON.stringify(flightData.delay_minutes)} -> ${delayMinutes})`);
    return; // No delay, skip
  }

  // Check if flight has actual departure
  if (!flightData.actual_departure_unix) {
    console.log(`  Flight ${flightNumber}: No actual departure time`);
    return; // No actual departure time, skip
  }

  console.log(`\n✈️  Flight ${flightNumber}: ${delayMinutes} min delay detected`);

  // Find policies for this flight
  // Note: In a real implementation, you'd maintain a policy registry
  // For MVP, we'll scan a range of policy IDs
  const policies = await findPoliciesForFlight(Zyura, flightNumber, flightData.scheduled_departure_unix);
  
  if (policies.length === 0) {
    console.log(`  No policies found for flight ${flightNumber}`);
    return;
  }

  console.log(`  Found ${policies.length} policy(ies) for flight ${flightNumber}`);

  // Process each eligible policy
  for (const policyInfo of policies) {
    const policyId = policyInfo.id;
    const policyKey = `${flightNumber}-${policyId}`;

    // Skip if already processed
    if (processedPolicies.has(policyKey)) {
      console.log(`  Policy ${policyId}: Already processed, skipping`);
      continue;
    }

    try {
      // Convert policyId to BigInt early (needed for fetching policy data)
      const policyIdBigInt = typeof policyId === 'bigint' ? policyId : BigInt(Number(policyId));
      
      // Get full policy details from chain (to get coverageAmount)
      const policy = await Zyura.getPolicy(policyIdBigInt);
      
      // Get product details
      const product = await Zyura.getProduct(policyInfo.productId);
      
      // Check if delay meets threshold
      const threshold = Number(product.delayThresholdMinutes);
      if (delayMinutes < threshold) {
        console.log(`  Policy ${policyId}: Delay (${delayMinutes} min) < threshold (${threshold} min) - not eligible`);
        continue;
      }

      // Check claim window
      const departureTime = Number(policyInfo.departureTime);
      const claimWindowEnd = departureTime + (Number(product.claimWindowHours) * 3600);
      const currentTime = Math.floor(Date.now() / 1000);
      
      if (currentTime > claimWindowEnd) {
        console.log(`  Policy ${policyId}: Claim window expired (window ended at ${new Date(claimWindowEnd * 1000).toISOString()})`);
        continue;
      }

      // Check policy status
      // PolicyStatus enum: 0 = Active, 1 = PaidOut, 2 = Expired
      // ethers.js v6 returns enum as number (0, 1, 2)
      let statusValue = policyInfo.status;
      
      // Handle different status formats
      if (typeof statusValue === 'object' && statusValue !== null) {
        // Handle enum object format { Active: {} } or { active: {} }
        if (statusValue.Active !== undefined || statusValue.active !== undefined) {
          statusValue = 0; // Active
        } else if (statusValue.PaidOut !== undefined || statusValue.paidOut !== undefined) {
          statusValue = 1; // PaidOut
        } else if (statusValue.Expired !== undefined || statusValue.expired !== undefined) {
          statusValue = 2; // Expired
        } else {
          // Try to extract number from object
          statusValue = Number(Object.values(statusValue)[0]) || 0;
        }
      } else {
        statusValue = Number(statusValue);
      }
      
      const statusNames = ["Active", "PaidOut", "Expired"];
      // Safe JSON stringify that handles BigInt
      const safeStringify = (obj) => {
        return JSON.stringify(obj, (key, value) =>
          typeof value === 'bigint' ? value.toString() : value
        );
      };
      console.log(`  Policy ${policyId}: Status check - raw: ${safeStringify(policyInfo.status)}, parsed: ${statusValue} (${statusNames[statusValue] || 'Unknown'})`);
      
      if (statusValue !== 0) { // 0 = Active
        console.log(`  Policy ${policyId}: Not active (status: ${statusNames[statusValue] || statusValue})`);
        continue;
      }

      // Check vault balance before attempting payout
      const vaultBalance = await Zyura.getVaultBalance();
      const coverageAmount = policy.coverageAmount;
      
      if (vaultBalance < coverageAmount) {
        console.log(`  Policy ${policyId}: ⚠️  Insufficient vault balance (Required: ${ethers.formatUnits(coverageAmount, 6)} USDC, Available: ${ethers.formatUnits(vaultBalance, 6)} USDC)`);
        continue;
      }
      
      // Process payout
      console.log(`  ✅ Policy ${policyId} is eligible! Processing payout...`);
      console.log(`    Coverage: ${ethers.formatUnits(coverageAmount, 6)} USDC, Vault balance: ${ethers.formatUnits(vaultBalance, 6)} USDC`);
      const feeData = await ethers.provider.getFeeData();
      const gasPrice = feeData.gasPrice || ethers.parseUnits("10", "gwei");
      
      // delayMinutes should be a regular number (uint32)
      const delayMinutesNum = Number(delayMinutes);
      
      if (isNaN(delayMinutesNum) || delayMinutesNum < 0) {
        throw new Error(`Invalid delayMinutes: ${delayMinutes}`);
      }
      
      // Call processPayout - use BigInt for policyId like process-payout.js does
      const tx = await Zyura.processPayout(policyIdBigInt, delayMinutesNum, {
        gasPrice: gasPrice,
      });
      
      console.log(`    Transaction: ${tx.hash}`);
      const receipt = await tx.wait();
      console.log(`    ✅ Payout processed! Block: ${receipt.blockNumber}, Gas used: ${receipt.gasUsed.toString()}`);
      
      processedPolicies.add(policyKey);
      
      // Small delay between transactions
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (error) {
      // Convert policyId to string to avoid BigInt serialization issues in logging
      const policyIdStr = typeof policyId === 'bigint' ? policyId.toString() : String(policyId);
      
      // Safe error message extraction
      let errorMessage = 'Unknown error';
      try {
        errorMessage = error.message || String(error);
      } catch (e) {
        errorMessage = String(error);
      }
      
      console.error(`    ❌ Failed to process policy ${policyIdStr}:`, errorMessage);
      
      if (error.reason) {
        console.error(`    Reason: ${error.reason}`);
      }
      
      // Log error details safely (avoid BigInt serialization)
      if (error.data) {
        try {
          const safeData = JSON.stringify(error.data, (key, value) => 
            typeof value === 'bigint' ? value.toString() : value
          );
          console.error(`    Error data:`, safeData);
        } catch (e) {
          console.error(`    Error data: [Unable to serialize]`);
        }
      }
      
      // Log stack trace if available
      if (error.stack) {
        console.error(`    Stack:`, error.stack);
      }
    }
  }
}

async function findPoliciesForFlight(Zyura, flightNumber, scheduledDepartureUnix) {
  const policies = [];
  const GITHUB_NFT_REPO = process.env.GITHUB_NFT_REPO || "alienx5499/zyura-monad-nft-metadata";
  const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  
  if (!GITHUB_TOKEN) {
    console.warn(`    ⚠️  GITHUB_TOKEN not set, cannot fetch policies from GitHub`);
    return policies;
  }
  
  console.log(`    Fetching policies from GitHub NFT metadata repo...`);
  
  try {
    // List all wallet folders in metadata/
    const metadataDirUrl = `https://api.github.com/repos/${GITHUB_NFT_REPO}/contents/metadata?ref=${GITHUB_BRANCH}`;
    const headers = {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
    };
    
    const metadataDirResponse = await fetch(metadataDirUrl, { headers, cache: "no-store" });
    if (!metadataDirResponse.ok) {
      console.warn(`    ⚠️  Failed to list metadata directory: ${metadataDirResponse.status}`);
      return policies;
    }
    
    const walletFolders = await metadataDirResponse.json();
    if (!Array.isArray(walletFolders)) {
      console.warn(`    ⚠️  Unexpected response format from GitHub`);
      return policies;
    }
    
    // Filter to only directories (wallet addresses)
    const wallets = walletFolders.filter(e => e.type === "dir");
    console.log(`    Found ${wallets.length} wallet(s) in metadata repo`);
    
    // For each wallet, list policy folders
    for (const wallet of wallets) {
      const walletAddress = wallet.name;
      const walletDirUrl = `https://api.github.com/repos/${GITHUB_NFT_REPO}/contents/metadata/${walletAddress}?ref=${GITHUB_BRANCH}`;
      
      try {
        const walletDirResponse = await fetch(walletDirUrl, { headers, cache: "no-store" });
        if (!walletDirResponse.ok) continue;
        
        const policyFolders = await walletDirResponse.json();
        if (!Array.isArray(policyFolders)) continue;
        
        // Filter to only directories (policy IDs)
        const policyDirs = policyFolders.filter(e => e.type === "dir");
        
        // For each policy folder, fetch policy.json
        for (const policyDir of policyDirs) {
          const policyIdStr = policyDir.name;
          const policyJsonUrl = `https://raw.githubusercontent.com/${GITHUB_NFT_REPO}/${GITHUB_BRANCH}/metadata/${walletAddress}/${policyIdStr}/policy.json?t=${Date.now()}`;
          
          try {
            const policyJsonResponse = await fetch(policyJsonUrl, { cache: "no-store" });
            if (!policyJsonResponse.ok) continue;
            
            const policyMetadata = await policyJsonResponse.json();
            
            // Extract flight info from metadata attributes
            // Look for Flight attribute or flight_number in attributes
            let metadataFlightNumber = null;
            let metadataDepartureTime = null;
            
            if (policyMetadata.attributes && Array.isArray(policyMetadata.attributes)) {
              for (const attr of policyMetadata.attributes) {
                if (attr.trait_type === "Flight" && attr.value && attr.value !== "—") {
                  metadataFlightNumber = attr.value;
                }
                if (attr.trait_type === "Departure" && attr.value && attr.value !== "—") {
                  // Parse ISO date string to unix timestamp
                  try {
                    const departureDate = new Date(attr.value);
                    metadataDepartureTime = Math.floor(departureDate.getTime() / 1000);
                  } catch (e) {
                    // Ignore parse errors
                  }
                }
              }
            }
            
            // Also check top-level fields
            if (!metadataFlightNumber && policyMetadata.flight_number) {
              metadataFlightNumber = policyMetadata.flight_number;
            }
            if (!metadataDepartureTime && policyMetadata.departure_time) {
              metadataDepartureTime = Number(policyMetadata.departure_time);
            }
            
            // Check if this policy matches the flight
            if (metadataFlightNumber === flightNumber && 
                metadataDepartureTime === scheduledDepartureUnix) {
              const policyId = Number(policyIdStr);
              
              // Fetch on-chain policy data to get productId and status
              try {
                const policy = await Zyura.getPolicy(policyId);
                
                policies.push({
                  id: Number(policyId), // Ensure it's a number, not BigInt
                  productId: Number(policy.productId),
                  departureTime: Number(policy.departureTime),
                  status: policy.status,
                  policyholder: policy.policyholder,
                });
                
                console.log(`    ✓ Found policy ${policyId} for flight ${flightNumber} (wallet: ${walletAddress})`);
              } catch (error) {
                // Policy doesn't exist on-chain, skip
                console.warn(`    ⚠️  Policy ${policyId} found in metadata but not on-chain: ${error.message}`);
              }
            }
          } catch (error) {
            // Skip this policy if there's an error
            continue;
          }
        }
      } catch (error) {
        // Skip this wallet if there's an error
        continue;
      }
    }
    
    console.log(`    Found ${policies.length} matching policy(ies) from GitHub metadata`);
  } catch (error) {
    console.error(`    ❌ Error fetching policies from GitHub: ${error.message}`);
  }
  
  return policies;
}

main()
  .then(() => {
    // Keep process alive
  })
  .catch((error) => {
    console.error("❌ Watcher failed");
    console.error(error);
    process.exit(1);
  });

