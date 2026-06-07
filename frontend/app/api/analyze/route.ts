import { NextRequest, NextResponse } from "next/server";
import {
  analyzeContractSummary,
  analyzeContractRisk,
  detectHiddenClauses,
} from "@/lib/ai-client";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    let contractText = "";
    let fileName = "Contract";
    let fileSize = 0;

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const body = await req.json();
      contractText = body.text || "";
      fileName = body.fileName || "Contract";
      fileSize = body.fileSize || contractText.length;
    } else {
      const formData = await req.formData();
      const file = formData.get("contract") as File | null;

      if (!file) {
        return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
      }

      fileName = file.name;
      fileSize = file.size;
      const fileBuffer = Buffer.from(await file.arrayBuffer());

      // Extract text from PDF
      try {
        // pdf-parse is in serverExternalPackages so we can require it directly
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const pdfParseModule = require("pdf-parse");
        // Handle both CJS default export and named export
        const pdfParse = pdfParseModule.default || pdfParseModule;
        const pdfData = await pdfParse(fileBuffer);
        contractText = pdfData.text;
      } catch (pdfError) {
        console.error("PDF parse error:", pdfError);
        // Fallback: try reading as plain text
        contractText = fileBuffer.toString("utf-8").replace(/[^\x20-\x7E\n\r\t]/g, " ");
      }
    }

    if (!contractText || contractText.trim().length < 50) {
      return NextResponse.json(
        { error: "Could not extract text from PDF. Please ensure the PDF contains selectable text." },
        { status: 422 }
      );
    }

    // Run all AI analyses in parallel
    const [summary, risk, hiddenClauses] = await Promise.all([
      analyzeContractSummary(contractText),
      analyzeContractRisk(contractText),
      detectHiddenClauses(contractText),
    ]);

    return NextResponse.json({
      success: true,
      fileName,
      fileSize,
      textLength: contractText.length,
      contractText: contractText.slice(0, 20000), // Send truncated for chat
      summary,
      risk,
      hiddenClauses,
    });
  } catch (error) {
    console.error("Analyze error:", error);
    const message = error instanceof Error ? error.message : "Analysis failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
