import { NextRequest, NextResponse } from "next/server";
import { chatWithContract } from "@/lib/ai-client";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, contractText, chatHistory = [] } = body;

    if (!message || !contractText) {
      return NextResponse.json(
        { error: "Message and contract text are required" },
        { status: 400 }
      );
    }

    const response = await chatWithContract(contractText, message, chatHistory);

    return NextResponse.json({ response });
  } catch (error) {
    console.error("Chat error:", error);
    const message = error instanceof Error ? error.message : "Chat failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
