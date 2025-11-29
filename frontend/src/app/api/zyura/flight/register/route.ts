import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { CONTRACT_ADDRESSES, ZYURA_ABI, getContractAddresses } from "@/lib/contracts";

const FLIGHT_REPO = process.env.GITHUB_FLIGHT_REPO || "alienx5499/zyura-monad-flight-metadata";
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";

type Passenger = {
  fullName: string;
  dateOfBirth?: string;
  documentId?: string;
  seat?: string;
  email?: string;
  phone?: string;
};

type PnrRecord = {
  pnr: string;
  policyId?: number | "NA";
  policyholder?: string | "NA";
  wallet?: string | "NA";
  passenger: Passenger;
  nft_metadata_url?: string | "NA";
  notes?: string;
  created_at: number;
  updated_at: number;
};

type FlightRecord = {
  flight_number: string;
  date: string; // YYYY-MM-DD
  scheduled_departure_unix?: number;
  actual_departure_unix?: number;
  origin?: string;
  destination?: string;
  status?: "scheduled" | "departed" | "landed" | "cancelled" | "unknown";
  delay_minutes?: number;
  pnrs: PnrRecord[];
  created_at: number;
  updated_at: number;
};

type RegisterBody = {
  flight_number: string;
  date: string; // YYYY-MM-DD
  departure_unix?: number;
  actual_departure_unix?: number;
  origin?: string;
  destination?: string;
  status?: "scheduled" | "departed" | "landed" | "cancelled" | "unknown";
  delay_minutes?: number;
  policyId?: number;
  pnr?: string;
  passenger?: Passenger;
  wallet?: string;
  nft_metadata_url?: string;
  notes?: string;
};

