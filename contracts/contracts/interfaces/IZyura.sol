// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IZyura
 * @notice Interface for Zyura protocol interactions
 */
interface IZyura {
    enum PolicyStatus {
        Active,
        PaidOut,
        Expired
    }

    struct Product {
        uint64 id;
        uint32 delayThresholdMinutes;
        uint256 coverageAmount;
        uint16 premiumRateBps;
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
        int64 paidAt;
        uint256 nftTokenId;
    }

    function purchasePolicy(
        uint64 productId,
        uint64 policyId,
        string calldata flightNumber,
        int64 departureTime,
        string calldata metadataURI
    ) external returns (uint256 nftTokenId);

    function getPolicy(uint64 policyId) external view returns (Policy memory);

    function getProduct(uint64 productId) external view returns (Product memory);

    function calculatePremium(uint64 productId) external view returns (uint256);
}

