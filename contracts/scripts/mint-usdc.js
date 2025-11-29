const { ethers } = require("hardhat");

/**
 * Script to mint MockUSDC tokens for testing
 * Usage: 
 *   RECIPIENT_ADDRESS=0x... MINT_AMOUNT=1000 npx hardhat run scripts/mint-usdc.js --network monadTestnet
 *   Or set USDC_TOKEN_ADDRESS in .env and it will use deployer address
 */
async function main() {
  const USDC_ADDRESS = process.env.USDC_TOKEN_ADDRESS || process.env.NEXT_PUBLIC_USDC_TOKEN_ADDRESS;
  
  if (!USDC_ADDRESS) {
    throw new Error("USDC_TOKEN_ADDRESS or NEXT_PUBLIC_USDC_TOKEN_ADDRESS must be set in environment");
  }

  const [deployer] = await ethers.getSigners();
  const RECIPIENT = process.env.RECIPIENT_ADDRESS || deployer.address;
  const AMOUNT = process.env.MINT_AMOUNT || "1000"; // Default: 1000 USDC

  console.log("Minting MockUSDC tokens...");
  console.log("USDC Contract:", USDC_ADDRESS);
  console.log("Recipient:", RECIPIENT);
  console.log("Amount:", AMOUNT, "USDC");

  const MockUSDC = await ethers.getContractAt("MockUSDC", USDC_ADDRESS);
  
  // Check current balance
  const currentBalance = await MockUSDC.balanceOf(RECIPIENT);
  console.log("Current balance:", ethers.formatUnits(currentBalance, 6), "USDC");

  // Mint tokens
  const mintAmount = ethers.parseUnits(AMOUNT, 6); // USDC has 6 decimals
  console.log("\nMinting", AMOUNT, "USDC...");
  const tx = await MockUSDC.mint(RECIPIENT, mintAmount);
  console.log("Transaction hash:", tx.hash);
  
  await tx.wait();
  console.log("✅ Transaction confirmed!");

  // Check new balance
  const newBalance = await MockUSDC.balanceOf(RECIPIENT);
  console.log("New balance:", ethers.formatUnits(newBalance, 6), "USDC");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

