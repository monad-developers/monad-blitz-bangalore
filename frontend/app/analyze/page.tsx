"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ethers } from "ethers";
import styles from "./analyze.module.css";

// Monad Testnet Configuration
const MONAD_TESTNET = {
  chainId: 10143,
  name: "Monad Testnet",
  rpcUrl: "https://testnet-rpc.monad.xyz",
  explorerUrl: "https://testnet.monadexplorer.com",
};

// ABI for Contract Registry
const CONTRACT_REGISTRY_ABI = [
  "function registerContract(bytes32 hash, tuple(address party, bytes signature)[] partySigs, string ipfsHash) external",
  "function verify(bytes32 hash) external view returns (uint256 timestamp, address[] memory parties, string memory ipfsHash)",
  "event ContractRegistered(bytes32 indexed hash, string ipfsHash)"
];

// Address of the deployed Contract Registry
const CONTRACT_REGISTRY_ADDRESS =
  process.env.NEXT_PUBLIC_MONAD_CONTRACT_ADDRESS || "0x80BDCd1cC21eF0e41De1d830e9F2FF0b8E168cCD"; // fallback mock/default address

interface ContractDoc {
  ipfsHash: string;
  name: string;
  contractHash: string;
  uploadedBy: string;
  uploadedAt: string;
  parties: string[];
  signatures: { [address: string]: string };
  pushedOnChain: boolean;
  txHash?: string;
  text: string;
}

interface AnalysisResult {
  fileName: string;
  fileSize: number;
  contractText: string;
  summary: {
    contractType: string;
    oneLinerSummary: string;
    parties: { name: string; role: string }[];
    duration: string;
    startDate: string;
    endDate: string;
    terminationNotice: string;
    financialTerms: string;
    penalties: string;
    jurisdiction: string;
    governingLaw: string;
    keyDates: string[];
  };
  risk: {
    riskScore: number;
    riskLevel: string;
    summary: string;
    riskFactors: {
      title: string;
      severity: "high" | "medium" | "low";
      category: string;
      description: string;
      clause: string;
    }[];
  };
  hiddenClauses: {
    totalFound: number;
    criticalCount: number;
    clauses: {
      type: string;
      title: string;
      severity: "high" | "medium" | "low";
      excerpt: string;
      explanation: string;
      recommendation: string;
      pageHint: string;
    }[];
  };
}

interface ChatMessage {
  role: "user" | "ai";
  content: string;
  timestamp: Date;
}

function RiskGauge({ score, level }: { score: number; level: string }) {
  const color =
    score >= 80 ? "#dc2626" : score >= 60 ? "#ef4444" : score >= 40 ? "#f59e0b" : score >= 20 ? "#84cc16" : "#10b981";

  const circumference = 2 * Math.PI * 54;
  const offset = circumference - (score / 100) * circumference;

  return (
    <div className={styles.gauge}>
      <svg viewBox="0 0 120 120" className={styles.gaugeSvg}>
        <circle cx="60" cy="60" r="54" className={styles.gaugeTrack} />
        <circle
          cx="60" cy="60" r="54"
          className={styles.gaugeProgress}
          style={{
            stroke: color,
            strokeDasharray: circumference,
            strokeDashoffset: offset,
            filter: `drop-shadow(0 0 8px ${color}80)`,
          }}
        />
      </svg>
      <div className={styles.gaugeCenter}>
        <div className={styles.gaugeScore} style={{ color }}>{score}</div>
        <div className={styles.gaugeLabel}>/ 100</div>
        <div className={styles.gaugeLevel} style={{ color }}>{level}</div>
      </div>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: "high" | "medium" | "low" }) {
  const map = {
    high: { label: "High Risk", cls: "badge-high", icon: "🔴" },
    medium: { label: "Medium Risk", cls: "badge-medium", icon: "🟡" },
    low: { label: "Low Risk", cls: "badge-low", icon: "🟢" },
  };
  const { label, cls, icon } = map[severity];
  return (
    <span className={`badge ${cls}`}>
      {icon} {label}
    </span>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense fallback={
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
        <div className="spinner spinner-lg" />
      </div>
    }>
      <AnalyzePageContent />
    </Suspense>
  );
}

function AnalyzePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const contractId = searchParams.get("id");
  const fromTab = searchParams.get("from") || "my-contracts";

  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [contract, setContract] = useState<ContractDoc | null>(null);
  const [loadingContract, setLoadingContract] = useState(true);

  // AI analysis state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStep, setAnalysisStep] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"summary" | "risk" | "clauses" | "chat" | "blockchain">("summary");

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Share party state
  const [shareAddress, setShareAddress] = useState("");
  const [isSharing, setIsSharing] = useState(false);

  // Signing & deployment state
  const [isSigning, setIsSigning] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [expandedClause, setExpandedClause] = useState<number | null>(null);

  // Check user session and fetch contract details
  useEffect(() => {
    async function init() {
      try {
        const userRes = await fetch("/api/auth/me");
        const userData = await userRes.json();
        if (userData.authenticated && userData.address) {
          setCurrentUser(userData.address.toLowerCase());
        }

        if (contractId) {
          const docRes = await fetch(`/api/contracts/${contractId}`);
          const docData = await docRes.json();
          if (docRes.ok && docData.success) {
            setContract(docData.contract);
          } else {
            setError(docData.error || "Failed to load contract");
          }
        } else {
          setError("No contract identifier specified.");
        }
      } catch (err) {
        console.error("Initialization failed:", err);
        setError("Failed to load contract details.");
      } finally {
        setLoadingContract(false);
      }
    }
    init();
  }, [contractId]);


  const runAnalysis = async () => {
    if (!contract) return;
    setIsAnalyzing(true);
    setError(null);
    setAnalysisProgress(10);
    setAnalysisStep("📄 Reading contract file...");

    try {
      await new Promise((r) => setTimeout(r, 400));
      setAnalysisProgress(30);
      setAnalysisStep("🤖 Running Summary Agent...");

      await new Promise((r) => setTimeout(r, 400));
      setAnalysisProgress(50);
      setAnalysisStep("⚠️ Running Risk Analysis Agent...");

      const progressInterval = setInterval(() => {
        setAnalysisProgress((p) => Math.min(p + 3, 85));
      }, 400);

      setAnalysisStep("🔍 Detecting Hidden Clauses...");

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: contract.text,
          fileName: contract.name,
          fileSize: contract.text.length,
        }),
      });

      clearInterval(progressInterval);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Analysis failed");
      }

      setAnalysisProgress(95);
      setAnalysisStep("✅ Analysis complete!");
      await new Promise((r) => setTimeout(r, 500));

      setResult(data);
      setAnalysisProgress(100);
      setActiveTab("summary");
    } catch (err: any) {
      setError(err.message || "AI Analysis failed.");
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress(0);
      setAnalysisStep("");
    }
  };

  const handleSign = async () => {
    if (!contract || !currentUser) return;
    if (typeof (window as any).ethereum === "undefined") {
      alert("Please connect MetaMask or another Ethereum wallet.");
      return;
    }

    setIsSigning(true);
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);
      
      if (accounts[0].toLowerCase() !== currentUser) {
        throw new Error(`Please switch to address ${currentUser} in MetaMask to sign.`);
      }

      const signer = await provider.getSigner();
      const binaryHash = ethers.getBytes(contract.contractHash);
      const signature = await signer.signMessage(binaryHash);

      const res = await fetch(`/api/contracts/${contract.ipfsHash}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.error);

      setContract(data.contract);
      alert("Contract signed successfully!");
    } catch (err: any) {
      console.error("Signing failed:", err);
      alert(err.message || "Signing failed.");
    } finally {
      setIsSigning(false);
    }
  };

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contract || !shareAddress.trim()) return;

    // Address regex
    const evmRegex = /^0x[a-fA-F0-9]{40}$/;
    if (!evmRegex.test(shareAddress.trim())) {
      alert("Invalid EVM wallet address format.");
      return;
    }

    setIsSharing(true);
    try {
      const res = await fetch(`/api/contracts/${contract.ipfsHash}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partyAddress: shareAddress.trim() }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.error);

      setContract(data.contract);
      setShareAddress("");
      alert("Contract shared successfully!");
    } catch (err: any) {
      alert(err.message || "Failed to share contract.");
    } finally {
      setIsSharing(false);
    }
  };

  const handleDeploy = async () => {
    if (!contract) return;
    if (typeof (window as any).ethereum === "undefined") {
      alert("Please install MetaMask to deploy transactions on Monad.");
      return;
    }

    setIsDeploying(true);
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();

      // Check current network chain ID
      const network = await provider.getNetwork();
      if (Number(network.chainId) !== MONAD_TESTNET.chainId) {
        // Request network switch
        try {
          await provider.send("wallet_switchEthereumChain", [
            { chainId: "0x" + MONAD_TESTNET.chainId.toString(16) },
          ]);
        } catch (switchError: any) {
          // If network doesn't exist in MetaMask, add it
          if (switchError.code === 4902) {
            await provider.send("wallet_addEthereumChain", [
              {
                chainId: "0x" + MONAD_TESTNET.chainId.toString(16),
                chainName: MONAD_TESTNET.name,
                rpcUrls: [MONAD_TESTNET.rpcUrl],
                nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
                blockExplorerUrls: [MONAD_TESTNET.explorerUrl],
              },
            ]);
          } else {
            throw switchError;
          }
        }
      }

      const registry = new ethers.Contract(
        CONTRACT_REGISTRY_ADDRESS,
        CONTRACT_REGISTRY_ABI,
        signer
      );

      // Construct partySigs array of tuples
      const partySigs = Object.entries(contract.signatures).map(([party, signature]) => ({
        party,
        signature,
      }));

      // Send register transaction to Monad Testnet contract
      const tx = await registry.registerContract(
        contract.contractHash,
        partySigs,
        contract.ipfsHash
      );

      const receipt = await tx.wait();

      // Store transaction hash on backend
      const res = await fetch(`/api/contracts/${contract.ipfsHash}/deploy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: receipt.hash }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.error);

      setContract(data.contract);
      alert("Contract registered successfully on Monad Blockchain!");
    } catch (err: any) {
      console.error("Deployment failed:", err);
      alert(err.message || "Transaction failed.");
    } finally {
      setIsDeploying(false);
    }
  };

  const sendChatMessage = async () => {
    if (!chatInput.trim() || !contract || isChatLoading) return;

    const userMsg: ChatMessage = { role: "user", content: chatInput, timestamp: new Date() };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setIsChatLoading(true);

    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: chatInput,
          contractText: contract.text,
          chatHistory: chatMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const aiMsg: ChatMessage = { role: "ai", content: data.response, timestamp: new Date() };
      setChatMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const errMsg: ChatMessage = {
        role: "ai",
        content: "Sorry, I encountered an error answering this question.",
        timestamp: new Date(),
      };
      setChatMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsChatLoading(false);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  };

  const suggestedQuestions = [
    "Can I terminate this agreement early?",
    "Who owns the intellectual property?",
    "What are my main liabilities?",
    "Explain this contract like I'm 15",
    "What should I negotiate?",
  ];

  if (loadingContract) {
    return (
      <div className={styles.page}>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
          <div className="spinner spinner-lg" />
        </div>
      </div>
    );
  }

  if (error || !contract) {
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <Link href="/" className={styles.logo}>
              <span>⚖️</span>
              <span className={styles.logoText}>
                Contract <span className={styles.logoBrand}>Copilot</span>
              </span>
            </Link>
          </div>
        </header>
        <div className={styles.content} style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "100px 24px" }}>
          <h2 style={{ marginBottom: "16px" }}>⚠️ Load Error</h2>
          <p style={{ color: "var(--text-secondary)", marginBottom: "32px" }}>{error || "Contract not found."}</p>
          <Link href="/" className="btn btn-primary">Go to Dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {/* ─── Top Bar ─── */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.logo}>
            <span>⚖️</span>
            <span className={styles.logoText}>
              Contract <span className={styles.logoBrand}>Copilot</span>
            </span>
            <span className={styles.logoBadge}>AI</span>
          </Link>

          <div className={styles.headerFile}>
            <span className={styles.headerFileIcon}>📄</span>
            <span className={styles.headerFileName}>{contract.name}</span>
            {contract.pushedOnChain && (
              <span className={styles.headerMonad}>
                ⛓️ On-chain (Confirmed)
              </span>
            )}
          </div>

          <Link href="/" className="btn btn-secondary">
            ← Vault Dashboard
          </Link>
        </div>
      </header>

      <div className={styles.content}>
        {/* Loading / Processing View */}
        {isAnalyzing && (
          <div className={styles.uploadView}>
            <div className={`glass-card ${styles.progressCard}`} style={{ maxWidth: "600px", margin: "100px auto" }}>
              <div className={styles.progressHeader}>
                <div className={styles.progressStep}>{analysisStep}</div>
                <div className={styles.progressPct}>{analysisProgress}%</div>
              </div>
              <div className={styles.progressBar}>
                <div className={styles.progressFill} style={{ width: `${analysisProgress}%` }} />
              </div>
            </div>
          </div>
        )}

        {/* Minimal Contract Details & AI Trigger View */}
        {!result && !isAnalyzing && contract && (
          <div className="animate-fade-in" style={{ maxWidth: "1000px", margin: "0 auto" }}>
            <div className={styles.detailsContainer}>
              {/* Left Column: Core contract overview & AI call to action */}
              <div className={styles.detailsMain}>
                <div className={`glass-card ${styles.detailsCard}`}>
                  <h2 className={styles.detailsCardTitle}>📄 Document Metadata</h2>
                  <p className={styles.detailsCardDesc}>
                    This contract has been securely uploaded to IPFS. You can view minimal metadata and sign-off signatures below, or run the AI analysis to explore the full terms.
                  </p>

                  <div className={styles.infoRows}>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Document Name</span>
                      <span className={styles.infoValue} style={{ fontWeight: 600, color: "#fff" }}>{contract.name}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Upload Date</span>
                      <span className={styles.infoValue}>{new Date(contract.uploadedAt).toLocaleString()}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Uploaded By (Creator)</span>
                      <span className={styles.infoValue} style={{ fontFamily: "monospace", fontSize: "0.82rem" }}>
                        {contract.uploadedBy}
                      </span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>SHA-256 Hash</span>
                      <span className={styles.infoValue} style={{ fontFamily: "monospace", fontSize: "0.82rem", wordBreak: "break-all" }}>
                        {contract.contractHash}
                      </span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>IPFS CID Hash</span>
                      <span className={styles.infoValue} style={{ fontFamily: "monospace", fontSize: "0.82rem", wordBreak: "break-all" }}>
                        {contract.ipfsHash}
                      </span>
                    </div>
                  </div>
                </div>

                {/* AI Analysis CTA Box */}
                <div className={styles.analyseCTA}>
                  <div style={{ fontSize: "2.5rem" }}>🤖</div>
                  <h3 className={styles.analyseCTATitle}>AI Legal Analysis</h3>
                  <p className={styles.analyseCTADesc}>
                    Run our specialized Gemini AI models to analyze this contract. This will extract key legal terms, generate an interactive summary, calculate a risk rating, discover hidden pitfalls, and open a co-pilot chat directly trained on the contract.
                  </p>
                  <button className={styles.analyseCTAButton} onClick={runAnalysis}>
                    ⚡ Run AI Analysis
                  </button>
                </div>
              </div>

              {/* Right Column: Contextual actions depending on which page we came from */}
              <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                {/* Vault Parties & Sign-offs (Always visible to track status) */}
                <div className="glass-card" style={{ padding: "28px" }}>
                  <h3 style={{ marginBottom: "20px" }}>Vault Parties & Sign-offs</h3>
                  <div className={styles.infoRows}>
                    {contract.parties.map((party) => {
                      const isSigned = !!contract.signatures[party.toLowerCase()];
                      return (
                        <div key={party} className={styles.infoRow} style={{ padding: "12px 0", borderBottom: "1px solid var(--border-glass)" }}>
                          <span style={{ fontFamily: "monospace", fontSize: "0.85rem" }}>
                            {party.slice(0, 10)}...{party.slice(-8)}
                            {party.toLowerCase() === contract.uploadedBy.toLowerCase() && " (Creator)"}
                          </span>
                          <span style={{ fontWeight: 600, color: isSigned ? "#10b981" : "#f59e0b" }}>
                            {isSigned ? "✓ Signed" : "⏳ Pending"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Conditional Action 1: Sign document & Invite party (If from my-contracts or pending or default upload) */}
                {(fromTab === "my-contracts" || fromTab === "pending" || fromTab === "upload") && (
                  <>
                    {currentUser && contract.parties.some(p => p.toLowerCase() === currentUser) && (
                      <div className="glass-card" style={{ padding: "28px" }}>
                        <h3 style={{ marginBottom: "16px" }}>Your Signature Action</h3>
                        {contract.signatures[currentUser] ? (
                          <div style={{ color: "#10b981", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}>
                            <span>✓ You have signed this contract</span>
                          </div>
                        ) : (
                          <button className="btn btn-primary" style={{ width: "100%" }} onClick={handleSign} disabled={isSigning}>
                            {isSigning ? "Signing..." : "✍️ Sign Contract via Wallet"}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="glass-card" style={{ padding: "28px" }}>
                      <h3 style={{ marginBottom: "16px" }}>Add Party / Send Document</h3>
                      <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "20px" }}>
                        Input another party's wallet address to invite them to sign.
                      </p>
                      <form onSubmit={handleShare} style={{ display: "flex", gap: "12px" }}>
                        <input
                          className="input"
                          placeholder="0x..."
                          value={shareAddress}
                          onChange={(e) => setShareAddress(e.target.value)}
                          disabled={isSharing}
                          style={{ flex: 1 }}
                        />
                        <button className="btn btn-secondary" type="submit" disabled={isSharing || !shareAddress.trim()}>
                          {isSharing ? "Adding..." : "Add"}
                        </button>
                      </form>
                    </div>
                  </>
                )}

                {/* Conditional Action 2: Push to Monad Blockchain (If from ready-to-deploy tab) */}
                {fromTab === "deploy" && (
                  <div className="glass-card" style={{ padding: "28px" }}>
                    <h3 style={{ marginBottom: "16px" }}>Register on Monad Blockchain</h3>
                    {contract.pushedOnChain ? (
                      <div>
                        <div style={{ color: "#10b981", fontWeight: 600, marginBottom: "12px" }}>✓ Immutably registered on Monad Testnet!</div>
                        <div className={styles.infoRows}>
                          <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Transaction Hash</span>
                            <a
                              href={`${MONAD_TESTNET.explorerUrl}/tx/${contract.txHash}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mono"
                              style={{ color: "var(--primary-light)", fontSize: "0.78rem" }}
                            >
                              {contract.txHash?.slice(0, 12)}...{contract.txHash?.slice(-8)}
                            </a>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "20px" }}>
                          Requires at least **2 signatures** to register. Currently has **{Object.keys(contract.signatures).length}**.
                        </p>
                        <button
                          className="btn btn-primary"
                          style={{ width: "100%" }}
                          disabled={Object.keys(contract.signatures).length < 2 || isDeploying}
                          onClick={handleDeploy}
                        >
                          {isDeploying ? "Registering on chain..." : "🚀 Push to Monad Blockchain"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Results / Analysis View */}
        {result && !isAnalyzing && (
          <div className={styles.resultsView}>
            {/* Risk Score Banner */}
            <div className={`glass-card ${styles.riskBanner}`}>
              <RiskGauge score={result.risk.riskScore} level={result.risk.riskLevel} />
              <div className={styles.riskBannerInfo}>
                <div className={styles.riskBannerType}>{result.summary.contractType}</div>
                <div className={styles.riskBannerSummary}>{result.summary.oneLinerSummary}</div>
                <div className={styles.riskBannerMeta}>
                  <span>📅 {result.summary.duration}</span>
                  <span>👥 {contract.parties.length} Party{contract.parties.length !== 1 ? "ies" : ""}</span>
                  <span>✍️ {Object.keys(contract.signatures).length} Signed</span>
                </div>
              </div>
              <div className={styles.riskBannerRight}>
                <div className={styles.riskBannerRisk}>
                  <div className={styles.riskBannerRiskLabel}>Risk Summary</div>
                  <p className={styles.riskBannerRiskText}>{result.risk.summary}</p>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className={styles.tabs}>
              {[
                { id: "summary", label: "📋 Summary", count: null },
                { id: "risk", label: "⚠️ Risk", count: result.risk.riskFactors.length },
                { id: "clauses", label: "🔍 Hidden Clauses", count: result.hiddenClauses.totalFound },
                { id: "chat", label: "💬 Ask Anything", count: null },
                { id: "blockchain", label: "⛓️ Multig-Sig & Monad", count: null },
              ].map((tab) => (
                <button
                  key={tab.id}
                  className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ""}`}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                >
                  {tab.label}
                  {tab.count !== null && (
                    <span className={styles.tabCount}>{tab.count}</span>
                  )}
                </button>
              ))}
            </div>

            {/* Tab Panels */}
            <div className={styles.tabContent}>
              {/* SUMMARY TAB */}
              {activeTab === "summary" && (
                <div className={`${styles.tabPanel} animate-fade-in`}>
                  <div className={styles.summaryGrid}>
                    <div className={`glass-card ${styles.summaryCard}`}>
                      <div className={styles.summaryCardTitle}>👥 Parties Involved</div>
                      <div className={styles.partiesList}>
                        {result.summary.parties.map((p, i) => (
                          <div key={i} className={styles.party}>
                            <div className={styles.partyAvatar}>{p.name[0]?.toUpperCase() || "?"}</div>
                            <div>
                              <div className={styles.partyName}>{p.name}</div>
                              <div className={styles.partyRole}>{p.role}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={`glass-card ${styles.summaryCard}`}>
                      <div className={styles.summaryCardTitle}>📅 Duration & Dates</div>
                      <div className={styles.infoRows}>
                        <div className={styles.infoRow}>
                          <span className={styles.infoLabel}>Duration</span>
                          <span className={styles.infoValue}>{result.summary.duration}</span>
                        </div>
                        <div className={styles.infoRow}>
                          <span className={styles.infoLabel}>Start Date</span>
                          <span className={styles.infoValue}>{result.summary.startDate}</span>
                        </div>
                        <div className={styles.infoRow}>
                          <span className={styles.infoLabel}>Notice Period</span>
                          <span className={styles.infoValue}>{result.summary.terminationNotice}</span>
                        </div>
                      </div>
                    </div>

                    <div className={`glass-card ${styles.summaryCard}`}>
                      <div className={styles.summaryCardTitle}>💰 Financial Terms</div>
                      <div className={styles.infoRows}>
                        <div className={styles.infoRow}>
                          <span className={styles.infoLabel}>Payment Terms</span>
                          <span className={styles.infoValue}>{result.summary.financialTerms}</span>
                        </div>
                        <div className={styles.infoRow}>
                          <span className={styles.infoLabel}>Penalties</span>
                          <span className={styles.infoValue}>{result.summary.penalties}</span>
                        </div>
                      </div>
                    </div>

                    <div className={`glass-card ${styles.summaryCard}`}>
                      <div className={styles.summaryCardTitle}>⚖️ Legal Framework</div>
                      <div className={styles.infoRows}>
                        <div className={styles.infoRow}>
                          <span className={styles.infoLabel}>Jurisdiction</span>
                          <span className={styles.infoValue}>{result.summary.jurisdiction}</span>
                        </div>
                        <div className={styles.infoRow}>
                          <span className={styles.infoLabel}>Governing Law</span>
                          <span className={styles.infoValue}>{result.summary.governingLaw}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* RISK TAB */}
              {activeTab === "risk" && (
                <div className={`${styles.tabPanel} animate-fade-in`}>
                  <div className={styles.riskHeader}>
                    <div className={styles.riskGaugeLarge}>
                      <RiskGauge score={result.risk.riskScore} level={result.risk.riskLevel} />
                    </div>
                    <div className={styles.riskSummaryBox}>
                      <div className={styles.riskSummaryTitle}>Risk Overview</div>
                      <p className={styles.riskSummaryText}>{result.risk.summary}</p>
                    </div>
                  </div>

                  <div className={styles.riskFactors}>
                    {result.risk.riskFactors.map((f, i) => (
                      <div key={i} className={`glass-card ${styles.riskFactor}`}>
                        <div className={styles.riskFactorHeader}>
                          <div className={styles.riskFactorLeft}>
                            <SeverityBadge severity={f.severity} />
                            <span className={styles.riskFactorCategory}>{f.category}</span>
                          </div>
                          <h3 className={styles.riskFactorTitle}>{f.title}</h3>
                        </div>
                        <p className={styles.riskFactorDesc}>{f.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* HIDDEN CLAUSES TAB */}
              {activeTab === "clauses" && (
                <div className={`${styles.tabPanel} animate-fade-in`}>
                  <div className={styles.clausesHeader}>
                    <h2>{result.hiddenClauses.totalFound} Hidden Clauses Detected</h2>
                  </div>
                  <div className={styles.clausesList}>
                    {result.hiddenClauses.clauses.map((c, i) => (
                      <div
                        key={i}
                        className={`glass-card ${styles.clause} ${expandedClause === i ? styles.clauseExpanded : ""}`}
                        onClick={() => setExpandedClause(expandedClause === i ? null : i)}
                      >
                        <div className={styles.clauseHeader}>
                          <div className={styles.clauseLeft}>
                            <SeverityBadge severity={c.severity} />
                            <span className={styles.clauseType}>{c.type}</span>
                          </div>
                          <h3 className={styles.clauseTitle}>{c.title}</h3>
                          <span className={styles.clauseChevron}>{expandedClause === i ? "▲" : "▼"}</span>
                        </div>
                        {expandedClause === i && (
                          <div className={styles.clauseBody}>
                            <p><strong>Contract Quote:</strong> "{c.excerpt}"</p>
                            <p><strong>Explanation:</strong> {c.explanation}</p>
                            <p><strong>Recommendation:</strong> {c.recommendation}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* CHAT TAB */}
              {activeTab === "chat" && (
                <div className={`${styles.tabPanel} ${styles.chatPanel} animate-fade-in`}>
                  <div className={styles.chatContainer}>
                    <div className={styles.chatMessages}>
                      {chatMessages.length === 0 && (
                        <div className={styles.chatEmpty}>
                          <div className={styles.chatEmptyIcon}>💬</div>
                          <div className={styles.chatEmptyTitle}>Ask AI Anything About This Contract</div>
                          <div className={styles.suggestedQuestions}>
                            {suggestedQuestions.map((q, i) => (
                              <button key={i} className={styles.suggestedQuestion} onClick={() => setChatInput(q)}>
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {chatMessages.map((msg, i) => (
                        <div key={i} className={`${styles.chatMsg} ${msg.role === "user" ? styles.chatMsgUser : styles.chatMsgAi}`}>
                          <div className={styles.chatMsgAvatar}>{msg.role === "user" ? "👤" : "⚖️"}</div>
                          <div className={styles.chatMsgContent}>
                            <div className={styles.chatMsgText}>{msg.content}</div>
                          </div>
                        </div>
                      ))}

                      {isChatLoading && (
                        <div className={`${styles.chatMsg} ${styles.chatMsgAi}`}>
                          <div className={styles.chatMsgAvatar}>⚖️</div>
                          <div className={styles.chatTyping}><span /><span /><span /></div>
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>

                    <div className={styles.chatInputArea}>
                      <input
                        className={`input ${styles.chatInput}`}
                        placeholder="Ask your co-pilot..."
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && sendChatMessage()}
                        disabled={isChatLoading}
                      />
                      <button className="btn btn-primary" onClick={sendChatMessage} disabled={isChatLoading || !chatInput.trim()}>
                        Send
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MULTI-SIG & BLOCKCHAIN TAB */}
              {activeTab === "blockchain" && (
                <div className={`${styles.tabPanel} animate-fade-in`}>
                  <div className={styles.blockchainView}>
                    <div className={styles.blockchainHeader} style={{ textAlign: "left", marginBottom: "32px" }}>
                      <h2>Multi-Signature Workspace & Blockchain Push</h2>
                      <p style={{ color: "var(--text-secondary)" }}>
                        Coordinate signatures with other parties. Once 2 or more parties have signed, register the final legal document securely on Monad.
                      </p>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "40px", alignItems: "start" }}>
                      {/* Left: Signature status list */}
                      <div className="glass-card" style={{ padding: "28px" }}>
                        <h3 style={{ marginBottom: "20px" }}>Vault Parties & Sign-offs</h3>
                        <div className={styles.infoRows}>
                          {contract.parties.map((party) => {
                            const isSigned = !!contract.signatures[party.toLowerCase()];
                            return (
                              <div key={party} className={styles.infoRow} style={{ padding: "12px 0", borderBottom: "1px solid var(--border-glass)" }}>
                                <span style={{ fontFamily: "monospace", fontSize: "0.85rem" }}>
                                  {party.slice(0, 10)}...{party.slice(-8)}
                                  {party.toLowerCase() === contract.uploadedBy.toLowerCase() && " (Creator)"}
                                </span>
                                <span style={{ fontWeight: 600, color: isSigned ? "#10b981" : "#f59e0b" }}>
                                  {isSigned ? "✓ Signed" : "⏳ Pending"}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {/* Sign actions */}
                        {currentUser && contract.parties.some(p => p.toLowerCase() === currentUser) && (
                          <div style={{ marginTop: "24px" }}>
                            {contract.signatures[currentUser] ? (
                              <div style={{ color: "#10b981", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}>
                                <span>✓ You have signed this contract</span>
                              </div>
                            ) : (
                              <button className="btn btn-primary" style={{ width: "100%" }} onClick={handleSign} disabled={isSigning}>
                                {isSigning ? "Signing..." : "✍️ Sign Contract via Wallet"}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Right: Share / Add Party & Blockchain Push */}
                      <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                        {/* Share */}
                        <div className="glass-card" style={{ padding: "28px" }}>
                          <h3 style={{ marginBottom: "16px" }}>Add Party / Send Document</h3>
                          <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "20px" }}>
                            Input another party's wallet address to invite them to sign.
                          </p>
                          <form onSubmit={handleShare} style={{ display: "flex", gap: "12px" }}>
                            <input
                              className="input"
                              placeholder="0x..."
                              value={shareAddress}
                              onChange={(e) => setShareAddress(e.target.value)}
                              disabled={isSharing}
                              style={{ flex: 1 }}
                            />
                            <button className="btn btn-secondary" type="submit" disabled={isSharing || !shareAddress.trim()}>
                              {isSharing ? "Adding..." : "Add"}
                            </button>
                          </form>
                        </div>

                        {/* Monad Chain Push */}
                        <div className="glass-card" style={{ padding: "28px" }}>
                          <h3 style={{ marginBottom: "16px" }}>Register on Monad Blockchain</h3>
                          {contract.pushedOnChain ? (
                            <div>
                              <div style={{ color: "#10b981", fontWeight: 600, marginBottom: "12px" }}>✓ Immutably registered on Monad Testnet!</div>
                              <div className={styles.infoRows}>
                                <div className={styles.infoRow}>
                                  <span className={styles.infoLabel}>Transaction Hash</span>
                                  <a
                                    href={`${MONAD_TESTNET.explorerUrl}/tx/${contract.txHash}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mono"
                                    style={{ color: "var(--primary-light)", fontSize: "0.78rem" }}
                                  >
                                    {contract.txHash?.slice(0, 12)}...{contract.txHash?.slice(-8)}
                                  </a>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "20px" }}>
                                Requires at least **2 signatures** to register. Currently has **{Object.keys(contract.signatures).length}**.
                              </p>
                              <button
                                className="btn btn-primary"
                                style={{ width: "100%" }}
                                disabled={Object.keys(contract.signatures).length < 2 || isDeploying}
                                onClick={handleDeploy}
                              >
                                {isDeploying ? "Registering on chain..." : "🚀 Push to Monad Blockchain"}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
