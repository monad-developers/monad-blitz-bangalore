// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

contract ContractRegistry {
    struct ContractRecord {
        uint256 timestamp;
        address[] parties;
        bytes[] signatures;
        string ipfsHash;
    }

    struct PartySignature {
        address party;
        bytes signature;
    }

    mapping(bytes32 => ContractRecord) private records;
    mapping(address => bytes32[]) private userContracts;

    uint256 public totalContracts;

    event ContractRegistered(bytes32 indexed hash, string ipfsHash);

    /**
     * @dev Register a contract hash on-chain with verified signatures from parties
     */
    function registerContract(
        bytes32 hash,
        PartySignature[] calldata partySigs,
        string calldata ipfsHash
    ) external {
        require(records[hash].timestamp == 0, "Contract already registered");
        require(partySigs.length > 0, "No signatures provided");

        address[] memory parties = new address[](partySigs.length);
        bytes[] memory sigs = new bytes[](partySigs.length);

        for (uint256 i = 0; i < partySigs.length; i++) {
            address party = partySigs[i].party;
            bytes memory signature = partySigs[i].signature;

            // Recover signer using OpenZeppelin's ECDSA helper
            bytes32 ethSignedHash = MessageHashUtils.toEthSignedMessageHash(
                hash
            );
            address signer = ECDSA.recover(ethSignedHash, signature);
            require(signer == party, "Invalid signature");

            parties[i] = party;
            sigs[i] = signature;
            userContracts[party].push(hash);
        }

        records[hash] = ContractRecord({
            timestamp: block.timestamp,
            parties: parties,
            signatures: sigs,
            ipfsHash: ipfsHash
        });

        totalContracts++;

        emit ContractRegistered(hash, ipfsHash);
    }

    /**
     * @dev Verify if a contract hash exists on-chain
     */
    function verify(
        bytes32 hash
    )
        external
        view
        returns (
            uint256 timestamp,
            address[] memory parties,
            string memory ipfsHash
        )
    {
        require(records[hash].timestamp > 0, "Contract does not exist");
        ContractRecord storage record = records[hash];
        return (record.timestamp, record.parties, record.ipfsHash);
    }

    /**
     * @dev Get all contracts registered by an address
     */
    function getContractsByUser(
        address user
    ) external view returns (bytes32[] memory) {
        return userContracts[user];
    }
}
