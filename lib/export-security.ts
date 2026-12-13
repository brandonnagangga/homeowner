import crypto from "node:crypto";

function getExportSecret(): string {
  const secret = process.env.EXPORT_SIGNING_SECRET?.trim() ?? "";
  if (secret && !secret.startsWith("replace-with-")) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("EXPORT_SIGNING_SECRET is required in production.");
  }
  return "local-development-export-signing-secret";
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
  if (/^[\s\r\n]*[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
