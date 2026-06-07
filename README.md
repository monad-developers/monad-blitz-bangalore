# Monad Blitz Bangalore Submission Process

1. Visit the `monad-blitz-bangalore` repo (link here) and fork it.

![image](https://github.com/user-attachments/assets/ab46b2ea-ee0f-4237-87ef-c33bb1a94749)

2. Give it your project name, a one-liner description, make sure you are forking `main` branch and click `Create Fork`.

![image](https://github.com/user-attachments/assets/ffdebab7-c340-4e14-bd3c-36905f1016a3)

3. In your fork you can make all the changes you want, add code of your project, create branches, add information to `README.md`, you can change anything and everything.

4. Once you are done with your project and ready for submission, create a pull request.

![image](https://github.com/user-attachments/assets/58aa7140-55db-49db-9361-332449dbe116)

![image](https://github.com/user-attachments/assets/5c8c61b1-23fd-4177-b06e-e8fca3a61ad4)

5. Make sure you are create a pull request to the right repo `monad-developers/monad-blitz-bangalore`.

![image](https://github.com/user-attachments/assets/41774ebc-d64c-43de-b3be-7e46d21bcaba)

6. Make sure you see “Able to merge”, when creating a pull request then you can click `Create Pull Request`.

![image](https://github.com/user-attachments/assets/b52f5e6f-9091-43af-9025-f2c61a7d1205)

7. Give the pull request your project name and a description of the project (describe as much as you can about your project you can even add video demo links) then click `Create pull request`.

![image](https://github.com/user-attachments/assets/9a3cc30a-498f-4d83-9060-adb11f88eff6)

8. Finally verify if you created your pull request correctly by checking the repo on which the pull request is created and the source and destination branch of the pull request!

![image](https://github.com/user-attachments/assets/b16befcd-2c29-4520-aa70-29883306e85c)



Step 2: Test "1. Pay-Per-Use AI API"
Click the first tab on the left sidebar.
Type a question into the text box (e.g., "Explain quantum physics in one sentence").
Click the "Sign x402 & Send" button.
MetaMask will pop up! It will ask you to confirm a 0 MONAD transaction (this is the hackathon simulation of paying the AI). Click Confirm.
Once confirmed, watch the black box below. It will say "Processing with Gemini AI..." and within a few seconds, it will print the real response from the Gemini 3.1 Flash Lite model!
Step 3: Test "2. Task Receipts"
Click the second tab on the sidebar.
Type a prompt (e.g., "Write a short haiku about crypto").
Click "Generate Stamp".
The backend will ask Gemini for the answer, and then it will generate a real SHA-256 Cryptographic Hash. You will see the AI's answer, a timestamp, and a long 0x... hash which acts as your tamper-proof receipt.
Step 4: Test "3. Best-Agent Picker"
Click the third tab.
You will see a dropdown menu. Select between the ARS Main agent and the ctSDL Teacher agent.
Type a prompt and click "Route Job".
The output will show that it dynamically routed your job based on the agent's mocked "On-Chain Reputation Score" (⭐ 4.98).
Step 5: Test "4. MCP Tool Store"
Click the fourth tab.
Type a request like "Extract the numbers from this data".
Click "Run MCP Tool".
MetaMask will pop up again! Confirm the transaction. This simulates paying for an MCP tool execution. The output will show the tool used, the simulated cost, and the Gemini AI answer.
Step 6: Test "5. Pay-When-It-Works"
Click the fifth tab.
Type a prompt and click "Check & Settle".
The backend will instantly return the Gemini response along with a flag saying checker_status: "PASSED" and settlement: "Payment Settled to Agent", simulating conditional escrow.
Step 7: Test "6. Fast-React Agent"
Click the sixth tab.
Type a prompt and click "Trigger Event Hook".
The response will include an event: "New Block Minted", demonstrating an AI that reacts to live blockchain events before standard confirmations.
