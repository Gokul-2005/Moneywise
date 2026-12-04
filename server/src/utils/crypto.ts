import { createHash, randomBytes } from 'node:crypto';

/** SHA-256 hex digest — how refresh tokens are stored (never the raw token). */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Cryptographically random token as hex (default 32 bytes → 64 chars). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}
