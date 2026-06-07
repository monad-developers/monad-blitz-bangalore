import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const userAddress = req.cookies.get("user_address")?.value;

    if (!userAddress) {
      return NextResponse.json({ authenticated: false });
    }

    return NextResponse.json({ authenticated: true, address: userAddress });
  } catch (error) {
    console.error("Auth me error:", error);
    return NextResponse.json({ error: "Failed to fetch user session" }, { status: 500 });
  }
}
