import { NextRequest, NextResponse } from "next/server";
import { ethers } from "ethers";
import { getOrCreateUser, updateUserNonce } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { address, signature } = await req.json();

    if (!address || !signature) {
      return NextResponse.json({ error: "Address and signature are required" }, { status: 400 });
    }

    const user = getOrCreateUser(address);
    const expectedMessage = `Sign-in to Contract Copilot: ${user.nonce}`;

    // Recover signer address using ethers
    const recoveredAddress = ethers.verifyMessage(expectedMessage, signature);

    if (recoveredAddress.toLowerCase() !== address.toLowerCase()) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    // Update nonce to prevent replay attacks
    updateUserNonce(address);

    // Set user session cookie (HttpOnly)
    const response = NextResponse.json({ success: true, address: user.address });
    response.cookies.set("user_address", user.address, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // 24 hours
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("Verify API error:", error);
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }
}
