import crypto from 'crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { User, UserRole } from '../shared/types.js';

// Read JWT_SECRET from environment; fall back to an ephemeral cryptographic key in memory.
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

function getJwtExpiresIn(): SignOptions['expiresIn'] {
  const configured = process.env.JWT_EXPIRES_IN?.trim();
  if (configured && /^\d+[smhdw]$/.test(configured)) {
    return configured as SignOptions['expiresIn'];
  }
  return '7d';
}

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  jti: string;
  name: string;
  mobile: string;
  iat?: number;
  exp?: number;
}

// Track revoked token IDs in memory so logout invalidates JWTs immediately.
const revokedJtis = new Map<string, number>();

function pruneRevoked(): void {
  const now = Date.now();
  for (const [jti, expMs] of revokedJtis.entries()) {
    if (expMs <= now) {
      revokedJtis.delete(jti);
    }
  }
}

export function isJwtEnvConfigured(): boolean {
  const configured = process.env.JWT_SECRET?.trim();
  return Boolean(configured && configured.length >= 16);
}

export function signAccessToken(user: Pick<User, 'id' | 'role' | 'name' | 'mobile'>): string {
  const jti = crypto.randomBytes(16).toString('hex');
  const payload: AccessTokenPayload = {
    sub: user.id,
    role: user.role,
    jti,
    name: user.name,
    mobile: user.mobile,
  };
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: getJwtExpiresIn(),
    issuer: 'aquafarm-ai',
  });
}

export function verifyAccessToken(token: string | undefined): AccessTokenPayload | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'aquafarm-ai',
    }) as AccessTokenPayload;
    if (!decoded || !decoded.sub || !decoded.jti) return null;
    pruneRevoked();
    if (revokedJtis.has(decoded.jti)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function revokeAccessToken(token: string | undefined): void {
  if (!token) return;
  try {
    const decoded = jwt.decode(token) as AccessTokenPayload | null;
    if (decoded?.jti) {
      const expMs = decoded.exp ? decoded.exp * 1000 : Date.now() + 7 * 24 * 60 * 60 * 1000;
      revokedJtis.set(decoded.jti, expMs);
    }
  } catch {
    // Ignore malformed token on logout
  }
}
