import Groq from "groq-sdk";
import { GoogleGenerativeAI } from "@google/generative-ai";

// Cache instances to reuse connections, but instantiate lazily to support environment variable updates
let cachedGroq: Groq | null = null;
let cachedGroqKey = "";
let cachedGenAI: GoogleGenerativeAI | null = null;
let cachedGenAIKey = "";

interface AIClientConfig {
  isGemini: boolean;
  groq: Groq | null;
  genAI: GoogleGenerativeAI | null;
  model: string;
}

function cleanEnvVal(val: string | undefined): string {
  if (!val) return "";
  // Strip inline comments starting with '#' and trim whitespace
  return val.split("#")[0].trim();
}

function getAIClient(): AIClientConfig {
  const AI_PROVIDER = cleanEnvVal(process.env.AI_PROVIDER).toLowerCase();

  // If AI_PROVIDER is set to gemini, or if it's empty but GEMINI_API_KEY is present
  const isGemini = AI_PROVIDER === "gemini" || (!AI_PROVIDER && !!process.env.GEMINI_API_KEY);

  if (isGemini) {
    const GEMINI_API_KEY = cleanEnvVal(process.env.GEMINI_API_KEY);
    const GEMINI_MODEL = cleanEnvVal(process.env.GEMINI_MODEL) || "gemini-2.5-flash";

    console.log(`[AI-Client] Active Provider: Gemini | Model: ${GEMINI_MODEL} | Key status: ${GEMINI_API_KEY ? "Loaded" : "Missing"}`);

    if (!GEMINI_API_KEY) {
      throw new Error("Gemini API key is missing. Please set GEMINI_API_KEY in your environment variables.");
    }
    if (!cachedGenAI || cachedGenAIKey !== GEMINI_API_KEY) {
      cachedGenAI = new GoogleGenerativeAI(GEMINI_API_KEY);
      cachedGenAIKey = GEMINI_API_KEY;
    }
    return {
      isGemini: true,
      groq: null,
      genAI: cachedGenAI,
      model: GEMINI_MODEL,
    };
  } else {
    const GROQ_API_KEY = cleanEnvVal(process.env.GROQ_API_KEY);
    const GROQ_MODEL = cleanEnvVal(process.env.GROQ_MODEL) || "llama-3.3-70b-versatile";

    console.log(`[AI-Client] Active Provider: Groq | Model: ${GROQ_MODEL} | Key status: ${GROQ_API_KEY ? "Loaded" : "Missing"}`);

    if (!GROQ_API_KEY) {
      throw new Error("Groq API key is missing. Please set GROQ_API_KEY in your environment variables.");
    }
    if (!cachedGroq || cachedGroqKey !== GROQ_API_KEY) {
      cachedGroq = new Groq({ apiKey: GROQ_API_KEY });
      cachedGroqKey = GROQ_API_KEY;
    }
    return {
      isGemini: false,
      groq: cachedGroq,
      genAI: null,
      model: GROQ_MODEL,
    };
  }
}

