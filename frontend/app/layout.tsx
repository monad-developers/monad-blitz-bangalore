import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Contract Copilot AI — Smart Contract Analyzer",
  description:
    "Upload any contract and get instant AI-powered analysis: risk scoring, hidden clause detection, plain-English summaries, and blockchain fingerprinting on Monad.",
  keywords: ["contract analysis", "AI lawyer", "risk analyzer", "legal AI", "Monad blockchain"],
  authors: [{ name: "Contract Copilot AI" }],
  openGraph: {
    title: "Contract Copilot AI",
    description: "ChatGPT + Lawyer + Risk Analyst + Contract Verifier",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="bg-grid" />
        <div className="bg-orb bg-orb-1" />
        <div className="bg-orb bg-orb-2" />
        <div className="bg-orb bg-orb-3" />
        {children}
      </body>
    </html>
  );
}
