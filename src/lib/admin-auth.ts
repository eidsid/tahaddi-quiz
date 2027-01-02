import { constantTimeEqual } from "./security.ts";

const PBKDF2_PREFIX = "pbkdf2";
const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_MIN_ITERATIONS = 10_000;
const PBKDF2_MAX_ITERATIONS = 1_000_000;
const SALT_BYTES = 16;
const SESSION_TOKEN_BYTES = 32;

export const ADMIN_PASSWORD_MIN_LENGTH = 10;
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
export const ADMIN_RECOVERY_CODE_TTL_MS = 24 * 60 * 60 * 1000;

// No 0/O, 1/I/L so the code is easy to read and type.
const RECOVERY_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const RECOVERY_CODE_LENGTH = 12;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API is not available.");
  }
  return subtle;
}

async function derivePasswordHash(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<string> {
  const subtle = getSubtle();
  const key = await subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256
  );
  return bytesToBase64Url(new Uint8Array(bits));
}

/** Hashes an admin password with PBKDF2-SHA256 and a random salt. */
export async function hashAdminPassword(password: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derivePasswordHash(password, salt, PBKDF2_ITERATIONS);
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${bytesToBase64Url(salt)}$${hash}`;
}

/** Verifies a password against a stored PBKDF2 hash in constant time. */
export async function verifyAdminPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4) return false;
  const [prefix, iterationsRaw, saltRaw, hashRaw] = parts;
  if (prefix !== PBKDF2_PREFIX) return false;
  const iterations = Number(iterationsRaw);
  if (
    !Number.isInteger(iterations) ||
    iterations < PBKDF2_MIN_ITERATIONS ||
    iterations > PBKDF2_MAX_ITERATIONS
  ) {
    return false;
  }
  const salt = base64UrlToBytes(saltRaw);
  if (!salt || salt.length === 0) return false;
  try {
    const derived = await derivePasswordHash(password, salt, iterations);
    return constantTimeEqual(derived, hashRaw);
  } catch {
    return false;
  }
}

export function generateAdminSessionToken(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(SESSION_TOKEN_BYTES));
  return bytesToBase64Url(bytes);
}

/** Hashes a session token before storing it. The raw token is never stored. */
export async function hashAdminSessionToken(token: string): Promise<string> {
  const subtle = getSubtle();
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(token));
  return bytesToBase64Url(new Uint8Array(digest));
}

/** Creates a one-time recovery code such as ABCD-EFGH-JKMN. */
export function generateAdminRecoveryCode(): string {
  const alphabetSize = RECOVERY_CODE_ALPHABET.length;
  const maxUnbiased = 256 - (256 % alphabetSize);
  let raw = "";
  while (raw.length < RECOVERY_CODE_LENGTH) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(RECOVERY_CODE_LENGTH));
    for (let i = 0; i < bytes.length && raw.length < RECOVERY_CODE_LENGTH; i += 1) {
      if (bytes[i] < maxUnbiased) raw += RECOVERY_CODE_ALPHABET[bytes[i] % alphabetSize];
    }
  }
  return raw.replace(/(.{4})(?=.)/g, "$1-");
}

/** Uppercases the code and drops dashes and spaces before comparison. */
export function normalizeAdminRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Hashes a recovery code before storing it. The raw code is never stored. */
export async function hashAdminRecoveryCode(code: string): Promise<string> {
  const subtle = getSubtle();
  const digest = await subtle.digest(
    "SHA-256",
    new TextEncoder().encode(normalizeAdminRecoveryCode(code))
  );
  return bytesToBase64Url(new Uint8Array(digest));
}

export function getBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  return token || null;
}