async function callAI(prompt: string): Promise<string> {
  const { isGemini, groq, genAI, model: targetModel } = getAIClient();

  if (isGemini) {
    const model = genAI!.getGenerativeModel({
      model: targetModel,
      systemInstruction:
        "You are an expert legal AI assistant that analyzes contracts. Always respond with valid JSON only — no markdown, no code fences, no explanation outside the JSON object.",
    });
    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    });
    return result.response.text() || "";
  } else {
    const completion = await groq!.chat.completions.create({
      messages: [
        {
          role: "system",
          content:
            "You are an expert legal AI assistant that analyzes contracts. Always respond with valid JSON only — no markdown, no code fences, no explanation outside the JSON object.",
        },
        { role: "user", content: prompt },
      ],
      model: targetModel,
      temperature: 0.2,
      max_tokens: 4096,
    });
    return completion.choices[0]?.message?.content || "";
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ContractParty {
  name: string;
  role: string;
}

export interface ContractSummaryData {
  contractType: string;
  oneLinerSummary: string;
  parties: ContractParty[];
  duration: string;
  startDate: string;
  endDate: string;
  terminationNotice: string;
  financialTerms: string;
  penalties: string;
  jurisdiction: string;
  governingLaw: string;
  keyDates: string[];
}

export interface RiskFactor {
  title: string;
  severity: "high" | "medium" | "low";
  category: string;
  description: string;
  clause: string;
}

export interface RiskAnalysisData {
  riskScore: number;
  riskLevel: "Critical" | "High" | "Medium" | "Low" | "Safe";
  summary: string;
  riskFactors: RiskFactor[];
}

export interface HiddenClause {
  type: string;
  title: string;
  severity: "high" | "medium" | "low";
  excerpt: string;
  explanation: string;
  recommendation: string;
  pageHint: string;
}

export interface HiddenClausesData {
  clauses: HiddenClause[];
  totalFound: number;
  criticalCount: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseJSON<T>(text: string, fallback: T): T {
  try {
    // Strip any accidental markdown fences
    const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return fallback;
    return JSON.parse(match[0]) as T;
  } catch {
    return fallback;
  }
}

// ─── Agents ──────────────────────────────────────────────────────────────────

export async function analyzeContractSummary(
  contractText: string
): Promise<ContractSummaryData> {
  const prompt = `Analyze this contract and extract key information. Return ONLY valid JSON.

CONTRACT:
${contractText.slice(0, 12000)}

Return this exact JSON structure:
{
  "contractType": "e.g. Employment Contract, NDA, Rental Agreement",
  "oneLinerSummary": "one sentence summary of the contract",
  "parties": [{"name": "Person/Company Name", "role": "their role e.g. Employer, Employee"}],
  "duration": "e.g. 2 years, 12 months, indefinite",
  "startDate": "date or Not specified",
  "endDate": "date or Not specified",
  "terminationNotice": "e.g. 30 days written notice",
  "financialTerms": "salary/payment details",
  "penalties": "penalty clauses or None mentioned",
  "jurisdiction": "country/state or Not specified",
  "governingLaw": "applicable law or Not specified",
  "keyDates": ["array of important dates or deadlines"]
}`;

  const text = await callAI(prompt);
  return parseJSON<ContractSummaryData>(text, {
    contractType: "Unknown Contract",
    oneLinerSummary: "Contract analysis complete.",
    parties: [],
    duration: "Not specified",
    startDate: "Not specified",
    endDate: "Not specified",
    terminationNotice: "Not specified",
    financialTerms: "Not specified",
    penalties: "None mentioned",
    jurisdiction: "Not specified",
    governingLaw: "Not specified",
    keyDates: [],
  });
}

export async function analyzeContractRisk(
  contractText: string
): Promise<RiskAnalysisData> {
  const prompt = `You are a legal risk analyst. Analyze this contract for risks. Return ONLY valid JSON.

CONTRACT:
${contractText.slice(0, 12000)}

Risk score: 0=perfectly safe, 100=extremely dangerous. Typical employment contracts: 40-65.

Return this exact JSON:
{
  "riskScore": 55,
  "riskLevel": "Medium",
  "summary": "2-3 sentence overview of overall risk",
  "riskFactors": [
    {
      "title": "Risk factor name",
      "severity": "high",
      "category": "Financial or Legal or Operational or IP or Privacy or Compliance",
      "description": "Clear plain-English explanation of this risk",
      "clause": "Brief quote or section reference from contract"
    }
  ]
}

Find at least 4-6 risk factors. riskLevel must be one of: Critical, High, Medium, Low, Safe.`;

  const text = await callAI(prompt);
  return parseJSON<RiskAnalysisData>(text, {
    riskScore: 50,
    riskLevel: "Medium",
    summary: "Risk analysis completed.",
    riskFactors: [],
  });
}

export async function detectHiddenClauses(
  contractText: string
): Promise<HiddenClausesData> {
  const prompt = `You are a legal expert finding hidden or dangerous clauses that non-lawyers miss. Return ONLY valid JSON.

CONTRACT:
${contractText.slice(0, 12000)}

Look for: auto-renewal, arbitration, IP ownership, data ownership, non-compete, non-solicitation, indemnification, limitation of liability, termination for convenience, penalty clauses, exclusivity, survival clauses.

Return this exact JSON:
{
  "totalFound": 5,
  "criticalCount": 2,
  "clauses": [
    {
      "type": "auto-renewal",
      "title": "Catchy short title for this clause",
      "severity": "high",
      "excerpt": "Brief quote from the contract (max 80 chars)",
      "explanation": "Plain English: what this means for you personally",
      "recommendation": "What you should do or negotiate",
      "pageHint": "Approximate location e.g. Section 7 or Near the end"
    }
  ]
}`;

  const text = await callAI(prompt);
  return parseJSON<HiddenClausesData>(text, {
    totalFound: 0,
    criticalCount: 0,
    clauses: [],
  });
}

export async function chatWithContract(
  contractText: string,
  userMessage: string,
  chatHistory: { role: string; content: string }[]
): Promise<string> {
  const { isGemini, groq, genAI, model: targetModel } = getAIClient();

  const systemPrompt = `You are Contract Copilot, an expert legal AI assistant. You have been given a contract to analyze.
Answer questions clearly in plain English. Reference specific clauses when relevant. Be direct and actionable.
Always end with a practical recommendation.
Note: This is AI analysis, not legal advice. Suggest consulting a lawyer for important decisions.

CONTRACT:
${contractText.slice(0, 10000)}`;

  if (isGemini) {
    const chatModel = genAI!.getGenerativeModel({
      model: targetModel,
      systemInstruction: systemPrompt,
    });

    const contents = [
      ...chatHistory.slice(-6).map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      })),
      { role: "user", parts: [{ text: userMessage }] },
    ];

    const result = await chatModel.generateContent({
      contents,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024,
      },
    });

    return result.response.text() || "I could not generate a response. Please try again.";
  } else {
    const messages: Groq.Chat.ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: systemPrompt,
      },
      ...chatHistory.slice(-6).map((m) => ({
        role: (m.role === "user" ? "user" : "assistant") as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: userMessage },
    ];

    const completion = await groq!.chat.completions.create({
      messages,
      model: targetModel,
      temperature: 0.3,
      max_tokens: 1024,
    });

    return completion.choices[0]?.message?.content || "I could not generate a response. Please try again.";
  }
}
