import crypto from "node:crypto";
import type { SessionTokenPayload } from "./types";

let devEphemeralSecret: string | null = null;

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable must be configured (>= 16 chars) in production.");
  }
  if (!devEphemeralSecret) {
    devEphemeralSecret = crypto.randomBytes(32).toString("hex");
  }
  return devEphemeralSecret;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    // Compare against itself to avoid short-circuit timing discrepancy
    crypto.timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function signSessionToken(payload: SessionTokenPayload): string {
  const secret = getSessionSecret();
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(
  token: string
): { valid: true; payload: SessionTokenPayload } | { valid: false; reason: string } {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "malformed_token" };
  }

  const [data, sig] = parts;
  if (!data || !sig) {
    return { valid: false, reason: "malformed_token" };
  }

  const secret = getSessionSecret();
  const expectedSig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  if (!constantTimeEqual(sig, expectedSig)) {
    return { valid: false, reason: "invalid_signature" };
  }

  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as SessionTokenPayload;
    if (!payload.sid || !Array.isArray(payload.qids) || typeof payload.exp !== "number") {
      return { valid: false, reason: "invalid_payload" };
    }
    if (Date.now() > payload.exp) {
      return { valid: false, reason: "expired_token" };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: "invalid_payload" };
  }
}

export function hashClientIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT || "tahaddi-default-ip-salt";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 24);
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function verifyAdminBearerToken(request: Request): boolean {
  const configured = process.env.ADMIN_API_TOKEN?.trim();
  if (!configured || configured.length < 16) {
    return false;
  }
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) {
    return false;
  }
  const provided = auth.slice(7).trim();
  if (!provided) return false;
  return constantTimeEqual(provided, configured);
}
