import { NextRequest, NextResponse } from "next/server";
import { readDB, writeDB } from "@/lib/db";
import { ethers } from "ethers";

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
    const { signature } = await req.json();

    if (!signature) {
      return NextResponse.json({ error: "Signature is required" }, { status: 400 });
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
      return NextResponse.json({ error: "Forbidden: You are not a party in this contract" }, { status: 403 });
    }

    // Verify ECDSA signature
    const binaryHash = ethers.getBytes(doc.contractHash);
    const recoveredAddress = ethers.verifyMessage(binaryHash, signature);

    if (recoveredAddress.toLowerCase() !== lowerUser) {
      return NextResponse.json({ error: "Invalid signature verification" }, { status: 400 });
    }

    // Save signature
    doc.signatures[lowerUser] = signature;
    db.docs[docIdx] = doc;
    writeDB(db);

    return NextResponse.json({ success: true, contract: doc });
  } catch (error) {
    console.error("Sign contract API error:", error);
    return NextResponse.json({ error: "Signature storage failed" }, { status: 500 });
  }
}
