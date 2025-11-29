/**
 * Quick script to manually update a PNR with policy information
 */

import { readFileSync } from "fs";
import { join } from "path";

// Load .env file
try {
  const envPath = join(process.cwd(), ".env");
  const envFile = readFileSync(envPath, "utf-8");
  envFile.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const match = trimmed.match(/^([^=:#]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        const value = match[2].trim();
        const unquoted = value.replace(/^["']|["']$/g, "");
        process.env[key] = unquoted;
      }
    }
  });
} catch (error) {
  console.warn("⚠️  .env file not found");
}

const GITHUB_REPO = process.env.GITHUB_FLIGHT_REPO || "alienx5499/zyura-monad-flight-metadata";
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

if (!GITHUB_TOKEN) {
  throw new Error("GITHUB_TOKEN not set");
}

// Configuration
const FLIGHT_NUMBER = "AM708";
const PNR = "2N28RW";
const POLICY_ID = 414219; // The remaining policy
const POLICYHOLDER = "0xaCCAA3Db43F67330055f7C636C2d7080626a98ef";
const NFT_METADATA_URL = `https://raw.githubusercontent.com/alienx5499/zyura-monad-nft-metadata/main/metadata/${POLICYHOLDER}/${POLICY_ID}/policy.json`;

async function updatePnr() {
  console.log(`🔄 Updating PNR ${PNR} for flight ${FLIGHT_NUMBER}...\n`);

  // Fetch current flight data
  const flightUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/flights/${FLIGHT_NUMBER}/flight.json?ref=${GITHUB_BRANCH}`;
  const checkRes = await fetch(flightUrl, {
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
    },
    cache: "no-store",
  });

  if (!checkRes.ok) {
    throw new Error(`Failed to fetch flight data: ${checkRes.status}`);
  }

  const file = await checkRes.json();
  const existingSha = file.sha;
  const content = Buffer.from(file.content, file.encoding || "base64").toString("utf8");
  const flightData = JSON.parse(content);

  // Find and update the PNR
  const pnrIndex = flightData.pnrs.findIndex((p: any) => p.pnr === PNR);
  if (pnrIndex === -1) {
    throw new Error(`PNR ${PNR} not found in flight data`);
  }

  // Update the PNR
  flightData.pnrs[pnrIndex] = {
    ...flightData.pnrs[pnrIndex],
    policyId: POLICY_ID,
    policyholder: POLICYHOLDER,
    wallet: POLICYHOLDER,
    nft_metadata_url: NFT_METADATA_URL,
    updated_at: Math.floor(Date.now() / 1000),
  };

  flightData.updated_at = Math.floor(Date.now() / 1000);

  // Upload updated data
  const contentBase64 = Buffer.from(JSON.stringify(flightData, null, 2), "utf8").toString("base64");
  const uploadUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/flights/${FLIGHT_NUMBER}/flight.json`;
  const body = {
    message: `Update PNR ${PNR} with policy ${POLICY_ID}`,
    content: contentBase64,
    branch: GITHUB_BRANCH,
    sha: existingSha,
  };

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!putRes.ok) {
    const error = await putRes.text();
    throw new Error(`Failed to update: ${putRes.status} ${error}`);
  }

  console.log(`✅ Successfully updated PNR ${PNR}`);
  console.log(`   Policy ID: ${POLICY_ID}`);
  console.log(`   Policyholder: ${POLICYHOLDER}`);
  console.log(`   NFT Metadata: ${NFT_METADATA_URL}`);
  console.log(`\n✨ Done!`);
}

updatePnr().catch((error) => {
  console.error("❌ Error:", error.message);
  process.exit(1);
});

