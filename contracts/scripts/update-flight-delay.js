const fs = require("fs");
const path = require("path");
require("dotenv").config();

/**
 * Script to manually update flight delay in GitHub flight metadata
 * This simulates/stimulates a delay to trigger payout processing
 * 
 * Usage: npx hardhat run scripts/update-flight-delay.js --network monadTestnet
 * 
 * Environment variables:
 * - FLIGHT_NUMBER: Flight number to update (required, e.g., "AM708")
 * - DELAY_MINUTES: Delay in minutes to set (required, e.g., "120")
 * - ACTUAL_DEPARTURE_UNIX: Optional - actual departure timestamp (will be calculated if not provided)
 * - GITHUB_FLIGHT_REPO: GitHub repo (defaults to alienx5499/zyura-monad-flight-metadata)
 * - GITHUB_TOKEN: GitHub token (required)
 */
async function main() {
  const FLIGHT_NUMBER = process.env.FLIGHT_NUMBER;
  const DELAY_MINUTES = process.env.DELAY_MINUTES;
  const ACTUAL_DEPARTURE_UNIX = process.env.ACTUAL_DEPARTURE_UNIX;
  const GITHUB_REPO = process.env.GITHUB_FLIGHT_REPO || "alienx5499/zyura-monad-flight-metadata";
  const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

  if (!FLIGHT_NUMBER) {
    throw new Error("FLIGHT_NUMBER environment variable is required");
  }
  if (!DELAY_MINUTES) {
    throw new Error("DELAY_MINUTES environment variable is required");
  }
  if (!GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN environment variable is required");
  }

  const delayMinutes = parseInt(DELAY_MINUTES, 10);
  if (isNaN(delayMinutes) || delayMinutes < 0) {
    throw new Error("DELAY_MINUTES must be a non-negative integer");
  }

  console.log("Updating flight delay in GitHub metadata");
  console.log("Flight Number:", FLIGHT_NUMBER);
  console.log("Delay Minutes:", delayMinutes);
  console.log("Repository:", GITHUB_REPO);
  console.log("");

  // Fetch current flight data
  const flightFilePath = `flights/${FLIGHT_NUMBER}/flight.json`;
  const apiBase = `https://api.github.com/repos/${GITHUB_REPO}/contents/${flightFilePath}`;
  
  const headers = {
    Authorization: `token ${GITHUB_TOKEN}`,
    Accept: "application/vnd.github.v3+json",
  };

  // Get existing file
  const getResponse = await fetch(`${apiBase}?ref=${GITHUB_BRANCH}`, {
    headers,
    cache: "no-store",
  });

  if (!getResponse.ok) {
    if (getResponse.status === 404) {
      throw new Error(`Flight ${FLIGHT_NUMBER} not found in repository`);
    }
    const errorText = await getResponse.text();
    throw new Error(`Failed to fetch flight data: ${getResponse.status} ${errorText}`);
  }

  const fileData = await getResponse.json();
  const existingContent = Buffer.from(fileData.content, fileData.encoding || "base64").toString("utf8");
  const flightData = JSON.parse(existingContent);

  console.log("Current Flight Data:");
  console.log("  Scheduled Departure:", new Date(flightData.scheduled_departure_unix * 1000).toISOString());
  console.log("  Current Delay:", flightData.delay_minutes || 0, "minutes");
  console.log("  Status:", flightData.status);
  console.log("");

  // Calculate actual departure time
  const scheduledDeparture = flightData.scheduled_departure_unix;
  let actualDeparture;
  
  if (ACTUAL_DEPARTURE_UNIX) {
    actualDeparture = parseInt(ACTUAL_DEPARTURE_UNIX, 10);
  } else {
    // Calculate: scheduled + delay
    actualDeparture = scheduledDeparture + (delayMinutes * 60);
  }

  // Update flight data
  const updatedFlightData = {
    ...flightData,
    actual_departure_unix: actualDeparture,
    delay_minutes: delayMinutes,
    status: delayMinutes > 0 ? "delayed" : "departed",
    updated_at: Math.floor(Date.now() / 1000),
  };

  console.log("Updated Flight Data:");
  console.log("  Scheduled Departure:", new Date(scheduledDeparture * 1000).toISOString());
  console.log("  Actual Departure:", new Date(actualDeparture * 1000).toISOString());
  console.log("  Delay Minutes:", delayMinutes);
  console.log("  Status:", updatedFlightData.status);
  console.log("");

  // Upload updated data
  const contentBase64 = Buffer.from(JSON.stringify(updatedFlightData, null, 2), "utf8").toString("base64");
  const commitMessage = `Update delay for flight ${FLIGHT_NUMBER}: ${delayMinutes} minutes`;

  const putResponse = await fetch(apiBase, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: commitMessage,
      content: contentBase64,
      branch: GITHUB_BRANCH,
      sha: fileData.sha,
    }),
  });

  if (!putResponse.ok) {
    const errorText = await putResponse.text();
    throw new Error(`Failed to update flight data: ${putResponse.status} ${errorText}`);
  }

  const result = await putResponse.json();
  const rawUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/${flightFilePath}`;

  console.log("✅ Flight delay updated successfully!");
  console.log("Commit:", result.commit.html_url);
  console.log("Flight JSON:", rawUrl);
  console.log("");
  console.log("You can now process payout using:");
  console.log(`  POLICY_ID=<policy_id> DELAY_MINUTES=${delayMinutes} npm run process-payout`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Failed to update flight delay");
    console.error(error);
    process.exit(1);
  });