async function upsertGithubJson(filePath: string, data: any, message: string) {
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  if (!GITHUB_TOKEN) throw new Error("GITHUB_TOKEN not set");

  const fullPath = filePath;
  const checkUrl = `https://api.github.com/repos/${FLIGHT_REPO}/contents/${fullPath}?ref=${GITHUB_BRANCH}`;
  let existingSha: string | null = null;
  let existingJson: any = null;

  const checkRes = await fetch(checkUrl, {
    headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: "application/vnd.github.v3+json" },
    cache: "no-store",
  });
  if (checkRes.ok) {
    const file = await checkRes.json();
    existingSha = file.sha;
    try {
      const content = Buffer.from(file.content, file.encoding || "base64").toString("utf8");
      existingJson = JSON.parse(content);
    } catch {}
  }

  // Merge: keep existing fields, update with new data
  // Special handling for pnrs array - merge by PNR
  const merged = existingJson
    ? {
        ...existingJson,
        ...data,
        // Merge pnrs array: if data has pnrs, merge them by PNR
        pnrs: data.pnrs
          ? (() => {
              const existingPnrs = existingJson.pnrs || [];
              const newPnrs = data.pnrs || [];
              const pnrMap = new Map<string, PnrRecord>();
              
              // Add existing PNRs
              existingPnrs.forEach((p: PnrRecord) => {
                pnrMap.set(p.pnr, p);
              });
              
              // Add/update new PNRs - merge intelligently: only update policy fields if provided
              newPnrs.forEach((p: PnrRecord) => {
                const existing = pnrMap.get(p.pnr);
                const merged: PnrRecord = existing
                  ? {
                      ...existing,
                      ...p,
                      // Update policy fields: if new value is provided (not undefined), use it
                      // This allows replacing "NA" with actual values when policy is purchased
                      policyId: p.policyId !== undefined ? p.policyId : existing.policyId,
                      // For policyholder, wallet, nft_metadata_url: 
                      // - If new value is provided and is not empty/"NA", use it (replaces "NA")
                      // - If new value is "NA" or empty, keep existing value
                      // - If new value is undefined, keep existing value
                      policyholder: (p.policyholder !== undefined && p.policyholder !== "" && p.policyholder !== "NA")
                        ? p.policyholder
                        : existing.policyholder,
                      wallet: (p.wallet !== undefined && p.wallet !== "" && p.wallet !== "NA")
                        ? p.wallet
                        : existing.wallet,
                      nft_metadata_url: (p.nft_metadata_url !== undefined && p.nft_metadata_url !== "" && p.nft_metadata_url !== "NA")
                        ? p.nft_metadata_url
                        : existing.nft_metadata_url,
                      // Always update passenger and other fields if provided
                      passenger: p.passenger || existing.passenger,
                      notes: p.notes !== undefined ? p.notes : existing.notes,
                      updated_at: Math.floor(Date.now() / 1000),
                    }
                  : {
                      ...p,
                      // Set to "NA" if not provided
                      policyId: p.policyId !== undefined ? p.policyId : "NA",
                      policyholder: p.policyholder !== undefined && p.policyholder !== "" ? p.policyholder : "NA",
                      wallet: p.wallet !== undefined && p.wallet !== "" ? p.wallet : "NA",
                      nft_metadata_url: p.nft_metadata_url !== undefined && p.nft_metadata_url !== "" ? p.nft_metadata_url : "NA",
                      updated_at: Math.floor(Date.now() / 1000),
                    };
                pnrMap.set(p.pnr, merged);
              });
              
              return Array.from(pnrMap.values());
            })()
          : existingJson.pnrs || [],
        updated_at: Math.floor(Date.now() / 1000),
      }
    : {
        ...data,
        pnrs: data.pnrs || [],
        created_at: Math.floor(Date.now() / 1000),
        updated_at: Math.floor(Date.now() / 1000),
      };

  const contentBase64 = Buffer.from(JSON.stringify(merged, null, 2), "utf8").toString("base64");
  const uploadUrl = `https://api.github.com/repos/${FLIGHT_REPO}/contents/${fullPath}`;
  const body: any = { message, content: contentBase64, branch: GITHUB_BRANCH };
  if (existingSha) body.sha = existingSha;

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: "application/vnd.github.v3+json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!putRes.ok) {
    const err = await putRes.text();
    throw new Error(`GitHub upload failed: ${putRes.status} ${err}`);
  }
  const rawUrl = `https://raw.githubusercontent.com/${FLIGHT_REPO}/${GITHUB_BRANCH}/${fullPath}`;
  return { url: rawUrl };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RegisterBody;
    if (!body?.flight_number || !body?.date) {
      return NextResponse.json({ error: "flight_number and date are required" }, { status: 400 });
    }

    console.log("[flight/register] Received request:", {
      flight_number: body.flight_number,
      pnr: body.pnr,
      policyId: body.policyId,
      wallet: body.wallet,
      has_passenger: !!body.passenger,
      has_nft_metadata_url: !!body.nft_metadata_url,
    });

    // Fetch policy details from-chain if policyId provided
    let policyholder: string | undefined;
    let coverageAmount: number | undefined;
    let premiumPaid: number | undefined;

    if (body.policyId !== undefined && body.policyId !== null) {
      try {
        const addresses = getContractAddresses();
        const publicClient = createPublicClient({
          transport: http(process.env.NEXT_PUBLIC_MONAD_TESTNET_RPC_URL || "https://testnet-rpc.monad.xyz"),
        });

        const policy = await publicClient.readContract({
          address: addresses.ZYURA as `0x${string}`,
          abi: ZYURA_ABI,
          functionName: "getPolicy",
          args: [BigInt(body.policyId)],
        });

        if (policy) {
          policyholder = policy.policyholder as string;
          coverageAmount = Number(policy.coverageAmount?.toString() || "0");
          premiumPaid = Number(policy.premiumPaid?.toString() || "0");
          console.log("[flight/register] Fetched policy from chain:", {
            policyId: body.policyId,
            policyholder,
            coverageAmount,
            premiumPaid,
          });
        }
      } catch (err) {
        console.error("[flight/register] Failed to fetch policy from-chain:", err);
      }
    }

    // Create/update flight record: flights/{FLIGHT}/flight.json
    const flightFilePath = `flights/${body.flight_number}/flight.json`;
    
    // Build flight data
    const flightUpdate: Partial<FlightRecord> = {
      flight_number: body.flight_number,
      date: body.date,
      scheduled_departure_unix: body.departure_unix,
      actual_departure_unix: body.actual_departure_unix,
      origin: body.origin,
      destination: body.destination,
      status: body.status || "scheduled",
      delay_minutes: body.delay_minutes,
    };

    // If PNR provided, add/update it in pnrs array
    if (body.pnr && body.passenger) {
      if (body.pnr.length !== 6) {
        return NextResponse.json({ error: "PNR must be exactly 6 characters" }, { status: 400 });
      }
      
      const pnrData: PnrRecord = {
        pnr: body.pnr.toUpperCase(),
        // Use provided policyId (even if 0) or "NA" if not provided
        policyId: body.policyId !== undefined && body.policyId !== null ? body.policyId : "NA",
        // Use fetched policyholder from chain, or provided wallet, or "NA"
        policyholder: policyholder || body.wallet || "NA",
        // Use provided wallet or "NA"
        wallet: body.wallet || "NA",
        passenger: body.passenger,
        // Use provided nft_metadata_url or "NA"
        nft_metadata_url: body.nft_metadata_url || "NA",
        notes: body.notes,
        created_at: Math.floor(Date.now() / 1000),
        updated_at: Math.floor(Date.now() / 1000),
      };

      console.log("[flight/register] PNR data to merge:", {
        pnr: pnrData.pnr,
        policyId: pnrData.policyId,
        policyholder: pnrData.policyholder,
        wallet: pnrData.wallet,
        nft_metadata_url: pnrData.nft_metadata_url,
      });

      flightUpdate.pnrs = [pnrData];
    }

    const res = await upsertGithubJson(flightFilePath, flightUpdate, 
      body.pnr 
        ? `Add/update PNR ${body.pnr} for flight ${body.flight_number}${body.policyId !== undefined ? ` (Policy ID: ${body.policyId})` : ""}`
        : `Update flight ${body.flight_number}`
    );
    
    console.log("[flight/register] Successfully updated flight metadata:", res.url);
    
    return NextResponse.json({ ok: true, ...res });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "failed" }, { status: 500 });
  }
}

