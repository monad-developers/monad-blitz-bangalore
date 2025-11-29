const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

/**
 * Script to manually process payout for a policy
 * Usage: npx hardhat run scripts/process-payout.js --network monadTestnet
 * 
 * Environment variables:
 * - POLICY_ID: Policy ID to process payout for (required)
 * - DELAY_MINUTES: Delay in minutes (required, must meet product threshold)
 * - ZYURA_CONTRACT_ADDRESS: Zyura contract address (optional, will try to read from deployment file)
 * - PRIVATE_KEY: Private key for admin account (required)
 */
async function main() {
  // Get policy ID and delay from environment
  const POLICY_ID = process.env.POLICY_ID;
  const DELAY_MINUTES = process.env.DELAY_MINUTES;

  if (!POLICY_ID) {
    throw new Error("POLICY_ID environment variable is required");
  }
  if (!DELAY_MINUTES) {
    throw new Error("DELAY_MINUTES environment variable is required");
  }

  const policyId = BigInt(POLICY_ID);
  const delayMinutes = parseInt(DELAY_MINUTES, 10);

  if (isNaN(delayMinutes) || delayMinutes < 0) {
    throw new Error("DELAY_MINUTES must be a non-negative integer");
  }

  // Get contract address
  let ZYURA_ADDRESS = process.env.ZYURA_CONTRACT_ADDRESS;
  
  if (!ZYURA_ADDRESS) {
    // Try to read from deployment file
    const deploymentPath = path.join(__dirname, `../deployments/${hre.network.name}.json`);
    if (fs.existsSync(deploymentPath)) {
      const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
      ZYURA_ADDRESS = deployment.contracts?.Zyura;
    }
  }
  
  if (!ZYURA_ADDRESS) {
    throw new Error(
      "ZYURA_CONTRACT_ADDRESS not set. Set it in .env or deploy contracts first."
    );
  }

  const [deployer] = await ethers.getSigners();
  console.log("Processing payout with account:", deployer.address);
  console.log("Policy ID:", POLICY_ID);
  console.log("Delay Minutes:", delayMinutes);
  console.log("Zyura Contract:", ZYURA_ADDRESS);
  console.log("");

  // Get current gas price from network
  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice || ethers.parseUnits("10", "gwei");
  console.log("Using gas price:", ethers.formatUnits(gasPrice, "gwei"), "gwei\n");

  const Zyura = await ethers.getContractAt("Zyura", ZYURA_ADDRESS);

  // Fetch policy details to verify
  console.log("Fetching policy details...");
  const policy = await Zyura.getPolicy(policyId);
  
  console.log("Policy Details:");
  console.log("  Policyholder:", policy.policyholder);
  console.log("  Product ID:", policy.productId.toString());
  console.log("  Flight Number:", policy.flightNumber);
  console.log("  Departure Time:", new Date(Number(policy.departureTime) * 1000).toISOString());
  console.log("  Premium Paid:", ethers.formatUnits(policy.premiumPaid, 6), "USDC");
  console.log("  Coverage Amount:", ethers.formatUnits(policy.coverageAmount, 6), "USDC");
  console.log("  Status:", policy.status === 0 ? "Active" : policy.status === 1 ? "PaidOut" : "Expired");
  console.log("");

  // Fetch product details to check threshold
  console.log("Fetching product details...");
  const product = await Zyura.getProduct(policy.productId);
  
  console.log("Product Details:");
  console.log("  Delay Threshold:", product.delayThresholdMinutes.toString(), "minutes");
  console.log("  Claim Window:", product.claimWindowHours.toString(), "hours");
  console.log("");

  // Verify delay meets threshold
  if (delayMinutes < Number(product.delayThresholdMinutes)) {
    throw new Error(
      `Delay (${delayMinutes} min) does not meet threshold (${product.delayThresholdMinutes} min)`
    );
  }

  // Check claim window
  const departureTime = Number(policy.departureTime);
  const claimWindowEnd = departureTime + (Number(product.claimWindowHours) * 3600);
  const currentTime = Math.floor(Date.now() / 1000);
  
  if (currentTime > claimWindowEnd) {
    throw new Error(
      `Claim window expired. Departure: ${new Date(departureTime * 1000).toISOString()}, ` +
      `Window ends: ${new Date(claimWindowEnd * 1000).toISOString()}`
    );
  }

  // Check vault balance
  const vaultBalance = await Zyura.getVaultBalance();
  console.log("Vault Balance:", ethers.formatUnits(vaultBalance, 6), "USDC");
  
  if (vaultBalance < policy.coverageAmount) {
    throw new Error(
      `Insufficient vault balance. Required: ${ethers.formatUnits(policy.coverageAmount, 6)} USDC, ` +
      `Available: ${ethers.formatUnits(vaultBalance, 6)} USDC`
    );
  }
  console.log("");

  // Process payout
  console.log("Processing payout...");
  const tx = await Zyura.processPayout(policyId, delayMinutes, {
    gasPrice: gasPrice,
  });
  
  console.log("Transaction hash:", tx.hash);
  console.log("Waiting for confirmation...");
  
  const receipt = await tx.wait();
  console.log("✅ Payout processed successfully!");
  console.log("Block number:", receipt.blockNumber);
  console.log("Gas used:", receipt.gasUsed.toString());
  console.log("");

  // Verify policy status updated
  const updatedPolicy = await Zyura.getPolicy(policyId);
  console.log("Updated Policy Status:", 
    updatedPolicy.status === 0 ? "Active" : 
    updatedPolicy.status === 1 ? "PaidOut" : 
    "Expired"
  );
  console.log("Paid At:", updatedPolicy.paidAt > 0 
    ? new Date(Number(updatedPolicy.paidAt) * 1000).toISOString() 
    : "Not paid"
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

