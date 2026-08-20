/**
 * Lightweight Web Crypto API utilities for end-to-end encrypted medical records
 * Supports AES-256-GCM encryption/decryption with key export/import,
 * magic byte format detection, and proper multi-format previews (PNG, PDF, TXT, etc.)
 */

/**
 * Generate a random 256-bit AES-GCM key for file encryption
 */
export async function generateFileKey(): Promise<CryptoKey> {
  return window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true, // extractable
    ["encrypt", "decrypt"]
  );
}

/**
 * Export a CryptoKey to base64 string for transmission/storage
 */
export async function exportKey(key: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey("raw", key);
  const exportedAsString = String.fromCharCode.apply(null, Array.from(new Uint8Array(exported)));
  return btoa(exportedAsString);
}

/**
 * Import a base64-encoded key string back to a CryptoKey
 */
export async function importKey(base64Str: string): Promise<CryptoKey> {
  const binaryString = atob(base64Str);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return window.crypto.subtle.importKey(
    "raw",
    bytes,
    { name: "AES-GCM" },
    true,
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypt a file using AES-256-GCM
 * Returns: { cipherBlob, iv }
 */
export async function encryptFile(
  file: File | Blob,
  key: CryptoKey
): Promise<{ cipherBlob: Blob; iv: string }> {
  // Generate random 12-byte IV
  const iv = window.crypto.getRandomValues(new Uint8Array(12));

  // Read file as ArrayBuffer
  const fileBuffer = await file.arrayBuffer();

  // Encrypt
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    fileBuffer
  );

  // Convert IV to base64 for transmission
  const ivString = String.fromCharCode.apply(null, Array.from(iv));
  const ivBase64 = btoa(ivString);

  return {
    cipherBlob: new Blob([cipherBuffer]),
    iv: ivBase64,
  };
}

/**
 * Detect exact file MIME type, extension, and category using magic bytes
 */
export function detectFileFormat(buffer: ArrayBuffer, suggestedName: string = "medical_record"): {
  mimeType: string;
  extension: string;
  isImage: boolean;
  isPdf: boolean;
  isText: boolean;
} {
  const bytes = new Uint8Array(buffer.slice(0, 32));

  // 1. PDF signature: %PDF (0x25 0x50 0x44 0x46)
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return { mimeType: "application/pdf", extension: ".pdf", isImage: false, isPdf: true, isText: false };
  }

  // 2. PNG signature: \x89PNG\r\n\x1a\n (0x89 0x50 0x4E 0x47)
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
    return { mimeType: "image/png", extension: ".png", isImage: true, isPdf: false, isText: false };
  }

  // 3. JPEG signature: \xFF\xD8\xFF
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
    return { mimeType: "image/jpeg", extension: ".jpg", isImage: true, isPdf: false, isText: false };
  }

  // 4. GIF signature: GIF87a or GIF89a (0x47 0x49 0x46 0x38)
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { mimeType: "image/gif", extension: ".gif", isImage: true, isPdf: false, isText: false };
  }

  // 5. WebP signature: RIFF....WEBP (0x52 0x49 0x46 0x46 ... 0x57 0x45 0x42 0x50)
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mimeType: "image/webp", extension: ".webp", isImage: true, isPdf: false, isText: false };
  }

  // 6. Check extension hint from suggestedName
  const lowerName = suggestedName.toLowerCase().replace(/\.encrypted$/i, "").replace(/\.bin$/i, "");
  if (lowerName.endsWith(".pdf")) {
    return { mimeType: "application/pdf", extension: ".pdf", isImage: false, isPdf: true, isText: false };
  }
  if (lowerName.endsWith(".png")) {
    return { mimeType: "image/png", extension: ".png", isImage: true, isPdf: false, isText: false };
  }
  if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) {
    return { mimeType: "image/jpeg", extension: ".jpg", isImage: true, isPdf: false, isText: false };
  }
  if (lowerName.endsWith(".json")) {
    return { mimeType: "application/json", extension: ".json", isImage: false, isPdf: false, isText: true };
  }
  if (lowerName.endsWith(".csv")) {
    return { mimeType: "text/csv", extension: ".csv", isImage: false, isPdf: false, isText: true };
  }

  // 7. Check if printable text
  let isPrintable = true;
  const sampleLen = Math.min(bytes.length, 64);
  if (sampleLen > 0) {
    for (let i = 0; i < sampleLen; i++) {
      const b = bytes[i];
      if (b < 0x09 || (b > 0x0D && b < 0x20 && b !== 0x1B)) {
        isPrintable = false;
        break;
      }
    }
  }

  if (isPrintable && sampleLen > 0) {
    return { mimeType: "text/plain;charset=utf-8", extension: ".txt", isImage: false, isPdf: false, isText: true };
  }

  return { mimeType: "application/octet-stream", extension: ".bin", isImage: false, isPdf: false, isText: false };
}

