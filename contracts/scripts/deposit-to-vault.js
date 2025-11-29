const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

/**
 * Script to deposit USDC into the Zyura vault
 * Usage: 
 *   DEPOSIT_AMOUNT=1000000 npx hardhat run scripts/deposit-to-vault.js --network monadTestnet
 *   Or it will deposit all available balance if DEPOSIT_AMOUNT is not set
 */
async function main() {
  // Get contract addresses
  let ZYURA_ADDRESS = process.env.ZYURA_CONTRACT_ADDRESS;
  let USDC_ADDRESS = process.env.USDC_TOKEN_ADDRESS || process.env.NEXT_PUBLIC_USDC_TOKEN_ADDRESS;
  
  if (!ZYURA_ADDRESS) {
    // Try to read from deployment file
    const deploymentPath = path.join(__dirname, `../deployments/${hre.network.name}.json`);
    if (fs.existsSync(deploymentPath)) {
      const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
      ZYURA_ADDRESS = deployment.contracts?.Zyura;
      if (!USDC_ADDRESS) {
        USDC_ADDRESS = deployment.contracts?.MockUSDC;
      }
    }
  }
  
  if (!ZYURA_ADDRESS) {
    throw new Error("ZYURA_CONTRACT_ADDRESS not set. Set it in .env or deploy contracts first.");
  }
  
  if (!USDC_ADDRESS) {
    throw new Error("USDC_TOKEN_ADDRESS not set. Set it in .env or deploy contracts first.");
  }

  const [deployer] = await ethers.getSigners();
  console.log("Depositing USDC to vault...");
  console.log("Admin account:", deployer.address);
  console.log("Zyura Contract:", ZYURA_ADDRESS);
  console.log("USDC Contract:", USDC_ADDRESS);
  console.log("");

  const Zyura = await ethers.getContractAt("Zyura", ZYURA_ADDRESS);
  const MockUSDC = await ethers.getContractAt("MockUSDC", USDC_ADDRESS);

  // Check current balances
  const adminBalance = await MockUSDC.balanceOf(deployer.address);
  const vaultBalance = await Zyura.getVaultBalance();
  
  console.log("Admin USDC balance:", ethers.formatUnits(adminBalance, 6), "USDC");
  console.log("Current vault balance:", ethers.formatUnits(vaultBalance, 6), "USDC");
  console.log("");

  if (adminBalance === 0n) {
    throw new Error("Admin account has no USDC to deposit");
  }

  // Determine deposit amount
  let depositAmount;
  if (process.env.DEPOSIT_AMOUNT) {
    depositAmount = ethers.parseUnits(process.env.DEPOSIT_AMOUNT, 6);
    if (depositAmount > adminBalance) {
      throw new Error(`Requested amount (${process.env.DEPOSIT_AMOUNT} USDC) exceeds admin balance (${ethers.formatUnits(adminBalance, 6)} USDC)`);
    }
  } else {
    // Deposit all available balance
    depositAmount = adminBalance;
    console.log("No DEPOSIT_AMOUNT specified, depositing all available balance");
  }

  console.log("Depositing:", ethers.formatUnits(depositAmount, 6), "USDC");
  console.log("");

  // Get gas price
  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice || ethers.parseUnits("10", "gwei");
  console.log("Using gas price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");
  console.log("");

  // Check if we need to approve first
  const currentAllowance = await MockUSDC.allowance(deployer.address, ZYURA_ADDRESS);
  if (currentAllowance < depositAmount) {
    console.log("Approving USDC transfer...");
    const approveTx = await MockUSDC.approve(ZYURA_ADDRESS, depositAmount, {
      gasPrice: gasPrice,
    });
    console.log("Approval transaction:", approveTx.hash);
    await approveTx.wait();
    console.log("✅ Approval confirmed!");
    console.log("");
  }

  // Deposit to vault
  console.log("Depositing to vault...");
  const tx = await Zyura.depositLiquidity(depositAmount, {
    gasPrice: gasPrice,
  });
  
  console.log("Transaction hash:", tx.hash);
  console.log("Waiting for confirmation...");
  
  const receipt = await tx.wait();
  console.log("✅ Deposit confirmed!");
  console.log("Block number:", receipt.blockNumber);
  console.log("Gas used:", receipt.gasUsed.toString());
  console.log("");

  // Check new balances
  const newAdminBalance = await MockUSDC.balanceOf(deployer.address);
  const newVaultBalance = await Zyura.getVaultBalance();
  
  console.log("New admin USDC balance:", ethers.formatUnits(newAdminBalance, 6), "USDC");
  console.log("New vault balance:", ethers.formatUnits(newVaultBalance, 6), "USDC");
  console.log("");
  
  console.log("✅ Deposit complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deposit failed");
    console.error(error);
    process.exit(1);
  });

