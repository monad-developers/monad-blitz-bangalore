// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Burnable.sol";

/**
 * @title ZyuraNFT
 * @notice ERC-721 NFT contract for ZYURA policy proof tokens
 * @dev NFTs are soulbound (non-transferable) and represent insurance policies
 */
contract ZyuraNFT is ERC721, ERC721URIStorage, ERC721Enumerable, Ownable {
    // Mapping to store policy ID for each token
    mapping(uint256 => uint64) public tokenToPolicyId;
    
    // Mapping to track if token is soulbound (frozen)
    mapping(uint256 => bool) public isSoulbound;
    
    // Token counter
    uint256 private _tokenIdCounter;

    // Only Zyura contract can mint
    address public zyuraContract;

    // Events
    event PolicyNFTMinted(
        uint256 indexed tokenId,
        address indexed to,
        uint64 indexed policyId,
        string metadataURI
    );
    event SoulboundStatusSet(uint256 indexed tokenId, bool soulbound);

    // Errors
    error NotZyuraContract();
    error TokenIsSoulbound();
    error TransferDisabled();

    modifier onlyZyura() {
        if (msg.sender != zyuraContract) revert NotZyuraContract();
        _;
    }

    constructor(address initialOwner) ERC721("ZYURA Policy NFT", "ZYURA") Ownable(initialOwner) {}

    /**
     * @notice Set the Zyura contract address (only owner)
     * @param _zyuraContract Address of Zyura contract
     */
    function setZyuraContract(address _zyuraContract) external onlyOwner {
        require(_zyuraContract != address(0), "Invalid address");
        zyuraContract = _zyuraContract;
    }

    /**
     * @notice Mint a policy NFT (only callable by Zyura contract)
     * @param to Address to mint NFT to (policyholder)
     * @param policyId Policy ID associated with this NFT
     * @param metadataURI URI for NFT metadata
     * @return tokenId The minted token ID
     */
    function mintPolicyNFT(
        address to,
        uint64 policyId,
        string calldata metadataURI
    ) external onlyZyura returns (uint256) {
        uint256 tokenId = _tokenIdCounter;
        _tokenIdCounter++;

        tokenToPolicyId[tokenId] = policyId;
        isSoulbound[tokenId] = true; // Policy NFTs are soulbound by default

        _safeMint(to, tokenId);
        _setTokenURI(tokenId, metadataURI);

        emit PolicyNFTMinted(tokenId, to, policyId, metadataURI);
        emit SoulboundStatusSet(tokenId, true);

        return tokenId;
    }

    /**
     * @notice Override transfer to prevent soulbound token transfers
     */
    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override(ERC721, ERC721Enumerable) returns (address) {
        if (isSoulbound[tokenId] && to != address(0) && auth != address(0)) {
            revert TokenIsSoulbound();
        }
        return super._update(to, tokenId, auth);
    }

    /**
     * @notice Override _increaseBalance for ERC721Enumerable compatibility
     */
    function _increaseBalance(address account, uint128 value) internal override(ERC721, ERC721Enumerable) {
        super._increaseBalance(account, value);
    }

    /**
     * @notice Override transferFrom to prevent soulbound transfers
     */
    function transferFrom(
        address from,
        address to,
        uint256 tokenId
    ) public override(ERC721, IERC721) {
        if (isSoulbound[tokenId]) {
            revert TransferDisabled();
        }
        super.transferFrom(from, to, tokenId);
    }

    /**
     * @notice Override safeTransferFrom to prevent soulbound transfers
     */
    function safeTransferFrom(
        address from,
        address to,
        uint256 tokenId,
        bytes memory data
    ) public override(ERC721, IERC721) {
        if (isSoulbound[tokenId]) {
            revert TransferDisabled();
        }
        super.safeTransferFrom(from, to, tokenId, data);
    }

    /**
     * @notice Get policy ID for a token
     * @param tokenId Token ID
     * @return Policy ID
     */
    function getPolicyId(uint256 tokenId) external view returns (uint64) {
        require(_ownerOf(tokenId) != address(0), "Token does not exist");
        return tokenToPolicyId[tokenId];
    }

    // ============ Required Overrides ============

    function tokenURI(
        uint256 tokenId
    ) public view override(ERC721, ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view override(ERC721, ERC721URIStorage, ERC721Enumerable) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}

