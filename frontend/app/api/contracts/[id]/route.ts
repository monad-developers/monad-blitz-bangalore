import { NextRequest, NextResponse } from "next/server";
import { readDB, writeDB } from "@/lib/db";

export const runtime = "nodejs";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET: Retrieve contract details
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const userAddress = req.cookies.get("user_address")?.value;
    if (!userAddress) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const db = readDB();
    const doc = db.docs.find((d) => d.ipfsHash === id);

    if (!doc) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    // Check if user is authorized to view this contract
    const lowerUser = userAddress.toLowerCase();
    const isCreator = doc.uploadedBy.toLowerCase() === lowerUser;
    const isParty = doc.parties.some((p) => p.toLowerCase() === lowerUser);

    if (!isCreator && !isParty) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ success: true, contract: doc });
  } catch (error) {
    console.error("GET contract by ID error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PUT: Add a party (share contract)
export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const userAddress = req.cookies.get("user_address")?.value;
    if (!userAddress) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { partyAddress } = await req.json();

    // Regex check for EVM address
    const evmRegex = /^0x[a-fA-F0-9]{40}$/;
    if (!partyAddress || !evmRegex.test(partyAddress)) {
      return NextResponse.json({ error: "Invalid EVM address format" }, { status: 400 });
    }

    const db = readDB();
    const docIdx = db.docs.findIndex((d) => d.ipfsHash === id);

    if (docIdx === -1) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const doc = db.docs[docIdx];
    const lowerUser = userAddress.toLowerCase();
    const isCreator = doc.uploadedBy.toLowerCase() === lowerUser;
    const isParty = doc.parties.some((p) => p.toLowerCase() === lowerUser);

    if (!isCreator && !isParty) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const targetParty = partyAddress.toLowerCase();

    // Check if party is already added
    if (doc.parties.some((p) => p.toLowerCase() === targetParty)) {
      return NextResponse.json({ success: true, contract: doc, message: "Party already added" });
    }

    // Add to parties list
    doc.parties.push(targetParty);
    db.docs[docIdx] = doc;
    writeDB(db);

    return NextResponse.json({ success: true, contract: doc });
  } catch (error) {
    console.error("PUT contract party error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
