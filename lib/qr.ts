import crypto from "node:crypto";

function getQrSecret(): string {
  return process.env.QR_HMAC_SECRET || "local-development-qr-hmac-secret";
}

function getExportSecret(): string {
  return (
    process.env.EXPORT_SIGNING_SECRET ||
    "local-development-export-signing-secret"
  );
}

export function generateSecureToken(prefix: "RES" | "GST" | "LOC"): {
  rawToken: string;
  tokenHash: string;
  tokenPrefix: string;
} {
  const randomPart = crypto.randomBytes(24).toString("base64url");
  const rawToken = `${prefix}_${randomPart}`;
  const tokenHash = hashToken(rawToken);
  const tokenPrefix = rawToken.slice(0, 12);
  return { rawToken, tokenHash, tokenPrefix };
}

export function hashToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", getQrSecret())
    .update(rawToken.trim())
    .digest("hex");
}

export function signExportManifest(payload: string): string {
  return crypto
    .createHmac("sha256", getExportSecret())
    .update(payload)
    .digest("hex");
}

export function verifyExportManifest(
  payload: string,
  expectedSignature: string,
): boolean {
  const computed = signExportManifest(payload);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(expectedSignature, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
