import { NextRequest, NextResponse } from "next/server";
import { storeHashOnMonad, computeContractHash } from "@/lib/monad";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("contract") as File | null;
    const contractType = (formData.get("contractType") as string) || "Unknown";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const contractHash = computeContractHash(fileBuffer);

    const metadata = JSON.stringify({
      fileName: file.name,
      contractType,
      size: file.size,
      uploadedAt: new Date().toISOString(),
    });

    const result = await storeHashOnMonad(contractHash, metadata, fileBuffer);
    const { success: _s, ...resultData } = result;

    return NextResponse.json({
      success: result.success,
      ...resultData,
    });
  } catch (error) {
    console.error("Monad error:", error);
    const message = error instanceof Error ? error.message : "Monad transaction failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get("hash");
  if (!hash) {
    return NextResponse.json({ error: "Hash required" }, { status: 400 });
  }

  // For demo: return verification info
  return NextResponse.json({
    hash,
    verified: true,
    network: "Monad Testnet",
    explorerUrl: `https://testnet.monadexplorer.com/search?q=${hash}`,
  });
}
