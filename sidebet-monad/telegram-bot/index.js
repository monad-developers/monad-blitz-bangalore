const TelegramBot = require('node-telegram-bot-api');
const { ethers } = require('ethers');
require('dotenv').config();

// Contract ABI - Matches the actual Solidity contract
const SIDEBETS_ABI = [
    "function createMarket(string memory _question, uint256 _stakeAmount, uint256 _duration) external returns (address)",
    "function resolveMarket(uint256 _marketId, bool _outcome) external",
    "function getMarketDetails(uint256 _marketId) external view returns (tuple(address marketAddress, string question, uint256 stakeAmount, uint256 deadline, uint256 yesVotes, uint256 noVotes, uint256 totalStaked, bool resolved, bool outcome) MarketDetails)",
    "function marketCount() external view returns (uint256)",
    "function getAllMarkets() external view returns (address[])",
    "function setOracle(address _oracle, bool _status) external",
    "function oracles(address) external view returns (bool)",
    "event MarketCreated(uint256 indexed marketId, address indexed creator, address marketAddress, string question, uint256 stakeAmount, uint256 deadline)"
];

const PREDICTION_MARKET_ABI = [
    "function vote(bool _vote) external payable",
    "function getMarketInfo() external view returns (string memory _question, uint256 _stakeAmount, uint256 _deadline, uint256 _yesVotes, uint256 _noVotes, uint256 _totalStaked, bool _resolved, bool _outcome)",
    "function claimPayout() external",
    "function creator() external view returns (address)",
    "function factory() external view returns (address)",
    "function question() external view returns (string memory)",
    "function stakeAmount() external view returns (uint256)",
    "function deadline() external view returns (uint256)",
    "function resolved() external view returns (bool)",
    "function outcome() external view returns (bool)"
];

class SidebetsBot {
    constructor() {
        console.log('🤖 Initializing Sidebets Bot...');

        try {
            // Validate environment variables
            console.log('🔍 Checking environment variables...');
            if (!process.env.TELEGRAM_BOT_TOKEN) {
                throw new Error('TELEGRAM_BOT_TOKEN is required');
            }
            console.log('✅ Bot token found');

            if (!process.env.CONTRACT_ADDRESS) {
                throw new Error('CONTRACT_ADDRESS is required');
            }
            console.log('✅ Contract address found');

            console.log('🔌 Connecting to Telegram...');
            this.bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });
            console.log('✅ Telegram bot created');

