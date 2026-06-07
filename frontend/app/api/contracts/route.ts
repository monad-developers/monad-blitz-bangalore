import { NextRequest, NextResponse } from "next/server";
import { readDB, writeDB, ContractDoc } from "@/lib/db";
import crypto from "crypto";

export const runtime = "nodejs";
export const maxDuration = 60;

// GET: Fetch contracts based on filters
export async function GET(req: NextRequest) {
  try {
    const userAddress = req.cookies.get("user_address")?.value;
    if (!userAddress) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const lowerAddress = userAddress.toLowerCase();
    const tab = req.nextUrl.searchParams.get("tab") || "my-contracts";
    const db = readDB();

    let filtered = db.docs;

    if (tab === "my-contracts") {
      // Docs uploaded directly by the user
      filtered = filtered.filter((doc) => doc.uploadedBy.toLowerCase() === lowerAddress);
    } else if (tab === "pending") {
      // Docs sent to the user (user is a party, did not upload it, and has not signed yet)
      filtered = filtered.filter(
        (doc) =>
          doc.uploadedBy.toLowerCase() !== lowerAddress &&
          doc.parties.some((p) => p.toLowerCase() === lowerAddress) &&
          !doc.signatures[lowerAddress]
      );
    } else if (tab === "ready-to-deploy" || tab === "deploy") {
      // Docs involving the user (creator or party), signatures >= 2, and not yet pushed on chain
      filtered = filtered.filter(
        (doc) =>
          (doc.uploadedBy.toLowerCase() === lowerAddress ||
            doc.parties.some((p) => p.toLowerCase() === lowerAddress)) &&
          Object.keys(doc.signatures).length >= 2 &&
          !doc.pushedOnChain
      );
    } else {
      // Fallback
      filtered = filtered.filter(
        (doc) =>
          doc.uploadedBy.toLowerCase() === lowerAddress ||
          doc.parties.some((p) => p.toLowerCase() === lowerAddress)
      );
    }

    // Sort by uploadedAt descending
    filtered.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

    return NextResponse.json({ success: true, contracts: filtered });
  } catch (error) {
    console.error("GET contracts error:", error);
    return NextResponse.json({ error: "Failed to fetch contracts" }, { status: 500 });
  }
}

// POST: Upload a new contract
export async function POST(req: NextRequest) {
  try {
    const userAddress = req.cookies.get("user_address")?.value;
    if (!userAddress) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const lowerAddress = userAddress.toLowerCase();
    const formData = await req.formData();
    const file = formData.get("contract") as File | null;
    const contractType = (formData.get("contractType") as string) || "NDA";
    const contractName = (formData.get("contractName") as string) || (file ? file.name : "Untitled Contract");

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());

    // Extract text from PDF
    let contractText = "";
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { PDFParse } = require("pdf-parse");
      const parser = new PDFParse({ data: fileBuffer });
      const pdfData = await parser.getText();
      contractText = pdfData.text;
    } catch (pdfError) {
      console.error("PDF parse error:", pdfError);
      // Fallback to text string
      contractText = fileBuffer.toString("utf-8").replace(/[^\x20-\x7E\n\r\t]/g, " ");
    }

    if (!contractText || contractText.trim().length < 50) {
      return NextResponse.json(
        { error: "Could not extract text from PDF. Make sure it contains text." },
        { status: 422 }
      );
    }

    // Generate SHA-256 fingerprint
    const contractHash = "0x" + crypto.createHash("sha256").update(fileBuffer).digest("hex");

    // Generate simulated IPFS CID (based on the SHA-256 hash to keep it unique)
    const mockCid = "Qm" + crypto.createHash("md5").update(contractHash).digest("hex") + "ipfshash";

    const db = readDB();

    // Check if contract already exists in DB
    const existing = db.docs.find((d) => d.contractHash === contractHash);
    if (existing) {
      return NextResponse.json({
        success: true,
        alreadyExists: true,
        contract: existing,
      });
    }

    const newDoc: ContractDoc = {
      ipfsHash: mockCid,
      name: contractName,
      contractHash,
      uploadedBy: lowerAddress,
      uploadedAt: new Date().toISOString(),
      parties: [lowerAddress], // Creator is the first party
      signatures: {}, // Starts with no signatures (needs to sign explicitly)
      pushedOnChain: false,
      text: contractText,
    };

    db.docs.push(newDoc);
    writeDB(db);

    return NextResponse.json({
      success: true,
      contract: newDoc,
    });
  } catch (error) {
    console.error("POST contracts error:", error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
