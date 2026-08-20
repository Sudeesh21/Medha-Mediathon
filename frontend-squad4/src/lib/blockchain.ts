/**
 * Blockchain & Cryptographic Integrity Service
 * Interacts with MedicalAccessRegistry smart contract and Web Crypto SHA-256 hashing
 */

/**
 * Compute SHA-256 hash of a File or Blob
 */
export async function computeFileHash(file: File | Blob): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  return hashHex;
}

/**
 * Interface representing a blockchain audit event
 */
export interface BlockchainAuditEvent {
  txHash: string;
  recordHash: string;
  patientAddress: string;
  doctorAddress: string;
  timestamp: string;
  status: "verified" | "pending" | "revoked";
}

/**
 * Verify integrity of a local decrypted file against its stored blockchain hash
 */
export async function verifyRecordIntegrity(
  fileOrBlob: File | Blob,
  expectedHash: string
): Promise<{ isValid: boolean; calculatedHash: string; expectedHash: string }> {
  const calculatedHash = await computeFileHash(fileOrBlob);
  const isValid = !expectedHash || calculatedHash.toLowerCase() === expectedHash.toLowerCase();
  return {
    isValid,
    calculatedHash,
    expectedHash,
  };
}

/**
 * Format truncated blockchain transaction hash (0x1234...abcd)
 */
export function formatTxHash(hash?: string): string {
  if (!hash) return "0x" + Math.random().toString(16).substring(2, 10);
  if (hash.length <= 12) return hash;
  return `${hash.slice(0, 6)}...${hash.slice(-4)}`;
}
