pragma solidity ^0.8.24;

import { FHE, euint32, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract MahjongFHE is SepoliaConfig {
    using FHE for euint32;
    using FHE for ebool;

    struct DecryptionContext {
        uint256 batchId;
        bytes32 stateHash;
        bool processed;
    }

    struct EncryptedTile {
        euint32 tileValue; // Represents the tile type (e.g., 1-9 for characters, circles, bamboos; winds, dragons)
        ebool isKan;       // True if this tile is part of a concealed Kan 
    }

    struct PlayerHand {
        EncryptedTile[] encryptedTiles; // Player's tiles that are FHE encrypted (e.g., concealed Kan tiles)
        uint256[] publicTiles;          // Player's public tiles (e.g., open Pung, Chow, revealed Kan)
    }

    struct GameBatch {
        uint256 id;
        bool isOpen;
        uint256 createdAt;
        uint256 closedAt;
        mapping(address => PlayerHand) playerHands;
        address[] players;
    }

    address public owner;
    mapping(address => bool) public isProvider;
    mapping(address => uint256) public lastSubmissionTime;
    mapping(address => uint256) public lastDecryptionRequestTime;
    mapping(uint256 => DecryptionContext) public decryptionContexts;
    mapping(uint256 => GameBatch) public batches;
    uint256 public currentBatchId;
    uint256 public cooldownSeconds;
    bool public paused;

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event ProviderAdded(address indexed provider);
    event ProviderRemoved(address indexed provider);
    event CooldownSet(uint256 oldCooldownSeconds, uint256 newCooldownSeconds);
    event ContractPaused();
    event ContractUnpaused();
    event BatchOpened(uint256 indexed batchId, uint256 timestamp);
    event BatchClosed(uint256 indexed batchId, uint256 timestamp);
    event EncryptedTilesSubmitted(address indexed player, uint256 indexed batchId, uint256 numEncryptedTiles);
    event DecryptionRequested(uint256 indexed requestId, uint256 indexed batchId, bytes32 stateHash);
    event DecryptionCompleted(uint256 indexed requestId, uint256 indexed batchId, uint256[] decryptedKanTiles);

    error NotOwner();
    error NotProvider();
    error Paused();
    error CooldownActive();
    error BatchClosedOrInvalid();
    error ReplayDetected();
    error StateMismatch();
    error InvalidTileValue();
    error PlayerAlreadyInBatch();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyProvider() {
        if (!isProvider[msg.sender]) revert NotProvider();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    modifier respectCooldown(address _address, uint256 _lastTime) {
        if (block.timestamp < _lastTime + cooldownSeconds) {
            revert CooldownActive();
        }
        _;
    }

    constructor() {
        owner = msg.sender;
        isProvider[owner] = true;
        cooldownSeconds = 30; // Default cooldown
        currentBatchId = 0;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        address previousOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(previousOwner, newOwner);
    }

    function addProvider(address provider) external onlyOwner {
        if (!isProvider[provider]) {
            isProvider[provider] = true;
            emit ProviderAdded(provider);
        }
    }

    function removeProvider(address provider) external onlyOwner {
        if (isProvider[provider]) {
            isProvider[provider] = false;
            emit ProviderRemoved(provider);
        }
    }

    function setCooldownSeconds(uint256 newCooldownSeconds) external onlyOwner {
        uint256 oldCooldownSeconds = cooldownSeconds;
        cooldownSeconds = newCooldownSeconds;
        emit CooldownSet(oldCooldownSeconds, newCooldownSeconds);
    }

    function pause() external onlyOwner whenNotPaused {
        paused = true;
        emit ContractPaused();
    }

    function unpause() external onlyOwner {
        paused = false;
        emit ContractUnpaused();
    }

    function openBatch() external onlyProvider whenNotPaused {
        currentBatchId++;
        GameBatch storage batch = batches[currentBatchId];
        batch.id = currentBatchId;
        batch.isOpen = true;
        batch.createdAt = block.timestamp;
        emit BatchOpened(currentBatchId, block.timestamp);
    }

    function closeBatch(uint256 batchId) external onlyProvider whenNotPaused {
        GameBatch storage batch = batches[batchId];
        if (!batch.isOpen || batch.id == 0) revert BatchClosedOrInvalid();
        batch.isOpen = false;
        batch.closedAt = block.timestamp;
        emit BatchClosed(batchId, block.timestamp);
    }

    function submitEncryptedTiles(
        uint256 batchId,
        euint32[] calldata tileValues,
        ebool[] calldata isKans
    ) external whenNotPaused respectCooldown(msg.sender, lastSubmissionTime[msg.sender]) {
        if (tileValues.length != isKans.length) revert("Input arrays must have the same length");
        if (tileValues.length == 0) revert("No tiles submitted");

        GameBatch storage batch = batches[batchId];
        if (!batch.isOpen) revert BatchClosedOrInvalid();

        if (batch.playerHands[msg.sender].encryptedTiles.length > 0) {
            revert PlayerAlreadyInBatch(); // Simplified: assume one submission per player per batch
        }

        for (uint i = 0; i < tileValues.length; i++) {
            // Basic validation for tileValue (e.g., 1-9 for suits, specific codes for honors)
            // This is a placeholder; actual validation would depend on the Mahjong ruleset.
            // For FHE, we operate on the encrypted values directly.
            // If specific range checks are needed on plaintext before encryption, that's an off-chain concern.
            // Here, we just ensure it's a non-zero euint32.
            if (tileValues[i].isZero()) revert InvalidTileValue();

            batch.playerHands[msg.sender].encryptedTiles.push(EncryptedTile({
                tileValue: tileValues[i],
                isKan: isKans[i]
            }));
        }
        lastSubmissionTime[msg.sender] = block.timestamp;
        emit EncryptedTilesSubmitted(msg.sender, batchId, tileValues.length);
    }

    function requestKanTilesDecryption(uint256 batchId) external whenNotPaused respectCooldown(msg.sender, lastDecryptionRequestTime[msg.sender]) {
        GameBatch storage batch = batches[batchId];
        if (batch.id == 0 || batch.isOpen) revert BatchClosedOrInvalid(); // Must be a valid, closed batch

        bytes32[] memory cts = new bytes32[](batch.players.length * 4); // Max 4 Kan tiles per player for simplicity
        uint256 ctsIndex = 0;

        for (uint i = 0; i < batch.players.length; i++) {
            PlayerHand storage hand = batch.playerHands[batch.players[i]];
            for (uint j = 0; j < hand.encryptedTiles.length; j++) {
                if (hand.encryptedTiles[j].isKan.isOne()) { // Check if it's a Kan tile
                    cts[ctsIndex++] = hand.encryptedTiles[j].tileValue.toBytes32();
                }
            }
        }

        bytes32 stateHash = keccak256(abi.encode(cts, address(this)));
        uint256 requestId = FHE.requestDecryption(cts, this.myCallback.selector);
        decryptionContexts[requestId] = DecryptionContext({ batchId: batchId, stateHash: stateHash, processed: false });
        lastDecryptionRequestTime[msg.sender] = block.timestamp;
        emit DecryptionRequested(requestId, batchId, stateHash);
    }

    function myCallback(uint256 requestId, bytes memory cleartexts, bytes memory proof) public {
        if (decryptionContexts[requestId].processed) revert ReplayDetected();

        GameBatch storage batch = batches[decryptionContexts[requestId].batchId];
        if (batch.id == 0) revert("Invalid batch in context");

        // Rebuild cts for state verification
        bytes32[] memory cts = new bytes32[](batch.players.length * 4); // Same size as in request
        uint256 ctsIndex = 0;
        for (uint i = 0; i < batch.players.length; i++) {
            PlayerHand storage hand = batch.playerHands[batch.players[i]];
            for (uint j = 0; j < hand.encryptedTiles.length; j++) {
                if (hand.encryptedTiles[j].isKan.isOne()) {
                    cts[ctsIndex++] = hand.encryptedTiles[j].tileValue.toBytes32();
                }
            }
        }
        // Ensure cts is correctly sized if fewer elements were added than max
        // This step is crucial for the hash to match if the actual number of Kan tiles is less than the max allocated
        // For simplicity, we assume cts is packed tightly or padded consistently.
        // Here, we'll resize if necessary, though a more robust approach might be needed for variable lengths.
        // For this example, we assume the initial allocation was sufficient and ctsIndex reflects the actual count.
        // If cts.length was pre-allocated to a max, and ctsIndex is less, we need to create a new array of correct length.
        bytes32[] memory actualCts = new bytes32[](ctsIndex);
        for (uint k = 0; k < ctsIndex; k++) {
            actualCts[k] = cts[k];
        }
        cts = actualCts; // Use the correctly sized array for hashing


        bytes32 currentHash = keccak256(abi.encode(cts, address(this)));
        if (currentHash != decryptionContexts[requestId].stateHash) revert StateMismatch();

        FHE.checkSignatures(requestId, cleartexts, proof);

        uint256 numKanTiles = cleartexts.length / 32; // Each uint32 is 32 bytes
        uint256[] memory decryptedKanTiles = new uint256[](numKanTiles);

        for (uint i = 0; i < numKanTiles; i++) {
            decryptedKanTiles[i] = uint256(bytes32(cleartexts[i*32:i*32+32])); // Extract uint32 from bytes
        }

        decryptionContexts[requestId].processed = true;
        emit DecryptionCompleted(requestId, decryptionContexts[requestId].batchId, decryptedKanTiles);
    }

    // Helper to initialize an euint32 if not already initialized
    function _initIfNeeded(euint32 storage _e) internal {
        if (!_e.isInitialized()) {
            _e = FHE.asEuint32(0);
        }
    }

    // Helper to initialize an ebool if not already initialized
    function _initEboolIfNeeded(ebool storage _e) internal {
        if (!_e.isInitialized()) {
            _e = FHE.asEbool(false);
        }
    }

    // Helper to hash ciphertexts for state commitment
    function _hashCiphertexts(bytes32[] memory _cts) internal pure returns (bytes32) {
        return keccak256(abi.encode(_cts, address(this)));
    }
}