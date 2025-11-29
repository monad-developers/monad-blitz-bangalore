// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "./ZyuraNFT.sol";

/**
 * @title ZYURA Protocol
 * @notice On-chain flight-delay insurance protocol for Monad network
 * @dev Converts Solana Anchor program to EVM-compatible Solidity
 */
contract Zyura is Ownable, Pausable {
    using SafeERC20 for IERC20;

    // ============ State Structures ============

    enum PolicyStatus {
        Active,
        PaidOut,
        Expired
    }

    struct Product {
        uint64 id;
        uint32 delayThresholdMinutes;
        uint256 coverageAmount;
        uint16 premiumRateBps; // basis points (10000 = 100%)
        uint32 claimWindowHours;
        bool active;
    }

    struct Policy {
        uint64 id;
        address policyholder;
        uint64 productId;
        string flightNumber;
        int64 departureTime;
        uint256 premiumPaid;
        uint256 coverageAmount;
        PolicyStatus status;
        int64 createdAt;
        int64 paidAt; // 0 means not paid
        uint256 nftTokenId;
    }

    struct LiquidityProvider {
        address provider;
        uint256 totalDeposited;
        uint256 totalWithdrawn;
        uint256 activeDeposit;
    }

    // ============ State Variables ============

    /// @notice USDC token address
    IERC20 public usdcToken;

    /// @notice Risk pool vault address (holds USDC for payouts)
    address public riskPoolVault;

    /// @notice Oracle/switchboard program address (for delay verification)
    address public oracleProgram;

    /// @notice NFT contract for policy proof
    ZyuraNFT public policyNFT;

    /// @notice Mapping of product ID to Product struct
    mapping(uint64 => Product) public products;

    /// @notice Mapping of policy ID to Policy struct
    mapping(uint64 => Policy) public policies;

    /// @notice Mapping of provider address to LiquidityProvider struct
    mapping(address => LiquidityProvider) public liquidityProviders;

    /// @notice Counter for policy IDs
    uint64 private _policyIdCounter;

    /// @notice Counter for product IDs
    uint64 private _productIdCounter;

    // ============ Events ============

    event ProtocolInitialized(
        address indexed admin,
        address indexed usdcToken,
        address indexed oracleProgram
    );

    event ProductCreated(
        uint64 indexed productId,
        uint32 delayThresholdMinutes,
        uint256 coverageAmount,
        uint16 premiumRateBps
    );

    event ProductUpdated(
        uint64 indexed productId,
        uint32 delayThresholdMinutes,
        uint256 coverageAmount,
        uint16 premiumRateBps
    );

    event PolicyPurchased(
        uint64 indexed policyId,
        address indexed policyholder,
        uint64 indexed productId,
        string flightNumber,
        uint256 premiumPaid,
        uint256 nftTokenId
    );

    event PayoutProcessed(
        uint64 indexed policyId,
        address indexed policyholder,
        uint256 coverageAmount,
        uint32 delayMinutes
    );

    event LiquidityDeposited(
        address indexed provider,
        uint256 amount,
        uint256 totalDeposited
    );

    event LiquidityWithdrawn(
        address indexed provider,
        uint256 amount,
        uint256 totalWithdrawn
    );

    event ProtocolPaused(address indexed admin);
    event ProtocolUnpaused(address indexed admin);

    // ============ Errors ============

    error ProtocolIsPaused();
    error ProductInactive();
    error PolicyNotActive();
    error DelayThresholdNotMet();
    error InvalidAmount();
    error Unauthorized();
    error InsufficientPremium();
    error ProductNotFound();
    error PolicyNotFound();
    error InsufficientVaultBalance();

    // ============ Modifiers ============

    modifier onlyWhenNotPaused() {
        _requireNotPaused();
        _;
    }

    modifier onlyAdmin() {
        if (msg.sender != owner()) revert Unauthorized();
        _;
    }

    // ============ Constructor ============

    /**
     * @notice Initialize the ZYURA protocol
     * @param _usdcToken Address of USDC token contract
     * @param _oracleProgram Address of oracle/switchboard program (can be zero address for MVP - delays will be mocked manually)
     * @param _nftContract Address of the ZyuraNFT contract
     */
    constructor(
        address _usdcToken,
        address _oracleProgram,
        address _nftContract
    ) Ownable(msg.sender) {
        require(_usdcToken != address(0), "Invalid USDC token");
        require(_nftContract != address(0), "Invalid NFT contract");
        // Oracle is optional for MVP - can be zero address, delays will be mocked manually

        usdcToken = IERC20(_usdcToken);
        oracleProgram = _oracleProgram; // Can be address(0) for MVP
        policyNFT = ZyuraNFT(_nftContract);
        riskPoolVault = address(this); // Contract holds the vault (USDC stored in contract)

        emit ProtocolInitialized(msg.sender, _usdcToken, _oracleProgram);
    }

    // ============ Admin Functions ============

    /**
     * @notice Create a new insurance product
     * @param productId Unique product identifier
     * @param delayThresholdMinutes Delay threshold in minutes for payout eligibility
     * @param coverageAmount Coverage amount in USDC (with decimals)
     * @param premiumRateBps Premium rate in basis points (e.g., 100 = 1%)
     * @param claimWindowHours Window in hours after departure to claim
     */
    function createProduct(
        uint64 productId,
        uint32 delayThresholdMinutes,
        uint256 coverageAmount,
        uint16 premiumRateBps,
        uint32 claimWindowHours
    ) external onlyAdmin onlyWhenNotPaused {
        require(products[productId].id == 0, "Product already exists");

        products[productId] = Product({
            id: productId,
            delayThresholdMinutes: delayThresholdMinutes,
            coverageAmount: coverageAmount,
            premiumRateBps: premiumRateBps,
            claimWindowHours: claimWindowHours,
            active: true
        });

        if (productId >= _productIdCounter) {
            _productIdCounter = productId + 1;
        }

        emit ProductCreated(
            productId,
            delayThresholdMinutes,
            coverageAmount,
            premiumRateBps
        );
    }

    /**
     * @notice Update an existing insurance product
     * @param productId Product identifier to update
     * @param delayThresholdMinutes New delay threshold
     * @param coverageAmount New coverage amount
     * @param premiumRateBps New premium rate
     * @param claimWindowHours New claim window
     */
    function updateProduct(
        uint64 productId,
        uint32 delayThresholdMinutes,
        uint256 coverageAmount,
        uint16 premiumRateBps,
        uint32 claimWindowHours
    ) external onlyAdmin onlyWhenNotPaused {
        require(products[productId].id != 0, "Product not found");
        
        Product storage product = products[productId];
        product.delayThresholdMinutes = delayThresholdMinutes;
        product.coverageAmount = coverageAmount;
        product.premiumRateBps = premiumRateBps;
        product.claimWindowHours = claimWindowHours;

        emit ProductUpdated(
            productId,
            delayThresholdMinutes,
            coverageAmount,
            premiumRateBps
        );
    }

    /**
     * @notice Pause the protocol
     */
    function pauseProtocol() external onlyAdmin {
        _pause();
        emit ProtocolPaused(msg.sender);
    }

    /**
     * @notice Unpause the protocol
     */
    function unpauseProtocol() external onlyAdmin {
        _unpause();
        emit ProtocolUnpaused(msg.sender);
    }

    // ============ Policy Functions ============

    /**
     * @notice Purchase a flight delay insurance policy
     * @param productId Product identifier
     * @param policyId Unique policy identifier (must be provided by caller)
     * @param flightNumber Flight number (e.g., "AA123")
     * @param departureTime Unix timestamp of scheduled departure
     * @param metadataURI URI for NFT metadata
     * @return nftTokenId The minted NFT token ID
     */
    function purchasePolicy(
        uint64 productId,
        uint64 policyId,
        string calldata flightNumber,
        int64 departureTime,
        string calldata metadataURI
    ) external onlyWhenNotPaused returns (uint256 nftTokenId) {
        require(policies[policyId].id == 0, "Policy ID already exists");
        
        Product memory product = products[productId];
        if (product.id == 0 || !product.active) {
            revert ProductInactive();
        }

        // Calculate premium: coverageAmount * (premiumRateBps / 10000)
        uint256 premiumAmount = (product.coverageAmount * product.premiumRateBps) / 10000;

        // Transfer premium from user to vault
        usdcToken.safeTransferFrom(msg.sender, address(this), premiumAmount);

        // Mint NFT as proof of insurance
        nftTokenId = policyNFT.mintPolicyNFT(msg.sender, policyId, metadataURI);

        // Create policy
        policies[policyId] = Policy({
            id: policyId,
            policyholder: msg.sender,
            productId: productId,
            flightNumber: flightNumber,
            departureTime: departureTime,
            premiumPaid: premiumAmount,
            coverageAmount: product.coverageAmount,
            status: PolicyStatus.Active,
            createdAt: int64(int256(block.timestamp)),
            paidAt: 0,
            nftTokenId: nftTokenId
        });

        if (policyId >= _policyIdCounter) {
            _policyIdCounter = policyId + 1;
        }

        emit PolicyPurchased(
            policyId,
            msg.sender,
            productId,
            flightNumber,
            premiumAmount,
            nftTokenId
        );
    }

    /**
     * @notice Process payout for eligible policy
     * @param policyId Policy identifier
     * @param delayMinutes Verified delay in minutes (from oracle)
     */
    function processPayout(
        uint64 policyId,
        uint32 delayMinutes
    ) external onlyAdmin {
        Policy storage policy = policies[policyId];
        
        if (policy.id == 0) revert PolicyNotFound();
        if (policy.status != PolicyStatus.Active) revert PolicyNotActive();

        Product memory product = products[policy.productId];
        if (product.id == 0) revert ProductNotFound();

        // Verify delay threshold is met
        if (delayMinutes < product.delayThresholdMinutes) {
            revert DelayThresholdNotMet();
        }

        // Verify claim window hasn't expired
        uint256 claimWindowEnd = uint256(int256(policy.departureTime)) + 
                                 (uint256(product.claimWindowHours) * 1 hours);
        require(block.timestamp <= claimWindowEnd, "Claim window expired");

        // Update policy status
        policy.status = PolicyStatus.PaidOut;
        policy.paidAt = int64(int256(block.timestamp));

        // Transfer coverage amount to policyholder
        require(
            usdcToken.balanceOf(address(this)) >= policy.coverageAmount,
            "Insufficient vault balance"
        );
        usdcToken.safeTransfer(policy.policyholder, policy.coverageAmount);

        emit PayoutProcessed(
            policyId,
            policy.policyholder,
            policy.coverageAmount,
            delayMinutes
        );
    }

    // ============ Liquidity Functions ============

    /**
     * @notice Deposit USDC into the risk pool vault
     * @param amount Amount of USDC to deposit (with decimals)
     */
    function depositLiquidity(uint256 amount) external onlyWhenNotPaused {
        require(amount > 0, "Amount must be greater than 0");

        // Transfer USDC from provider to vault
        usdcToken.safeTransferFrom(msg.sender, address(this), amount);

        // Update liquidity provider tracking
        LiquidityProvider storage lp = liquidityProviders[msg.sender];
        lp.provider = msg.sender;
        lp.totalDeposited += amount;
        lp.activeDeposit += amount;

        emit LiquidityDeposited(msg.sender, amount, lp.totalDeposited);
    }

    /**
     * @notice Withdraw USDC from the risk pool vault (admin approval required)
     * @param provider Address of liquidity provider
     * @param amount Amount to withdraw
     */
    function withdrawLiquidity(
        address provider,
        uint256 amount
    ) external onlyAdmin onlyWhenNotPaused {
        require(amount > 0, "Amount must be greater than 0");

        LiquidityProvider storage lp = liquidityProviders[provider];
        require(lp.activeDeposit >= amount, "Insufficient deposit");

        // Update tracking
        lp.totalWithdrawn += amount;
        lp.activeDeposit -= amount;

        // Transfer USDC from vault to provider
        usdcToken.safeTransfer(provider, amount);

        emit LiquidityWithdrawn(provider, amount, lp.totalWithdrawn);
    }

    // ============ View Functions ============

    /**
     * @notice Get policy details
     * @param policyId Policy identifier
     * @return Policy struct
     */
    function getPolicy(uint64 policyId) external view returns (Policy memory) {
        return policies[policyId];
    }

    /**
     * @notice Get product details
     * @param productId Product identifier
     * @return Product struct
     */
    function getProduct(uint64 productId) external view returns (Product memory) {
        return products[productId];
    }

    /**
     * @notice Get liquidity provider details
     * @param provider Provider address
     * @return LiquidityProvider struct
     */
    function getLiquidityProvider(
        address provider
    ) external view returns (LiquidityProvider memory) {
        return liquidityProviders[provider];
    }

    /**
     * @notice Get total vault balance
     * @return Balance of USDC in vault
     */
    function getVaultBalance() external view returns (uint256) {
        return usdcToken.balanceOf(address(this));
    }

    /**
     * @notice Calculate premium for a product
     * @param productId Product identifier
     * @return Premium amount in USDC
     */
    function calculatePremium(uint64 productId) external view returns (uint256) {
        Product memory product = products[productId];
        require(product.id != 0, "Product not found");
        return (product.coverageAmount * product.premiumRateBps) / 10000;
    }
}

