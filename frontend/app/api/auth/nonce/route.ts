import { NextRequest, NextResponse } from "next/server";
import { getOrCreateUser } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const address = req.nextUrl.searchParams.get("address");
    if (!address) {
      return NextResponse.json({ error: "Address parameter is required" }, { status: 400 });
    }

    const user = getOrCreateUser(address);
    return NextResponse.json({ nonce: user.nonce });
  } catch (error) {
    console.error("Nonce API error:", error);
    return NextResponse.json({ error: "Failed to generate nonce" }, { status: 500 });
  }
}