export interface DecryptedResult {
  blob: Blob;
  mimeType: string;
  extension: string;
  cleanFilename: string;
  isImage: boolean;
  isPdf: boolean;
  isText: boolean;
  text?: string;
  previewUrl?: string;
}

/**
 * Decrypt an encrypted file blob using AES-256-GCM and return typed preview and download metadata
 */
export async function decryptFile(
  cipherBlob: Blob,
  keyStr: string,
  ivStr: string,
  suggestedName: string = "medical_record"
): Promise<DecryptedResult> {
  // Decode IV from base64
  const ivString = atob(ivStr);
  const iv = new Uint8Array(ivString.length);
  for (let i = 0; i < ivString.length; i++) {
    iv[i] = ivString.charCodeAt(i);
  }

  // Import the key
  const key = await importKey(keyStr);

  // Read cipherBlob as ArrayBuffer
  const cipherBuffer = await cipherBlob.arrayBuffer();

  // Decrypt
  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipherBuffer
  );

  // Detect format from decrypted bytes
  const format = detectFileFormat(decryptedBuffer, suggestedName);
  const blob = new Blob([decryptedBuffer], { type: format.mimeType });

  // Compute clean filename with correct extension
  let baseName = suggestedName.replace(/\.encrypted$/i, "").replace(/\.bin$/i, "");
  if (baseName.endsWith(".txt") && (format.isPdf || format.isImage)) {
    baseName = baseName.replace(/\.txt$/i, "");
  }

  if (!baseName.toLowerCase().endsWith(format.extension)) {
    if (!baseName.includes(".")) {
      baseName = `${baseName}${format.extension}`;
    } else {
      const parts = baseName.split(".");
      parts[parts.length - 1] = format.extension.replace(".", "");
      baseName = parts.join(".");
    }
  }

  let textPreview: string | undefined = undefined;
  let previewUrl: string | undefined = undefined;

  if (format.isText) {
    try {
      const decoder = new TextDecoder("utf-8");
      textPreview = decoder.decode(decryptedBuffer);
    } catch {}
  }

  if (format.isImage || format.isPdf) {
    previewUrl = URL.createObjectURL(blob);
  }

  return {
    blob,
    mimeType: format.mimeType,
    extension: format.extension,
    cleanFilename: baseName,
    isImage: format.isImage,
    isPdf: format.isPdf,
    isText: format.isText,
    text: textPreview,
    previewUrl,
  };
}

/**
 * Create a downloadable file from a decrypted blob with proper extension
 */
export function downloadBlob(blob: Blob, filename: string, fallbackExt: string = ".txt"): void {
  let cleanName = filename.replace(/\.encrypted$/i, "").replace(/\.bin$/i, "");
  if (!cleanName.includes(".")) {
    cleanName = `${cleanName}${fallbackExt}`;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = cleanName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Create a preview URL for displaying decrypted content (images, PDFs)
 */
export function createPreviewUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}
