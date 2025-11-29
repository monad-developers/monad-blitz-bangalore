const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

/**
 * Script to create insurance products
 * Usage: npx hardhat run scripts/create-product.js --network monadTestnet
 */
async function main() {
  // Try to get address from deployment file first, then from env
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
  console.log("Creating products with account:", deployer.address);

  // Get current gas price from network
  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice || ethers.parseUnits("10", "gwei");
  console.log("Using gas price:", ethers.formatUnits(gasPrice, "gwei"), "gwei\n");

  const Zyura = await ethers.getContractAt("Zyura", ZYURA_ADDRESS);

  // Products matching Solana version exactly
  const products = [
    {
      id: 1,
      delayThresholdMinutes: 60,
      coverageAmount: ethers.parseUnits("100", 6), // $100 coverage
      premiumRateBps: 120, // 1.2% premium (120 basis points)
      claimWindowHours: 24,
      label: "Domestic Basic (60m, $100)",
    },
    {
      id: 2,
      delayThresholdMinutes: 90,
      coverageAmount: ethers.parseUnits("200", 6), // $200 coverage
      premiumRateBps: 150, // 1.5% premium
      claimWindowHours: 48,
      label: "Domestic Plus (90m, $200)",
    },
    {
      id: 3,
      delayThresholdMinutes: 120,
      coverageAmount: ethers.parseUnits("500", 6), // $500 coverage
      premiumRateBps: 180, // 1.8% premium
      claimWindowHours: 48,
      label: "International Basic (120m, $500)",
    },
    {
      id: 4,
      delayThresholdMinutes: 180,
      coverageAmount: ethers.parseUnits("1000", 6), // $1000 coverage
      premiumRateBps: 220, // 2.2% premium
      claimWindowHours: 72,
      label: "International Plus (180m, $1000)",
    },
    {
      id: 5,
      delayThresholdMinutes: 240,
      coverageAmount: ethers.parseUnits("2000", 6), // $2000 coverage
      premiumRateBps: 250, // 2.5% premium
      claimWindowHours: 96,
      label: "Long-Haul Premium (240m, $2000)",
    },
  ];

  for (const product of products) {
    try {
      console.log(`\nCreating product ${product.id}: ${product.label}`);
      console.log(`   Delay: ${product.delayThresholdMinutes} min`);
      console.log(`   Coverage: $${ethers.formatUnits(product.coverageAmount, 6)}`);
      console.log(`   Premium Rate: ${product.premiumRateBps} bps (${(product.premiumRateBps / 100).toFixed(2)}%)`);
      console.log(`   Claim Window: ${product.claimWindowHours} hours`);
      
      const tx = await Zyura.createProduct(
        product.id,
        product.delayThresholdMinutes,
        product.coverageAmount,
        product.premiumRateBps,
        product.claimWindowHours,
        {
          gasPrice: gasPrice,
        }
      );
      await tx.wait();
      console.log(`✅ Product ${product.id} created successfully!`);
    } catch (error) {
      if (error.message.includes("already exists") || error.message.includes("Product already exists")) {
        console.log(`⚠️  Product ${product.id} already exists, skipping...`);
      } else {
        console.error(`❌ Failed to create product ${product.id}:`, error.message);
        throw error; // Re-throw to stop execution on unexpected errors
      }
    }
  }

  console.log("\n✅ Product creation complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

