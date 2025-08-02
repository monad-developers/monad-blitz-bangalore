//SPDX-License-Identifier: MIT
pragma solidity >=0.8.0 <0.9.0;

/**
 * Individual prediction market contract
 */
contract PredictionMarket {
    address public creator;
    address public factory;
    string public question;
    uint256 public stakeAmount;
    uint256 public deadline;
    uint256 public resolutionTime;

    bool public resolved;
    bool public outcome; // true = YES, false = NO

    address[] public yesVoters;
    address[] public noVoters;

    mapping(address => bool) public hasVoted;
    mapping(address => bool) public votedYes;

    uint256 public totalStaked;

    event VotePlaced(address indexed voter, bool vote, uint256 amount);
    event MarketResolved(bool outcome, uint256 totalPayout);
    event PayoutClaimed(address indexed winner, uint256 amount);

    modifier onlyFactory() {
        require(msg.sender == factory, "Only factory can call");
        _;
    }

    modifier beforeDeadline() {
        require(block.timestamp < deadline, "Betting period ended");
        _;
    }

    modifier afterResolution() {
        require(block.timestamp >= resolutionTime, "Too early to resolve");
        _;
    }

    modifier notResolved() {
        require(!resolved, "Market already resolved");
        _;
    }

    constructor(
        address _creator,
        string memory _question,
        uint256 _stakeAmount,
        uint256 _duration,
        uint256 _resolutionDelay
    ) {
        creator = _creator;
        factory = msg.sender;
        question = _question;
        stakeAmount = _stakeAmount;
        deadline = block.timestamp + _duration;
        resolutionTime = deadline + _resolutionDelay;
    }

    function vote(bool _vote) external payable beforeDeadline {
        require(msg.value == stakeAmount, "Incorrect stake amount");
        require(!hasVoted[msg.sender], "Already voted");

        hasVoted[msg.sender] = true;
        votedYes[msg.sender] = _vote;
        totalStaked += msg.value;

        if (_vote) {
            yesVoters.push(msg.sender);
        } else {
            noVoters.push(msg.sender);
        }

        emit VotePlaced(msg.sender, _vote, msg.value);
    }

    function resolve(
        bool _outcome
    ) external onlyFactory afterResolution notResolved {
        resolved = true;
        outcome = _outcome;

        emit MarketResolved(_outcome, totalStaked);
    }

    function claimPayout() external {
        require(resolved, "Market not resolved");
        require(hasVoted[msg.sender], "Did not participate");
        require(votedYes[msg.sender] == outcome, "Wrong prediction");

        uint256 winnerCount = outcome ? yesVoters.length : noVoters.length;
        require(winnerCount > 0, "No winners");

        uint256 payout = totalStaked / winnerCount;

        // Mark as claimed to prevent double-claiming
        hasVoted[msg.sender] = false;

        (bool success, ) = msg.sender.call{value: payout}("");
        require(success, "Payout failed");

        emit PayoutClaimed(msg.sender, payout);
    }

    function getMarketInfo()
        external
        view
        returns (
            string memory _question,
            uint256 _stakeAmount,
            uint256 _deadline,
            uint256 _yesVotes,
            uint256 _noVotes,
            uint256 _totalStaked,
            bool _resolved,
            bool _outcome
        )
    {
        return (
            question,
            stakeAmount,
            deadline,
            yesVoters.length,
            noVoters.length,
            totalStaked,
            resolved,
            outcome
        );
    }
}

/**
 * Factory contract for creating prediction markets
 */
