// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockUSDC
 * @notice Mock USDC token for testing on Monad devnet/testnet
 * @dev This is a simple ERC-20 token with 6 decimals (like real USDC)
 */
contract MockUSDC is ERC20, Ownable {
    uint8 private constant _decimals = 6;

    constructor(address initialOwner) ERC20("Mock USDC", "mUSDC") Ownable(initialOwner) {
        // Mint initial supply to deployer
        _mint(initialOwner, 1000000 * 10**_decimals); // 1M tokens
    }

    function decimals() public pure override returns (uint8) {
        return _decimals;
    }

    /**
     * @notice Mint tokens (for testing purposes)
     * @param to Address to mint to
     * @param amount Amount to mint
     */
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /**
     * @notice Faucet function for easy testing
     * @param amount Amount to mint (in token units, will be multiplied by decimals)
     */
    function faucet(uint256 amount) external {
        _mint(msg.sender, amount * 10**_decimals);
    }
}

