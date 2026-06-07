"use client";

import Link from "next/link";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { ethers } from "ethers";
import styles from "./page.module.css";
import analyzeStyles from "./analyze/analyze.module.css"; // Reuse progress styling

const features = [
  {
    icon: "📋",
    title: "Contract Summary",
    desc: "15-page contracts summarized in 30 seconds. Parties, duration, terms — all extracted instantly.",
    color: "#6366f1",
  },
  {
    icon: "⚠️",
    title: "Risk Analyzer",
    desc: "AI-powered risk score from 0–100. Know exactly how dangerous your contract is before you sign.",
    color: "#ef4444",
  },
  {
    icon: "🔍",
    title: "Hidden Clause Detector",
    desc: "Auto-renewal, arbitration, IP ownership — find the clauses lawyers charge ₹5000/hr to find.",
    color: "#f59e0b",
  },
  {
    icon: "💬",
    title: "Ask Anything",
    desc: "Chat with your contract. Ask 'Can I leave early?' and get an answer grounded in the actual document.",
    color: "#06b6d4",
  },
  {
    icon: "⛓️",
    title: "Monad Fingerprint",
    desc: "SHA-256 contract hash stored on Monad blockchain. Tamper-proof proof of existence, forever.",
    color: "#8b5cf6",
  },
  {
    icon: "🗣️",
    title: "Explain Like I'm 15",
    desc: 'Dense legal language converted to simple English. "The employee shall indemnify..." → plain English.',
    color: "#10b981",
  },
];

const contractTypes = [
  "Employment Contract",
  "NDA",
  "Rental Agreement",
  "Service Agreement",
  "Vendor Contract",
  "Freelance Agreement",
];