contract SidebetsFactory {
    address public immutable owner;

    // Array of all created markets
    address[] public markets;

    // Mapping from market ID to market address
    mapping(uint256 => address) public marketById;

    // Mapping from creator to their markets
    mapping(address => address[]) public marketsByCreator;

    // Oracle addresses that can resolve markets
    mapping(address => bool) public oracles;

    uint256 public marketCount;
    uint256 public defaultDuration = 24 hours; // Default betting period
    uint256 public defaultResolutionDelay = 1 hours; // Time after deadline before resolution

    event MarketCreated(
        uint256 indexed marketId,
        address indexed creator,
        address marketAddress,
        string question,
        uint256 stakeAmount,
        uint256 deadline
    );

    event MarketResolved(
        uint256 indexed marketId,
        address indexed resolver,
        bool outcome
    );

    constructor(address _owner) {
        owner = _owner;
        oracles[_owner] = true; // Owner is default oracle
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Not the owner");
        _;
    }

    modifier onlyOracle() {
        require(oracles[msg.sender], "Not an oracle");
        _;
    }

    /**
     * Create a new prediction market
     * @param _question The question being predicted
     * @param _stakeAmount Amount each participant must stake (in wei)
     * @param _duration How long betting is open (in seconds)
     */
    function createMarket(
        string memory _question,
        uint256 _stakeAmount,
        uint256 _duration
    ) external returns (address) {
        require(_stakeAmount > 0, "Stake must be positive");
        require(_duration > 0, "Duration must be positive");

        // Use default duration if 0 passed
        uint256 duration = _duration > 0 ? _duration : defaultDuration;

        PredictionMarket newMarket = new PredictionMarket(
            msg.sender,
            _question,
            _stakeAmount,
            duration,
            defaultResolutionDelay
        );

        address marketAddress = address(newMarket);

        markets.push(marketAddress);
        marketById[marketCount] = marketAddress;
        marketsByCreator[msg.sender].push(marketAddress);

        emit MarketCreated(
            marketCount,
            msg.sender,
            marketAddress,
            _question,
            _stakeAmount,
            block.timestamp + duration
        );

        marketCount++;

        return marketAddress;
    }

    /**
     * Resolve a market (only oracles can call)
     */
    function resolveMarket(
        uint256 _marketId,
        bool _outcome
    ) external onlyOracle {
        require(_marketId < marketCount, "Market does not exist");

        address marketAddress = marketById[_marketId];
        PredictionMarket market = PredictionMarket(marketAddress);

        market.resolve(_outcome);

        emit MarketResolved(_marketId, msg.sender, _outcome);
    }

    /**
     * Add or remove oracle
     */
    function setOracle(address _oracle, bool _status) external onlyOwner {
        oracles[_oracle] = _status;
    }

    /**
     * Update default parameters
     */
    function setDefaults(
        uint256 _duration,
        uint256 _resolutionDelay
    ) external onlyOwner {
        defaultDuration = _duration;
        defaultResolutionDelay = _resolutionDelay;
    }

    /**
     * Get all markets
     */
    function getAllMarkets() external view returns (address[] memory) {
        return markets;
    }

    /**
     * Get markets created by a specific address
     */
    function getMarketsByCreator(
        address _creator
    ) external view returns (address[] memory) {
        return marketsByCreator[_creator];
    }

    // Add struct for market details
    struct MarketDetails {
        address marketAddress;
        string question;
        uint256 stakeAmount;
        uint256 deadline;
        uint256 yesVotes;
        uint256 noVotes;
        uint256 totalStaked;
        bool resolved;
        bool outcome;
    }

    /**
     * Get market details by ID
     */
    function getMarketDetails(
        uint256 _marketId
    ) external view returns (MarketDetails memory) {
        require(_marketId < marketCount, "Market does not exist");

        PredictionMarket market = PredictionMarket(marketById[_marketId]);

        (
            string memory question,
            uint256 stakeAmount,
            uint256 deadline,
            uint256 yesVotes,
            uint256 noVotes,
            uint256 totalStaked,
            bool resolved,
            bool outcome
        ) = market.getMarketInfo();

        return
            MarketDetails({
                marketAddress: address(market),
                question: question,
                stakeAmount: stakeAmount,
                deadline: deadline,
                yesVotes: yesVotes,
                noVotes: noVotes,
                totalStaked: totalStaked,
                resolved: resolved,
                outcome: outcome
            });
    }
}
