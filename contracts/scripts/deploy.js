const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("Starting ZYURA protocol deployment to Monad...");

  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error(
      "No signers available. Please check:\n" +
      "1. PRIVATE_KEY is set in .env file\n" +
      "2. PRIVATE_KEY is in correct format (0x... with 66 characters total)\n" +
      "3. PRIVATE_KEY has correct length (66 characters including 0x prefix)"
    );
  }

  const deployer = signers[0];
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)));

  // Deploy MockUSDC first (for testing)
  console.log("\n0. Deploying MockUSDC token...");
  
  // Get current gas price from network
  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice || ethers.parseUnits("10", "gwei");
  console.log("Using gas price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");
  
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const mockUSDC = await MockUSDC.deploy(deployer.address, {
    gasPrice: gasPrice,
  });
  await mockUSDC.waitForDeployment();
  const usdcAddress = await mockUSDC.getAddress();
  console.log("MockUSDC deployed to:", usdcAddress);

  // Get contract addresses from environment or use defaults
  // For MVP, oracle is optional - use zero address to mock delays manually
  const ORACLE_PROGRAM = process.env.ORACLE_PROGRAM_ADDRESS || "0x0000000000000000000000000000000000000000";
  const USDC_TOKEN = process.env.USDC_TOKEN_ADDRESS || usdcAddress; // Use deployed MockUSDC

  if (ORACLE_PROGRAM === "0x0000000000000000000000000000000000000000") {
    console.log("ℹ️  Oracle not set - delays will be mocked manually for MVP");
  }

  // Deploy ZyuraNFT contract first
  console.log("\n1. Deploying ZyuraNFT contract...");
  const ZyuraNFT = await ethers.getContractFactory("ZyuraNFT");
  const nftContract = await ZyuraNFT.deploy(deployer.address, {
    gasPrice: gasPrice,
  });
  await nftContract.waitForDeployment();
  const nftAddress = await nftContract.getAddress();
  console.log("ZyuraNFT deployed to:", nftAddress);

  // Deploy Zyura contract
  console.log("\n2. Deploying Zyura contract...");
  const Zyura = await ethers.getContractFactory("Zyura");
  const zyuraContract = await Zyura.deploy(USDC_TOKEN, ORACLE_PROGRAM, nftAddress, {
    gasPrice: gasPrice,
  });
  await zyuraContract.waitForDeployment();
  const zyuraAddress = await zyuraContract.getAddress();
  console.log("Zyura deployed to:", zyuraAddress);

  // Set Zyura contract address in NFT contract
  console.log("\n3. Configuring NFT contract...");
  const setZyuraTx = await nftContract.setZyuraContract(zyuraAddress, {
    gasPrice: gasPrice,
  });
  await setZyuraTx.wait();
  console.log("NFT contract configured with Zyura address");

  // Transfer ownership of NFT contract to Zyura (optional, depends on your design)
  // const transferOwnershipTx = await nftContract.transferOwnership(zyuraAddress);
  // await transferOwnershipTx.wait();

  // Save deployment addresses
  const network = await ethers.provider.getNetwork();
  const chainId = Number(network.chainId); // Convert BigInt to number for JSON serialization
  
  const deploymentInfo = {
    network: hre.network.name,
    chainId: chainId,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    contracts: {
      MockUSDC: usdcAddress,
      ZyuraNFT: nftAddress,
      Zyura: zyuraAddress,
      USDC_TOKEN: USDC_TOKEN,
      ORACLE_PROGRAM: ORACLE_PROGRAM,
    },
  };

  const deploymentPath = path.join(__dirname, `../deployments/${hre.network.name}.json`);
  const deploymentDir = path.dirname(deploymentPath);
  
  if (!fs.existsSync(deploymentDir)) {
    fs.mkdirSync(deploymentDir, { recursive: true });
  }

  fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
  console.log("\nDeployment info saved to:", deploymentPath);

  console.log("\n=== Deployment Summary ===");
  console.log("Network:", hre.network.name);
  console.log("Chain ID:", chainId);
  console.log("MockUSDC:", usdcAddress);
  console.log("ZyuraNFT:", nftAddress);
  console.log("Zyura:", zyuraAddress);
  console.log("USDC Token:", USDC_TOKEN);
  console.log("Oracle Program:", ORACLE_PROGRAM);
  console.log("\n📋 Next Steps:");
  console.log("1. Copy these addresses to frontend/.env:");
  console.log(`   NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS=${zyuraAddress}`);
  console.log(`   NEXT_PUBLIC_NFT_CONTRACT_ADDRESS=${nftAddress}`);
  console.log(`   NEXT_PUBLIC_USDC_TOKEN_ADDRESS=${usdcAddress}`);
  console.log("2. Create products using createProduct() (admin function)");
  console.log("3. Test the frontend!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

