import { NextRequest, NextResponse } from "next/server";
import { readDB, writeDB } from "@/lib/db";

export const runtime = "nodejs";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const userAddress = req.cookies.get("user_address")?.value;
    if (!userAddress) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { txHash } = await req.json();

    if (!txHash) {
      return NextResponse.json({ error: "Transaction hash is required" }, { status: 400 });
    }

    const db = readDB();
    const docIdx = db.docs.findIndex((d) => d.ipfsHash === id);

    if (docIdx === -1) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const doc = db.docs[docIdx];
    const lowerUser = userAddress.toLowerCase();

    // Check if user is a party in the contract
    if (!doc.parties.some((p) => p.toLowerCase() === lowerUser)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Update deployment details
    doc.pushedOnChain = true;
    doc.txHash = txHash;
    
    db.docs[docIdx] = doc;
    writeDB(db);

    return NextResponse.json({ success: true, contract: doc });
  } catch (error) {
    console.error("Deploy contract API error:", error);
    return NextResponse.json({ error: "Failed to save deployment transaction" }, { status: 500 });
  }
}