export default function HomePage() {
  const router = useRouter();
  const [typeIdx, setTypeIdx] = useState(0);
  const [displayText, setDisplayText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  // Authentication State
  const [userAddress, setUserAddress] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Dashboard Tab state
  const [activeTab, setActiveTab] = useState<"upload" | "my-contracts" | "pending" | "deploy">("my-contracts");
  const [contracts, setContracts] = useState<any[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(false);

  // Upload State
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStep, setUploadStep] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [contractName, setContractName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check login status on mount
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json();
        if (data.authenticated && data.address) {
          setUserAddress(data.address);
        }
      } catch (err) {
        console.error("Auth check failed:", err);
      } finally {
        setAuthChecking(false);
      }
    }
    checkAuth();
  }, []);

  // Fetch contracts when activeTab or userAddress changes
  useEffect(() => {
    if (!userAddress) return;
    if (activeTab === "upload") return;

    async function fetchContracts() {
      setLoadingContracts(true);
      try {
        const res = await fetch(`/api/contracts?tab=${activeTab}`);
        const data = await res.json();
        if (data.success) {
          setContracts(data.contracts);
        }
      } catch (err) {
        console.error("Failed to fetch contracts:", err);
      } finally {
        setLoadingContracts(false);
      }
    }
    fetchContracts();
  }, [activeTab, userAddress]);

  // Typewriter effect
  useEffect(() => {
    if (userAddress) return; // Skip typewriter on dashboard
    const current = contractTypes[typeIdx];
    let timeout: ReturnType<typeof setTimeout>;

    if (!isDeleting && displayText === current) {
      timeout = setTimeout(() => setIsDeleting(true), 1800);
    } else if (isDeleting && displayText === "") {
      setIsDeleting(false);
      setTypeIdx((i) => (i + 1) % contractTypes.length);
    } else {
      const speed = isDeleting ? 40 : 80;
      timeout = setTimeout(() => {
        setDisplayText((t) =>
          isDeleting ? t.slice(0, -1) : current.slice(0, t.length + 1)
        );
      }, speed);
    }

    return () => clearTimeout(timeout);
  }, [displayText, isDeleting, typeIdx, userAddress]);

  // SIWE Authentication flow
  const handleSIWE = async () => {
    if (typeof (window as any).ethereum === "undefined") {
      alert("Ethereum wallet not detected. Please install MetaMask or another EVM wallet.");
      return;
    }

    setIsLoggingIn(true);
    try {
      // 1. Request Wallet Access (forces MetaMask account selection modal)
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      try {
        await provider.send("wallet_requestPermissions", [{ eth_accounts: {} }]);
      } catch (permErr) {
        console.warn("wallet_requestPermissions rejected/unsupported, falling back:", permErr);
      }
      const accounts = await provider.send("eth_requestAccounts", []);
      const address = accounts[0];

      // 2. Fetch Nonce from API
      const nonceRes = await fetch(`/api/auth/nonce?address=${address}`);
      const nonceData = await nonceRes.json();
      if (!nonceRes.ok) throw new Error(nonceData.error);

      // 3. Sign the message
      const signer = await provider.getSigner();
      const message = `Sign-in to Contract Copilot: ${nonceData.nonce}`;
      const signature = await signer.signMessage(message);

      // 4. Verify on backend
      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, signature }),
      });
      const verifyData = await verifyRes.json();

      if (!verifyRes.ok) throw new Error(verifyData.error);

      setUserAddress(verifyData.address);
      setActiveTab("my-contracts");
    } catch (err: any) {
      console.error("Login failed:", err);
      alert(err.message || "Sign-In with Ethereum failed.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUserAddress(null);
      setContracts([]);
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  // Upload Logic
  const handleFile = useCallback((f: File) => {
    if (f.type !== "application/pdf" && !f.name.endsWith(".pdf")) {
      setUploadError("Please upload a PDF file.");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setUploadError("File too large. Max 20MB.");
      return;
    }
    setFile(f);
    const baseName = f.name.replace(/\.[^/.]+$/, "");
    setContractName(baseName);
    setUploadError(null);
  }, [setContractName]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  const runUpload = async () => {
    if (!file || !contractName.trim()) return;
    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(10);
    setUploadStep("📤 Uploading contract to IPFS...");

    try {
      const formData = new FormData();
      formData.append("contract", file);
      formData.append("contractName", contractName.trim());
      formData.append("contractType", "Employment Contract"); // default fallback

      const progressInterval = setInterval(() => {
        setUploadProgress((p) => Math.min(p + 5, 85));
      }, 300);

      const res = await fetch("/api/contracts", {
        method: "POST",
        body: formData,
      });

      clearInterval(progressInterval);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Upload failed");
      }

      setUploadProgress(100);
      setUploadStep("✅ Contract saved to workspace!");
      await new Promise((r) => setTimeout(r, 600));

      setFile(null);
      setContractName("");
      setActiveTab("my-contracts");
    } catch (err: any) {
      setUploadError(err.message || "Upload failed. Please try again.");
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
      setUploadStep("");
    }
  };

  if (authChecking) {
    return (
      <main className={styles.main}>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
          <div className="spinner spinner-lg" />
        </div>
      </main>
    );
  }

  return (
    <main className={styles.main}>
      {/* ─── Navbar ─── */}
      <nav className={styles.nav}>
        <div className={styles.navInner}>
          <div className={styles.logo}>
            <span className={styles.logoIcon}>⚖️</span>
            <span className={styles.logoText}>
              Contract <span className={styles.logoBrand}>Copilot</span>
            </span>
            <span className={styles.logoBadge}>AI</span>
          </div>

          <div className={styles.navLinks}>
            {!userAddress && <a href="#features" className={styles.navLink}>Features</a>}
            {!userAddress && <a href="#how-it-works" className={styles.navLink}>How It Works</a>}
            {userAddress && <span className={styles.navLink} style={{ color: "var(--text-muted)", cursor: "default" }}>🔗 {userAddress.slice(0, 6)}...{userAddress.slice(-4)}</span>}
          </div>

          {userAddress ? (
            <button className="btn btn-secondary" onClick={handleLogout}>
              Logout
            </button>
          ) : (
            <button className="btn btn-primary" onClick={handleSIWE} disabled={isLoggingIn}>
              {isLoggingIn ? "Signing In..." : "Connect Wallet"}
            </button>
          )}
        </div>
      </nav>

      {/* ─── Unauthenticated Landing Page ─── */}
      {!userAddress ? (
        <>
          <section className={styles.hero}>
            <div className={styles.heroBadge}>
              <span className={styles.heroBadgeDot} />
              Powered by Gemini AI + Monad Blockchain
            </div>
            <h1 className={styles.heroTitle}>
              Your AI-Powered
              <br />
              <span className="gradient-text">Legal Co-Pilot</span>
            </h1>
            <div className={styles.heroSubtitle}>
              Analyzing your{" "}
              <span className={styles.typewriter}>
                {displayText}
                <span className={styles.cursor}>|</span>
              </span>
            </div>
            <p className={styles.heroDesc}>
              Sign in with your Ethereum wallet. Securely upload contracts to IPFS, request signatures from multiple parties, track sign-offs, and register final agreements on Monad.
            </p>
            <div className={styles.heroCTA}>
              <button className="btn btn-primary" style={{ fontSize: "1.1rem", padding: "14px 36px" }} onClick={handleSIWE} disabled={isLoggingIn}>
                {isLoggingIn ? "Signing in..." : "⚡ Enter App via SIWE"}
              </button>
              <a href="#features" className="btn btn-secondary" style={{ fontSize: "1.1rem", padding: "14px 36px" }}>
                Explore Features
              </a>
            </div>
            <div className={styles.heroStats}>
              <div className={styles.stat}>
                <span className={styles.statNum}>IPFS</span>
                <span className={styles.statLabel}>Storage</span>
              </div>
              <div className={styles.statDivider} />
              <div className={styles.stat}>
                <span className={styles.statNum}>Multi-Sig</span>
                <span className={styles.statLabel}>Workflows</span>
              </div>
              <div className={styles.statDivider} />
              <div className={styles.stat}>
                <span className={styles.statNum}>Monad</span>
                <span className={styles.statLabel}>Finality</span>
              </div>
            </div>
          </section>

          <section id="features" className={styles.section}>
            <div className={styles.sectionLabel}>Workspace Capabilities</div>
            <h2 className={styles.sectionTitle}>
              Sign, Share, and Verify.
              <br />
              <span className="gradient-text">Immutably Secure.</span>
            </h2>
            <div className={styles.featuresGrid}>
              {features.map((f, i) => (
                <div key={i} className={`glass-card ${styles.featureCard}`}>
                  <div className={styles.featureIcon} style={{ background: `${f.color}20`, border: `1px solid ${f.color}40` }}>
                    {f.icon}
                  </div>
                  <h3 className={styles.featureTitle}>{f.title}</h3>
                  <p className={styles.featureDesc}>{f.desc}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        /* ─── Authenticated Workspace Dashboard ─── */
        <section className={styles.dashboard}>
          <div className={styles.dashboardInner}>
            {/* Sidebar Navigation */}
            <aside className={`glass-card ${styles.sidebar}`}>
              <button
                className={`${styles.sidebarItem} ${activeTab === "my-contracts" ? styles.sidebarItemActive : ""}`}
                onClick={() => setActiveTab("my-contracts")}
              >
                📋 My Contracts
              </button>
              <button
                className={`${styles.sidebarItem} ${activeTab === "pending" ? styles.sidebarItemActive : ""}`}
                onClick={() => setActiveTab("pending")}
              >
                ⏳ Pending Signatures
              </button>
              <button
                className={`${styles.sidebarItem} ${activeTab === "deploy" ? styles.sidebarItemActive : ""}`}
                onClick={() => setActiveTab("deploy")}
              >
                🚀 Ready to Deploy
              </button>
              <div className={styles.sidebarDivider} />
              <button
                className={`${styles.sidebarItem} ${activeTab === "upload" ? styles.sidebarItemActive : ""}`}
                onClick={() => setActiveTab("upload")}
              >
                📤 Upload Contract
              </button>
            </aside>

            {/* Dashboard Workspace Tab Panels */}
            <div className={styles.tabContent}>
              {/* UPLOAD PANEL */}
              {activeTab === "upload" && (
                <div className="animate-fade-in" style={{ maxWidth: "600px" }}>
                  <h2 style={{ marginBottom: "16px" }}>Upload Contract</h2>
                  <p style={{ color: "var(--text-secondary)", marginBottom: "32px", fontSize: "0.9rem" }}>
                    Documents are automatically parsed for text and uploaded to IPFS. You will become the creator and first party in the multi-signature registry list.
                  </p>

                  <div
                    className={`${analyzeStyles.dropZone} ${isDragging ? analyzeStyles.dragging : ""} ${file ? analyzeStyles.hasFile : ""}`}
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => !file && fileInputRef.current?.click()}
                    style={{ padding: "60px 24px", marginBottom: "24px" }}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                      style={{ display: "none" }}
                    />

                    {!file ? (
                      <div className={analyzeStyles.dropContent}>
                        <div className={analyzeStyles.dropIcon}>📤</div>
                        <div className={analyzeStyles.dropTitle}>Select PDF Contract</div>
                        <div className={analyzeStyles.dropSubtitle}>or drag and drop it here</div>
                      </div>
                    ) : (
                      <div className={analyzeStyles.filePreview}>
                        <div className={analyzeStyles.fileIcon}>📄</div>
                        <div className={analyzeStyles.fileInfo}>
                          <div className={analyzeStyles.fileName}>{file.name}</div>
                          <div className={analyzeStyles.fileSize}>{(file.size / 1024).toFixed(1)} KB · PDF</div>
                        </div>
                        <button
                          className={analyzeStyles.fileRemove}
                          onClick={(e) => { e.stopPropagation(); setFile(null); setContractName(""); }}
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>

                  {file && (
                    <div style={{ marginBottom: "24px" }}>
                      <label style={{ display: "block", marginBottom: "8px", fontWeight: 600, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                        Contract Name <span style={{ color: "#ef4444" }}>*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Acme NDA, Office Lease, Consultant Contract..."
                        value={contractName}
                        onChange={(e) => setContractName(e.target.value)}
                        disabled={isUploading}
                        style={{
                          width: "100%",
                          padding: "12px 16px",
                          borderRadius: "8px",
                          border: "1px solid var(--border)",
                          background: "rgba(255, 255, 255, 0.03)",
                          color: "#fff",
                          outline: "none",
                          fontSize: "0.95rem"
                        }}
                        required
                      />
                    </div>
                  )}

                  {uploadError && <div className={analyzeStyles.errorBox} style={{ marginBottom: "24px" }}>⚠️ {uploadError}</div>}

                  {isUploading && (
                    <div className={`glass-card ${analyzeStyles.progressCard}`} style={{ marginBottom: "24px" }}>
                      <div className={analyzeStyles.progressHeader}>
                        <div className={analyzeStyles.progressStep}>{uploadStep}</div>
                        <div className={analyzeStyles.progressPct}>{uploadProgress}%</div>
                      </div>
                      <div className={analyzeStyles.progressBar}>
                        <div className={analyzeStyles.progressFill} style={{ width: `${uploadProgress}%` }} />
                      </div>
                    </div>
                  )}

                  {file && !isUploading && (
                    <button 
                      className="btn btn-primary" 
                      style={{ width: "100%" }} 
                      onClick={runUpload}
                      disabled={!contractName.trim()}
                    >
                      🚀 Upload & Extract Hash
                    </button>
                  )}
                </div>
              )}

              {/* CONTRACT LISTING PANELS */}
              {activeTab !== "upload" && (
                <div className="animate-fade-in">
                  <h2 style={{ marginBottom: "24px" }}>
                    {activeTab === "my-contracts" && "My Contract Vault"}
                    {activeTab === "pending" && "Pending Your Signature"}
                    {activeTab === "deploy" && "Ready for Monad Blockchain"}
                  </h2>

                  {loadingContracts ? (
                    <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
                      <div className="spinner" />
                    </div>
                  ) : contracts.length === 0 ? (
                    <div className={styles.emptyState}>
                      <div className={styles.emptyStateIcon}>
                        {activeTab === "my-contracts" && "📁"}
                        {activeTab === "pending" && "✍️"}
                        {activeTab === "deploy" && "⛓️"}
                      </div>
                      <div className={styles.emptyStateTitle}>
                        {activeTab === "my-contracts" && "No contracts in vault"}
                        {activeTab === "pending" && "No documents pending signature"}
                        {activeTab === "deploy" && "No documents ready to push to blockchain"}
                      </div>
                      <p style={{ fontSize: "0.85rem" }}>
                        {activeTab === "my-contracts" && "Upload a PDF contract to begin your multi-party workspace."}
                        {activeTab === "pending" && "Contracts sent to you by other addresses will appear here."}
                        {activeTab === "deploy" && "Contracts will appear here once signed by >= 2 parties."}
                      </p>
                      {activeTab === "my-contracts" && (
                        <button className="btn btn-primary" style={{ marginTop: "20px" }} onClick={() => setActiveTab("upload")}>
                          + Upload Document
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className={styles.contractsGrid}>
                      {contracts.map((c, i) => (
                        <div
                          key={c.ipfsHash}
                          className={`glass-card ${styles.contractCard}`}
                          onClick={() => router.push(`/analyze?id=${c.ipfsHash}&from=${activeTab}`)}
                        >
                          <div className={styles.contractCardTitle}>{c.name}</div>
                          <div className={styles.contractCardHash}>CID: {c.ipfsHash.slice(0, 12)}...{c.ipfsHash.slice(-8)}</div>
                          <div className={styles.contractCardMeta}>
                            <span>👥 {c.parties.length} Party{c.parties.length !== 1 ? "ies" : ""}</span>
                            <span className={styles.contractCardStatus}>
                              {c.pushedOnChain ? (
                                <span style={{ color: "#10b981" }}>⛓️ On Chain</span>
                              ) : Object.keys(c.signatures).length >= 2 ? (
                                <span style={{ color: "#8b5cf6" }}>🗳️ Ready ({Object.keys(c.signatures).length})</span>
                              ) : (
                                <span style={{ color: "#f59e0b" }}>✍️ Draft ({Object.keys(c.signatures).length}/{c.parties.length})</span>
                              )}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ─── Footer ─── */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.logo}>
            <span className={styles.logoIcon}>⚖️</span>
            <span className={styles.logoText}>
              Contract <span className={styles.logoBrand}>Copilot</span>
            </span>
            <span className={styles.logoBadge}>AI</span>
          </div>
          <p className={styles.footerNote}>
            Built for Monad Blitz Bangalore Hackathon · AI analysis is not legal advice
          </p>
        </div>
      </footer>
    </main>
  );
}
