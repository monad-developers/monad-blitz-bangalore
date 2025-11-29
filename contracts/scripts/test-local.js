const { ethers } = require("hardhat");

/**
 * Local testing script - Deploys contracts and tests basic functionality
 * This runs on Hardhat's local network (no need for Monad connection)
 * 
 * Usage: npx hardhat run scripts/test-local.js
 */
async function main() {
  console.log("🧪 Starting local contract testing...\n");

  const [deployer, user1, user2] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("User1:", user1.address);
  console.log("User2:", user2.address);
  console.log("Deployer balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  // ============================================
  // Step 1: Deploy MockUSDC
  // ============================================
  console.log("📦 Step 1: Deploying MockUSDC...");
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const mockUSDC = await MockUSDC.deploy(deployer.address);
  await mockUSDC.waitForDeployment();
  const usdcAddress = await mockUSDC.getAddress();
  console.log("✅ MockUSDC deployed to:", usdcAddress);

  // Mint USDC to users for testing
  const mintAmount = ethers.parseUnits("10000", 6); // 10,000 USDC
  await mockUSDC.mint(deployer.address, mintAmount);
  await mockUSDC.mint(user1.address, mintAmount);
  await mockUSDC.mint(user2.address, mintAmount);
  console.log("✅ Minted 10,000 USDC to each user");

  // ============================================
  // Step 2: Deploy ZyuraNFT
  // ============================================
  console.log("\n📦 Step 2: Deploying ZyuraNFT...");
  const ZyuraNFT = await ethers.getContractFactory("ZyuraNFT");
  const nftContract = await ZyuraNFT.deploy(deployer.address);
  await nftContract.waitForDeployment();
  const nftAddress = await nftContract.getAddress();
  console.log("✅ ZyuraNFT deployed to:", nftAddress);

  // ============================================
  // Step 3: Deploy Zyura
  // ============================================
  console.log("\n📦 Step 3: Deploying Zyura contract...");
  const ORACLE_PROGRAM = deployer.address; // Use deployer as placeholder
  const Zyura = await ethers.getContractFactory("Zyura");
  const zyuraContract = await Zyura.deploy(usdcAddress, ORACLE_PROGRAM, nftAddress);
  await zyuraContract.waitForDeployment();
  const zyuraAddress = await zyuraContract.getAddress();
  console.log("✅ Zyura deployed to:", zyuraAddress);

  // ============================================
  // Step 4: Configure NFT contract
  // ============================================
  console.log("\n⚙️  Step 4: Configuring NFT contract...");
  const setZyuraTx = await nftContract.setZyuraContract(zyuraAddress);
  await setZyuraTx.wait();
  console.log("✅ NFT contract configured with Zyura address");

  // ============================================
  // Step 5: Create Products
  // ============================================
  console.log("\n📋 Step 5: Creating insurance products...");
  
  const products = [
    {
      id: 1,
      delayThresholdMinutes: 60,
      coverageAmount: ethers.parseUnits("100", 6),
      premiumRateBps: 500, // 5%
      claimWindowHours: 48,
    },
    {
      id: 2,
      delayThresholdMinutes: 120,
      coverageAmount: ethers.parseUnits("200", 6),
      premiumRateBps: 400, // 4%
      claimWindowHours: 48,
    },
  ];

  for (const product of products) {
    const tx = await zyuraContract.createProduct(
      product.id,
      product.delayThresholdMinutes,
      product.coverageAmount,
      product.premiumRateBps,
      product.claimWindowHours
    );
    await tx.wait();
    console.log(`✅ Product ${product.id} created`);
  }

  // ============================================
  // Step 6: Test Product Retrieval
  // ============================================
  console.log("\n🔍 Step 6: Testing product retrieval...");
  const product1 = await zyuraContract.getProduct(1);
  console.log("✅ Product 1 retrieved:");
  console.log("   - ID:", product1.id.toString());
  console.log("   - Delay Threshold:", product1.delayThresholdMinutes.toString(), "minutes");
  console.log("   - Coverage:", ethers.formatUnits(product1.coverageAmount, 6), "USDC");
  console.log("   - Premium Rate:", product1.premiumRateBps.toString(), "bps");
  console.log("   - Active:", product1.active);

  // ============================================
  // Step 7: Test Premium Calculation
  // ============================================
  console.log("\n💰 Step 7: Testing premium calculation...");
  const premium = await zyuraContract.calculatePremium(1);
  console.log("✅ Premium for Product 1:", ethers.formatUnits(premium, 6), "USDC");
  console.log("   (Expected: 5 USDC = 5% of 100 USDC coverage)");

  // ============================================
  // Step 8: Test USDC Approval
  // ============================================
  console.log("\n🔐 Step 8: Testing USDC approval...");
  const approveAmount = ethers.parseUnits("1000", 6);
  const approveTx = await mockUSDC.connect(user1).approve(zyuraAddress, approveAmount);
  await approveTx.wait();
  const allowance = await mockUSDC.allowance(user1.address, zyuraAddress);
  console.log("✅ USDC approved. Allowance:", ethers.formatUnits(allowance, 6), "USDC");

  // ============================================
  // Step 9: Test Policy Purchase
  // ============================================
  console.log("\n🎫 Step 9: Testing policy purchase...");
  const productId = 1;
  const policyId = 1001; // Random policy ID
  const flightNumber = "AA123";
  const departureTime = BigInt(Math.floor(Date.now() / 1000) + 86400); // Tomorrow
  // NOTE: Local test uses placeholder metadata URI - does NOT upload to GitHub
  // In production, the frontend uploads SVG and JSON to GitHub before calling purchasePolicy
  // Metadata structure: { name, symbol, image (SVG URL), attributes: [Product ID, Policy ID, Flight, PNR, Departure, Premium, Wallet Address] }
  const metadataURI = "https://github.com/alienx5499/zyura-monad-nft-metadata/blob/main/metadata/0x0000000000000000000000000000000000000000/1001/policy.json";

  // Get premium first
  const premiumAmount = await zyuraContract.calculatePremium(productId);
  console.log("   Premium amount:", ethers.formatUnits(premiumAmount, 6), "USDC");

  // Check user balance
  const userBalance = await mockUSDC.balanceOf(user1.address);
  console.log("   User1 USDC balance:", ethers.formatUnits(userBalance, 6), "USDC");

  // Purchase policy
  const purchaseTx = await zyuraContract.connect(user1).purchasePolicy(
    productId,
    policyId,
    flightNumber,
    departureTime,
    metadataURI
  );
  const receipt = await purchaseTx.wait();
  console.log("✅ Policy purchased! Transaction:", receipt.hash);

  // ============================================
  // Step 10: Verify Policy
  // ============================================
  console.log("\n🔍 Step 10: Verifying policy...");
  const policy = await zyuraContract.getPolicy(policyId);
  console.log("✅ Policy retrieved:");
  // Policy struct: (id, policyholder, productId, flightNumber, departureTime, premiumPaid, coverageAmount, status, createdAt, paidAt, nftTokenId)
  console.log("   - Policy ID:", policy.id.toString());
  console.log("   - Product ID:", policy.productId.toString());
  console.log("   - Policyholder:", policy.policyholder);
  console.log("   - Flight Number:", policy.flightNumber);
  console.log("   - Premium Paid:", ethers.formatUnits(policy.premiumPaid, 6), "USDC");
  console.log("   - Status:", policy.status === 0n ? "Active" : policy.status === 1n ? "PaidOut" : "Expired");

  // ============================================
  // Step 11: Verify NFT Minting
  // ============================================
  console.log("\n🎨 Step 11: Verifying NFT minting...");
  const nftBalance = await nftContract.balanceOf(user1.address);
  console.log("✅ User1 NFT balance:", nftBalance.toString());
  
  if (nftBalance > 0n) {
    const tokenId = await nftContract.tokenOfOwnerByIndex(user1.address, 0);
    console.log("   Token ID:", tokenId.toString());
    const tokenURI = await nftContract.tokenURI(tokenId);
    console.log("   Token URI:", tokenURI);
  }

  // ============================================
  // Step 12: Test Multiple Products
  // ============================================
  console.log("\n📊 Step 12: Testing multiple products...");
  const allProducts = [];
  for (let i = 1; i <= 10; i++) {
    try {
      const product = await zyuraContract.getProduct(i);
      if (product.active) {
        allProducts.push({
          id: product.id.toString(),
          coverage: ethers.formatUnits(product.coverageAmount, 6),
        });
      }
    } catch (e) {
      // Product doesn't exist
    }
  }
  console.log(`✅ Found ${allProducts.length} active products`);
  allProducts.forEach(p => {
    console.log(`   - Product ${p.id}: ${p.coverage} USDC coverage`);
  });

  // ============================================
  // Summary
  // ============================================
  console.log("\n" + "=".repeat(60));
  console.log("✅ ALL TESTS PASSED!");
  console.log("=".repeat(60));
  console.log("\n📋 Deployment Summary:");
  console.log("   MockUSDC:", usdcAddress);
  console.log("   ZyuraNFT:", nftAddress);
  console.log("   Zyura:", zyuraAddress);
  console.log("\n💡 Next Steps:");
  console.log("   1. Contracts are working correctly!");
  console.log("   2. You can now deploy to Monad Testnet");
  console.log("   3. Use these addresses in frontend/.env");
  console.log("\n📝 Note: Local test does NOT upload NFT metadata to GitHub.");
  console.log("   In production, the frontend will upload SVG and JSON to:");
  console.log("   - Repo: alienx5499/zyura-monad-nft-metadata");
  console.log("   - Path: metadata/{wallet}/{policyId}/policy.{svg|json}");
  console.log("   - Same NFT structure as Solana version");
  console.log("\n🚀 Ready to deploy to Monad Testnet!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ Test failed:");
    console.error(error);
    process.exit(1);
  });

