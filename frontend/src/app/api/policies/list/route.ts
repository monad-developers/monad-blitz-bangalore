import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http } from "viem";

const GITHUB_REPO = process.env.GITHUB_REPO || "alienx5499/zyura-monad-nft-metadata";
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "main";
const ZYURA_CONTRACT = process.env.NEXT_PUBLIC_ZYURA_CONTRACT_ADDRESS || "";

// Monad testnet chain config
const monadChain = {
  id: parseInt(process.env.NEXT_PUBLIC_MONAD_TESTNET_CHAIN_ID || "10143"),
  name: "Monad Testnet",
  nativeCurrency: {
    decimals: 18,
    name: "Monad",
    symbol: "MON",
  },
  rpcUrls: {
    default: {
      http: [process.env.NEXT_PUBLIC_MONAD_TESTNET_RPC_URL || "https://testnet-rpc.monad.xyz"],
    },
  },
} as const;

interface GitHubFile {
  name: string;
  path: string;
  type: 'file' | 'dir';
  sha?: string;
}

interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
}

async function listGitHubDirectory(path: string): Promise<{ files: GitHubFile[]; rateLimit: RateLimitInfo | null }> {
  const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${path}?ref=${GITHUB_BRANCH}`;
  
  // Get GitHub PAT from environment variables
  const githubToken = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT;
  
  try {
    const headers: HeadersInit = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'ZYURA-App',
    };
    
    // Add Authorization header if token is available
    if (githubToken) {
      headers.Authorization = `token ${githubToken}`;
    }
    
    const response = await fetch(apiUrl, {
      headers,
      // Cache for 1 minute to reduce API calls
      next: { revalidate: 60 },
    });
    
    // Extract rate limit info from headers
    const rateLimit: RateLimitInfo | null = {
      limit: parseInt(response.headers.get('x-ratelimit-limit') || '0', 10),
      remaining: parseInt(response.headers.get('x-ratelimit-remaining') || '0', 10),
      reset: parseInt(response.headers.get('x-ratelimit-reset') || '0', 10),
    };
    
    // Log rate limit info with auth status
    const authStatus = githubToken ? 'authenticated' : 'unauthenticated';
    if (rateLimit.remaining > 0) {
      console.log(`[GitHub API] Rate limit (${authStatus}): ${rateLimit.remaining}/${rateLimit.limit} remaining. Resets at: ${new Date(rateLimit.reset * 1000).toISOString()}`);
    } else {
      console.warn(`[GitHub API] Rate limit exhausted (${authStatus})! Resets at: ${new Date(rateLimit.reset * 1000).toISOString()}`);
    }
    
    if (!response.ok) {
      return { files: [], rateLimit };
    }
    
    const data = await response.json();
    return {
      files: Array.isArray(data) ? data : [],
      rateLimit
    };
  } catch (error) {
    return { files: [], rateLimit: null };
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '10', 10);

    let latestRateLimit: RateLimitInfo | null = null;

    // Step 1: Get all policyholder addresses available on GitHub
    console.log('[Step 1] Fetching policyholder accounts from GitHub...');
    const metadataResult = await listGitHubDirectory('metadata');
    latestRateLimit = metadataResult.rateLimit || latestRateLimit;
    
    if (metadataResult.files.length === 0) {
      return NextResponse.json({ 
        images: [],
        rateLimit: latestRateLimit 
      });
    }

    // Extract policyholder addresses from GitHub
    const githubPolicyholders = metadataResult.files
      .filter(item => item.type === 'dir')
      .map(item => item.name);
    
    console.log(`[Step 1] Found ${githubPolicyholders.length} policyholder accounts on GitHub:`, githubPolicyholders.slice(0, 5), '...');

    // Step 2: Query EVM contract for policies (simplified for MVP - just use GitHub)
    // For MVP, we'll primarily use GitHub metadata since contract indexing requires events
    console.log('[Step 2] Using GitHub as primary source for MVP...');
    
    // Note: For production, you'd want to index PolicyPurchased events from the contract
    // For MVP, we'll match policies from GitHub metadata

    // Step 3: Build policy images from GitHub metadata
    console.log('[Step 3] Building policy images from GitHub metadata...');
    const policyImages: Array<{
      imageUrl: string;
      policyId: string;
      policyholder: string;
      flightNumber?: string;
    }> = [];

    // Process each policyholder and their policies
    for (const policyholder of githubPolicyholders) {
      if (policyImages.length >= limit) break;
      
      const policyholderPath = `metadata/${policyholder}`;
      const policyFoldersResult = await listGitHubDirectory(policyholderPath);
      latestRateLimit = policyFoldersResult.rateLimit || latestRateLimit;
      
      const policyIds = policyFoldersResult.files
        .filter(item => item.type === 'dir')
        .map(item => item.name);
      
      // Process each policy for this policyholder
      for (const policyId of policyIds) {
        if (policyImages.length >= limit) break;
        
        const policyPath = `metadata/${policyholder}/${policyId}`;
        const policyFilesResult = await listGitHubDirectory(policyPath);
        latestRateLimit = policyFilesResult.rateLimit || latestRateLimit;
        
        const svgFile = policyFilesResult.files.find((file: GitHubFile) => file.name === 'policy.svg' && file.type === 'file');
        
        if (svgFile) {
          const imageUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/${policyPath}/policy.svg`;
          
          // Get flight number from GitHub metadata
          let flightNumber: string | undefined;
          const jsonFile = policyFilesResult.files.find((file: GitHubFile) => file.name === 'policy.json' && file.type === 'file');
          if (jsonFile) {
            try {
              const jsonUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/${policyPath}/policy.json`;
              const jsonResponse = await fetch(jsonUrl, {
                next: { revalidate: 60 },
              });
              if (jsonResponse.ok) {
                const metadata = await jsonResponse.json();
                flightNumber = metadata.attributes?.find((attr: any) => 
                  attr.trait_type === 'Flight' || attr.trait_type === 'Flight Number' || attr.trait_type === 'flight_number'
                )?.value || metadata.flightNumber || metadata.flight_number;
              }
            } catch {
              // Ignore JSON parsing errors
            }
          }

          policyImages.push({
            imageUrl,
            policyId,
            policyholder,
            flightNumber
          });
        }
      }
    }

    // Log final rate limit status
    const githubToken = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT;
    const authStatus = githubToken ? 'authenticated' : 'unauthenticated';
    if (latestRateLimit) {
      console.log(`[GitHub API] Final rate limit (${authStatus}): ${latestRateLimit.remaining}/${latestRateLimit.limit} remaining`);
    }

    console.log(`[Step 3] Matched ${policyImages.length} policies with GitHub metadata`);

    const response = NextResponse.json({ 
      images: policyImages.slice(0, limit),
      rateLimit: latestRateLimit 
    });

    // Add caching headers - cache for 5 minutes, allow stale-while-revalidate
    response.headers.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    
    return response;
  } catch (error) {
    console.error('[API] Error fetching policies:', error);
    return NextResponse.json({ 
      images: [],
      rateLimit: null 
    }, { status: 500 });
  }
}