            console.log('🌐 Connecting to blockchain...');
            this.provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL || 'http://localhost:8545');
            console.log('✅ Provider created');

            // Only create read-only contract instance for queries
            console.log('📄 Connecting to contract (read-only)...');
            this.factory = new ethers.Contract(process.env.CONTRACT_ADDRESS, SIDEBETS_ABI, this.provider);
            console.log('✅ Contract connected');
            console.log('🏭 Factory contract:', process.env.CONTRACT_ADDRESS);

            // Store user wallets and connection states
            this.userWallets = new Map(); // userId -> wallet info
            this.pendingConnections = new Map(); // userId -> connection request

            console.log('⚙️ Setting up commands...');
            this.setupCommands();
            console.log('✅ Commands setup complete');

            console.log('🛡️ Setting up error handling...');
            this.setupErrorHandling();
            console.log('✅ Error handling setup complete');

            console.log('🎉 Bot initialization successful!');

        } catch (error) {
            console.error('❌ Bot initialization failed:', error.message);
            throw error;
        }
    }

    setupErrorHandling() {
        this.bot.on('error', (error) => {
            console.error('Bot error:', error);
        });

        this.bot.on('polling_error', (error) => {
            console.error('Polling error:', error);
        });
    }

    setupCommands() {
        console.log('⚙️ Setting up commands...');

        // Help command
        this.bot.onText(/\/help/, (msg) => {
            const chatId = msg.chat.id;
            const helpText = `
🎯 *Sidebets Commands:*

🔗 **First time users:**
/wallet - Connect your wallet to get started
/fund - Learn how to fund your wallet

📊 **Trading:**
/sidebet <amount> <question> - Create a new prediction market
Example: \`/sidebet 0.1 Will BTC hit 100k this week?\`

/markets - View active markets
/bet <market_id> <yes/no> - Place a bet on a market
/claim <market_id> - Claim winnings from resolved market

🛠️ **Admin only:**
/resolve <market_id> <yes/no> - Resolve a market

ℹ️ **Info:**
/status - Check your wallet connection status
/debug - Show technical info

*How it works:*
1. Connect your wallet with /wallet
2. Fund with NATIVE MON tokens (/fund for help)
3. Create or join sidebets 
4. Place bets with your own funds
5. Claim winnings when you're right!

**Important:** You need native MON tokens, not ERC20!
      `;

            this.bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown' });
        });

        // Wallet connection command
        this.bot.onText(/\/wallet/, async (msg) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;

            await this.connectWallet(chatId, userId);
        });

        // Status command
        this.bot.onText(/\/status/, async (msg) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;

            await this.showWalletStatus(chatId, userId);
        });

        // Fund wallet helper command
        this.bot.onText(/\/fund/, async (msg) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;

            const userWallet = this.userWallets.get(userId);
            if (!userWallet) {
                this.bot.sendMessage(chatId, '❌ No wallet connected. Use /wallet to connect first.');
                return;
            }

            const message = `
💰 *How to Fund Your Wallet*

*Your Address:* \`${userWallet.address}\`

**You need NATIVE MON tokens (not ERC20):**

🔸 **For Monad Testnet:**
• Get MON from faucet
• Bridge ETH to Monad
• Ask in Monad Discord for testnet tokens

🔸 **What you need:**
• Native MON for gas fees
• Native MON for betting stakes
• NOT ERC20 MON tokens

*Check balance:* /status
*Test small amount first:* /sidebet 0.001 test?
            `;

            this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
        });

        // Debug command
        this.bot.onText(/\/debug/, async (msg) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;

            try {
                const marketCount = await this.factory.marketCount();
                const network = await this.provider.getNetwork();
                const userWallet = this.userWallets.get(userId);

                let walletInfo = 'Not connected';
                if (userWallet) {
                    try {
                        const balance = await this.provider.getBalance(userWallet.address);
                        walletInfo = `${userWallet.address} (${ethers.utils.formatEther(balance)} MON)`;
                    } catch (error) {
                        walletInfo = `${userWallet.address} (balance check failed)`;
                    }
                }

                const debugInfo = `
🔧 *Debug Info*

*Your Telegram ID:* ${userId}
*Is Admin:* ${this.isAdmin(userId)}
*Your Wallet:* ${walletInfo}
*Contract:* ${this.factory.address}
*Market Count:* ${marketCount.toString()}
*Network:* ${network.name} (${network.chainId})
*RPC:* ${process.env.RPC_URL}
        `;

                this.bot.sendMessage(chatId, debugInfo, { parse_mode: 'Markdown' });
            } catch (error) {
                console.error('Debug error:', error);
                this.bot.sendMessage(chatId, `❌ Debug Error: ${error.message}`);
            }
        });

        // Create sidebet command
        this.bot.onText(/\/sidebet (.+)/, async (msg, match) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;
            const args = match[1].split(' ');

            // Check if user has connected wallet
            if (!this.userWallets.has(userId)) {
                this.bot.sendMessage(chatId, '❌ Please connect your wallet first using /wallet');
                return;
            }

            if (args.length < 2) {
                this.bot.sendMessage(chatId, '❌ Usage: /sidebet <amount> <question>\nExample: /sidebet 0.1 Will it rain tomorrow?');
                return;
            }

            const stakeAmount = args[0];
            const question = args.slice(1).join(' ');

            try {
                await this.createMarket(chatId, userId, question, stakeAmount);
            } catch (error) {
                console.error('Error creating market:', error);
                this.bot.sendMessage(chatId, `❌ Failed to create market: ${error.message}`);
            }
        });

        // List markets command
        this.bot.onText(/\/markets/, async (msg) => {
            const chatId = msg.chat.id;
            try {
                await this.listMarkets(chatId);
            } catch (error) {
                console.error('Error listing markets:', error);
                this.bot.sendMessage(chatId, `❌ Failed to fetch markets: ${error.message}`);
            }
        });

        // Place bet command
        this.bot.onText(/\/bet (\d+) (yes|no)/i, async (msg, match) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;
            const marketId = parseInt(match[1]);
            const vote = match[2].toLowerCase() === 'yes';

            // Check if user has connected wallet
            if (!this.userWallets.has(userId)) {
                this.bot.sendMessage(chatId, '❌ Please connect your wallet first using /wallet');
                return;
            }

            try {
                await this.placeBet(chatId, userId, marketId, vote);
            } catch (error) {
                console.error('Error placing bet:', error);
                this.bot.sendMessage(chatId, `❌ Failed to place bet: ${error.message}`);
            }
        });

        // Resolve market command
        this.bot.onText(/\/resolve (\d+) (yes|no)/i, async (msg, match) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;
            const marketId = parseInt(match[1]);
            const outcome = match[2].toLowerCase() === 'yes';

            if (!this.isAdmin(userId)) {
                this.bot.sendMessage(chatId, '❌ Only admins can resolve markets.');
                return;
            }

            try {
                await this.resolveMarket(chatId, marketId, outcome);
            } catch (error) {
                console.error('Error resolving market:', error);
                this.bot.sendMessage(chatId, `❌ Failed to resolve market: ${error.message}`);
            }
        });

        // Claim payout command
        this.bot.onText(/\/claim (\d+)/, async (msg, match) => {
            const chatId = msg.chat.id;
            const userId = msg.from.id;
            const marketId = parseInt(match[1]);

            // Check if user has connected wallet
            if (!this.userWallets.has(userId)) {
                this.bot.sendMessage(chatId, '❌ Please connect your wallet first using /wallet');
                return;
            }

            try {
                await this.claimPayout(chatId, userId, marketId);
            } catch (error) {
                console.error('Error claiming payout:', error);
                this.bot.sendMessage(chatId, `❌ Failed to claim payout: ${error.message}`);
            }
        });

        console.log('✅ Commands set up successfully');
    }

    async connectWallet(chatId, userId) {
        // Generate a random wallet for the user (in production, use proper wallet connect)
        const randomWallet = ethers.Wallet.createRandom();
        const wallet = randomWallet.connect(this.provider);

        this.userWallets.set(userId, {
            address: wallet.address,
            privateKey: wallet.privateKey,
            wallet: wallet
        });

        const message = `
🔗 *Wallet Connected Successfully!*

*Your Address:* \`${wallet.address}\`

⚠️ **IMPORTANT:** • This is your unique wallet for sidebets
• Fund it with MON tokens to participate
• Keep your private key safe (check logs for backup)

*Next Steps:*
1. Send MON to your address above
2. Use /status to check balance
3. Start creating or betting on markets!

*Test Commands:*
• /sidebet 0.01 Test question?
• /markets
        `;

        // Log private key for user (in production, use secure method)
        console.log(`🔑 Private key for user ${userId}: ${wallet.privateKey}`);

        this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    }

    async showWalletStatus(chatId, userId) {
        const userWallet = this.userWallets.get(userId);

        if (!userWallet) {
            this.bot.sendMessage(chatId, '❌ No wallet connected. Use /wallet to connect.');
            return;
        }

        try {
            const balance = await this.provider.getBalance(userWallet.address);
            const network = await this.provider.getNetwork();

            // Check if we're on the right network
            let networkWarning = '';
            if (network.chainId !== 41454) { // Monad testnet chain ID
                networkWarning = `\n⚠️ *Warning: Not on Monad Testnet (Chain ID: ${network.chainId})*`;
            }

            const message = `
👛 *Your Wallet Status*

*Address:* \`${userWallet.address}\`
*Balance:* ${ethers.utils.formatEther(balance)} MON
*Network:* ${network.name} (${network.chainId})
*Status:* ${balance.gt(0) ? '✅ Ready to trade' : '⚠️ Need funds'}${networkWarning}

${balance.isZero() ? '*Send native MON to your address to start trading!*' : '*You can create markets and place bets!*'}

*Need help funding?* Use /fund
            `;

            this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
        } catch (error) {
            this.bot.sendMessage(chatId, `❌ Error checking wallet: ${error.message}`);
        }
    }

    async createMarket(chatId, userId, question, stakeAmountEth) {
        this.bot.sendMessage(chatId, '⏳ Creating your sidebet...');

        try {
            const userWallet = this.userWallets.get(userId);
            if (!userWallet) {
                this.bot.sendMessage(chatId, '❌ Wallet not connected. Use /wallet first.');
                return;
            }

            // Create contract instance with user's wallet BEFORE using it for gas estimation
            const factoryWithSigner = new ethers.Contract(process.env.CONTRACT_ADDRESS, SIDEBETS_ABI, userWallet.wallet);

            // Validate stake amount
            const stakeAmount = ethers.utils.parseEther(stakeAmountEth);
            if (stakeAmount.isZero()) {
                this.bot.sendMessage(chatId, '❌ Stake amount must be greater than 0');
                return;
            }

            const duration = 24 * 60 * 60; // 24 hours

            console.log(`Creating market for user ${userId}: ${question}, stake: ${stakeAmountEth} MON`);

            // Check user balance (including gas estimation)
            const balance = await this.provider.getBalance(userWallet.address);
            console.log(`User balance: ${ethers.utils.formatEther(balance)} MON`);

            // Estimate gas for the transaction
            const gasEstimate = await factoryWithSigner.estimateGas.createMarket(question, stakeAmount, duration);
            const gasPrice = await this.provider.getGasPrice();
            const gasCost = gasEstimate.mul(gasPrice);

            console.log(`Estimated gas: ${gasEstimate.toString()}`);
            console.log(`Gas price: ${ethers.utils.formatUnits(gasPrice, 'gwei')} gwei`);
            console.log(`Estimated gas cost: ${ethers.utils.formatEther(gasCost)} MON`);

            const totalNeeded = stakeAmount.add(gasCost);
            console.log(`Total needed: ${ethers.utils.formatEther(totalNeeded)} MON (${ethers.utils.formatEther(stakeAmount)} stake + ${ethers.utils.formatEther(gasCost)} gas)`);

            if (balance.lt(totalNeeded)) {
                this.bot.sendMessage(chatId, `❌ Insufficient balance. 
                
*Required:* ${ethers.utils.formatEther(totalNeeded)} MON
*Stake:* ${stakeAmountEth} MON  
*Gas:* ~${ethers.utils.formatEther(gasCost)} MON
*Available:* ${ethers.utils.formatEther(balance)} MON

Please fund your wallet with native MON tokens.`, { parse_mode: 'Markdown' });
                return;
            }

            const tx = await factoryWithSigner.createMarket(question, stakeAmount, duration);
            const receipt = await tx.wait();

            console.log('Market created, tx:', tx.hash);

            // Get market ID from events
            const event = receipt.events?.find(e => e.event === 'MarketCreated');
            let marketId, marketAddress;

            if (event && event.args) {
                marketId = event.args.marketId.toString();
                marketAddress = event.args.marketAddress;
                console.log('Market created successfully:', { marketId, marketAddress });
            } else {
                console.log('MarketCreated event not found in receipt:', receipt);
                throw new Error('Market creation event not found');
            }

            const message = `
🎯 *New Sidebet Created!*

*Question:* ${question}
*Market ID:* ${marketId}
*Stake Amount:* ${stakeAmountEth} MON
*Duration:* 24 hours
*Contract:* \`${marketAddress}\`
*Your Address:* \`${userWallet.address}\`

To bet: \`/bet ${marketId} yes\` or \`/bet ${marketId} no\`
`;

            this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });

        } catch (error) {
            console.error('Error in createMarket:', error);
            if (error.message.includes('execution reverted')) {
                this.bot.sendMessage(chatId, `❌ Transaction failed: ${error.reason || 'Contract rejected the transaction'}`);
            } else {
                this.bot.sendMessage(chatId, `❌ Failed to create market: ${error.message}`);
            }
        }
    }

    async listMarkets(chatId) {
        const marketCount = await this.factory.marketCount();

        if (marketCount.isZero()) {
            this.bot.sendMessage(chatId, '📭 No active markets found. Create one with /sidebet!');
            return;
        }

        let message = '📊 *Active Sidebets:*\n\n';

        for (let i = 0; i < Math.min(marketCount.toNumber(), 10); i++) {
            try {
                const marketDetails = await this.factory.getMarketDetails(i);

                // Access struct properties directly
                const address = marketDetails.marketAddress;
                const question = marketDetails.question;
                const stakeAmount = marketDetails.stakeAmount;
                const deadline = marketDetails.deadline;
                const yesVotes = marketDetails.yesVotes;
                const noVotes = marketDetails.noVotes;
                const totalStaked = marketDetails.totalStaked;
                const resolved = marketDetails.resolved;
                const outcome = marketDetails.outcome;

                const stakeEth = ethers.utils.formatEther(stakeAmount);
                const totalEth = ethers.utils.formatEther(totalStaked);
                const status = resolved ? (outcome ? '✅ YES Won' : '❌ NO Won') : '🔄 Active';

                message += `*${i}.* ${question}\n`;
                message += `Stake: ${stakeEth} MON | Total: ${totalEth} MON\n`;
                message += `YES: ${yesVotes} | NO: ${noVotes} | ${status}\n`;
                message += `Bet: \`/bet ${i} yes\` or \`/bet ${i} no\`\n\n`;
            } catch (error) {
                console.error(`Error fetching market ${i}:`, error);
            }
        }

        this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    }

    async placeBet(chatId, userId, marketId, vote) {
        this.bot.sendMessage(chatId, '⏳ Placing your bet...');

        try {
            const userWallet = this.userWallets.get(userId);
            if (!userWallet) {
                this.bot.sendMessage(chatId, '❌ Wallet not connected. Use /wallet first.');
                return;
            }

            const marketCount = await this.factory.marketCount();
            if (marketId >= marketCount.toNumber()) {
                this.bot.sendMessage(chatId, `❌ Invalid market ID: ${marketId}`);
                return;
            }

            // Get market details
            const marketDetails = await this.factory.getMarketDetails(marketId);

            // Access struct properties directly
            const marketAddress = marketDetails.marketAddress;
            const question = marketDetails.question;
            const stakeAmount = marketDetails.stakeAmount;
            const deadline = marketDetails.deadline;
            const resolved = marketDetails.resolved;

            // Check if market is still active
            if (resolved) {
                this.bot.sendMessage(chatId, '❌ Market is already resolved.');
                return;
            }

            // Check if deadline has passed
            const now = Math.floor(Date.now() / 1000);
            if (now >= deadline) {
                this.bot.sendMessage(chatId, '❌ Betting period has ended.');
                return;
            }

            console.log(`Placing bet for user ${userId} on market ${marketId}: ${vote ? 'YES' : 'NO'}`);
            console.log(`Market address: ${marketAddress}, Stake: ${ethers.utils.formatEther(stakeAmount)} MON`);

            // Check user balance (including gas estimation)
            const balance = await this.provider.getBalance(userWallet.address);
            console.log(`User balance: ${ethers.utils.formatEther(balance)} MON`);

            // Estimate gas for the transaction
            const market = new ethers.Contract(marketAddress, PREDICTION_MARKET_ABI, userWallet.wallet);
            const gasEstimate = await market.estimateGas.vote(vote, { value: stakeAmount });
            const gasPrice = await this.provider.getGasPrice();
            const gasCost = gasEstimate.mul(gasPrice);

            console.log(`Estimated gas: ${gasEstimate.toString()}`);
            console.log(`Gas price: ${ethers.utils.formatUnits(gasPrice, 'gwei')} gwei`);
            console.log(`Estimated gas cost: ${ethers.utils.formatEther(gasCost)} MON`);

            const totalNeeded = stakeAmount.add(gasCost);
            console.log(`Total needed: ${ethers.utils.formatEther(totalNeeded)} MON (${ethers.utils.formatEther(stakeAmount)} stake + ${ethers.utils.formatEther(gasCost)} gas)`);

            if (balance.lt(totalNeeded)) {
                this.bot.sendMessage(chatId, `❌ Insufficient balance.
                
*Required:* ${ethers.utils.formatEther(totalNeeded)} MON
*Stake:* ${ethers.utils.formatEther(stakeAmount)} MON  
*Gas:* ~${ethers.utils.formatEther(gasCost)} MON
*Available:* ${ethers.utils.formatEther(balance)} MON

Please fund your wallet with native MON tokens.`, { parse_mode: 'Markdown' });
                return;
            }

            // Place bet using user's wallet
            const tx = await market.vote(vote, { value: stakeAmount });
            await tx.wait();

            console.log('Bet placed, tx:', tx.hash);

            this.bot.sendMessage(chatId, `
✅ *Bet Placed Successfully!*

*Market:* ${question}
*Your choice:* ${vote ? 'YES' : 'NO'}
*Amount:* ${ethers.utils.formatEther(stakeAmount)} MON
*From:* \`${userWallet.address}\`
*Transaction:* \`${tx.hash}\`

Good luck! 🍀
        `, { parse_mode: 'Markdown' });

        } catch (error) {
            console.error('Error in placeBet:', error);
            if (error.message.includes('execution reverted')) {
                this.bot.sendMessage(chatId, `❌ Bet failed: ${error.reason || 'Contract rejected the bet'}`);
            } else if (error.message.includes('insufficient funds')) {
                this.bot.sendMessage(chatId, '❌ Insufficient funds for gas or stake amount');
            } else {
                this.bot.sendMessage(chatId, `❌ Failed to place bet: ${error.message}`);
            }
        }
    }

    async resolveMarket(chatId, marketId, outcome) {
        this.bot.sendMessage(chatId, '⏳ Resolving market...');

        try {
            // For market resolution, we need an admin wallet with oracle privileges
            if (!process.env.ADMIN_PRIVATE_KEY) {
                this.bot.sendMessage(chatId, '❌ Admin functionality not configured');
                return;
            }

            const adminWallet = new ethers.Wallet(process.env.ADMIN_PRIVATE_KEY, this.provider);
            const factoryWithAdmin = new ethers.Contract(process.env.CONTRACT_ADDRESS, SIDEBETS_ABI, adminWallet);

            console.log(`Resolving market ${marketId}: ${outcome ? 'YES' : 'NO'}`);

            const tx = await factoryWithAdmin.resolveMarket(marketId, outcome);
            await tx.wait();

            console.log('Market resolved, tx:', tx.hash);

            this.bot.sendMessage(chatId, `
✅ *Market Resolved!*

*Market ID:* ${marketId}
*Outcome:* ${outcome ? 'YES' : 'NO'}
*Transaction:* \`${tx.hash}\`

Winners can now claim their payouts with \`/claim ${marketId}\`
        `, { parse_mode: 'Markdown' });

        } catch (error) {
            console.error('Error in resolveMarket:', error);
            if (error.message.includes('execution reverted')) {
                this.bot.sendMessage(chatId, `❌ Resolution failed: ${error.reason || 'Not authorized or market not ready'}`);
            } else {
                this.bot.sendMessage(chatId, `❌ Failed to resolve market: ${error.message}`);
            }
        }
    }

    async claimPayout(chatId, userId, marketId) {
        this.bot.sendMessage(chatId, '⏳ Claiming payout...');

        try {
            const userWallet = this.userWallets.get(userId);
            if (!userWallet) {
                this.bot.sendMessage(chatId, '❌ Wallet not connected. Use /wallet first.');
                return;
            }

            const marketCount = await this.factory.marketCount();
            if (marketId >= marketCount.toNumber()) {
                this.bot.sendMessage(chatId, `❌ Invalid market ID: ${marketId}`);
                return;
            }

            // Get market details
            const marketDetails = await this.factory.getMarketDetails(marketId);

            // Access struct properties directly
            const marketAddress = marketDetails.marketAddress;
            const question = marketDetails.question;
            const resolved = marketDetails.resolved;

            if (!resolved) {
                this.bot.sendMessage(chatId, '❌ Market is not yet resolved.');
                return;
            }

            console.log(`Claiming payout for user ${userId} on market ${marketId}`);
            console.log(`Market address: ${marketAddress}`);

            // Create market contract instance with user's wallet
            const market = new ethers.Contract(marketAddress, PREDICTION_MARKET_ABI, userWallet.wallet);

            // Claim payout
            const tx = await market.claimPayout();
            await tx.wait();

            console.log('Payout claimed, tx:', tx.hash);

            this.bot.sendMessage(chatId, `
✅ *Payout Claimed Successfully!*

*Market:* ${question}
*From:* \`${userWallet.address}\`
*Transaction:* \`${tx.hash}\`

Congratulations on your win! 🎉
        `, { parse_mode: 'Markdown' });

        } catch (error) {
            console.error('Error in claimPayout:', error);
            if (error.message.includes('execution reverted')) {
                this.bot.sendMessage(chatId, `❌ Claim failed: ${error.reason || 'You may not be eligible for a payout or already claimed'}`);
            } else {
                this.bot.sendMessage(chatId, `❌ Failed to claim payout: ${error.message}`);
            }
        }
    }

    isAdmin(userId) {
        const adminIds = process.env.ADMIN_IDS ? process.env.ADMIN_IDS.split(',') : [];
        return adminIds.includes(userId.toString());
    }
}

// Start the bot
if (require.main === module) {
    try {
        console.log('🚀 Starting Sidebets Telegram Bot...');
        new SidebetsBot();
        console.log('✅ Bot is running! Send /help to get started.');
    } catch (error) {
        console.error('❌ Failed to start bot:', error.message);
        process.exit(1);
    }
}

module.exports = SidebetsBot;
