import fs from "fs";
import path from "path";

export interface User {
  address: string;
  nonce: string;
}

export interface ContractDoc {
  ipfsHash: string; // IPFS CID
  name: string;
  contractHash: string; // SHA-256 hash
  uploadedBy: string;
  uploadedAt: string;
  parties: string[];
  signatures: { [address: string]: string }; // address -> signature
  pushedOnChain: boolean;
  txHash?: string;
  text: string;
}

interface DatabaseSchema {
  users: { [address: string]: User };
  docs: ContractDoc[];
}

const DB_PATH = path.join(process.cwd(), "db.json");

function getInitialData(): DatabaseSchema {
  return {
    users: {},
    docs: [],
  };
}

// Read from JSON file
export function readDB(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const initial = getInitialData();
      fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const data = fs.readFileSync(DB_PATH, "utf-8");
    return JSON.parse(data) as DatabaseSchema;
  } catch (error) {
    console.error("Database read error:", error);
    return getInitialData();
  }
}

// Write to JSON file
export function writeDB(data: DatabaseSchema): void {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Database write error:", error);
  }
}

// Helper: Get or create user
export function getOrCreateUser(address: string): User {
  const db = readDB();
  const lowerAddress = address.toLowerCase();
  
  if (!db.users[lowerAddress]) {
    db.users[lowerAddress] = {
      address: lowerAddress,
      nonce: Math.floor(100000 + Math.random() * 900000).toString(), // 6-digit random number
    };
    writeDB(db);
  }
  
  return db.users[lowerAddress];
}

// Helper: Update user nonce
export function updateUserNonce(address: string): string {
  const db = readDB();
  const lowerAddress = address.toLowerCase();
  const newNonce = Math.floor(100000 + Math.random() * 900000).toString();
  
  if (db.users[lowerAddress]) {
    db.users[lowerAddress].nonce = newNonce;
  } else {
    db.users[lowerAddress] = {
      address: lowerAddress,
      nonce: newNonce,
    };
  }
  
  writeDB(db);
  return newNonce;
}
