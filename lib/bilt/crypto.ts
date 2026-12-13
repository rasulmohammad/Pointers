// AES-256-GCM encryption for Bilt tokens at rest.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function keyFrom(keyB64: string): Buffer {
  const key = Buffer.from(keyB64, "base64");
  if (key.length !== 32) {
    throw new Error("BILT_TOKEN_KEY must be 32 bytes in base64. Run: openssl rand -base64 32");
  }
  return key;
}

/** Encrypts text. The result is `v1.<iv>.<tag>.<data>`, each part in base64url. */
export function encrypt(plain: string, keyB64: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(keyB64), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv, tag, data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

/** Decrypts a value from `encrypt`. Throws if the key is wrong or the value was changed. */
export function decrypt(enc: string, keyB64: string): string {
  const parts = enc.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("Encrypted value has an unknown format");
  const [, iv, tag, data] = parts.map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(keyB64), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/** Returns the token key from the environment. */
export function readTokenKey(env: Record<string, string | undefined> = process.env): string {
  const key = env.BILT_TOKEN_KEY;
  if (!key) throw new Error("BILT_TOKEN_KEY is not set. Run: openssl rand -base64 32");
  return key;
}
