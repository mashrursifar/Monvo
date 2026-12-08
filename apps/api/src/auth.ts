import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export interface AuthConfig {
  accessSecret: string;
  refreshSecret: string;
  accessTtlSeconds?: number;
  refreshTtlSeconds?: number;
}

export interface TokenPayload {
  sub: string;
  email: string;
  kind: 'access' | 'refresh';
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function issueTokenPair(
  user: { id: string; email: string },
  config: AuthConfig
): { access_token: string; refresh_token: string } {
  const accessPayload: TokenPayload = { sub: user.id, email: user.email, kind: 'access' };
  const refreshPayload: TokenPayload = { sub: user.id, email: user.email, kind: 'refresh' };

  const access_token = jwt.sign(accessPayload, config.accessSecret, {
    expiresIn: config.accessTtlSeconds ?? 900,
  });
  const refresh_token = jwt.sign(refreshPayload, config.refreshSecret, {
    expiresIn: config.refreshTtlSeconds ?? 60 * 60 * 24 * 30,
  });

  return { access_token, refresh_token };
}

export function verifyAccessToken(token: string, config: AuthConfig): TokenPayload {
  const decoded = jwt.verify(token, config.accessSecret) as TokenPayload;
  if (decoded.kind !== 'access') {
    throw new Error('Invalid token kind');
  }
  return decoded;
}

export function verifyRefreshToken(token: string, config: AuthConfig): TokenPayload {
  const decoded = jwt.verify(token, config.refreshSecret) as TokenPayload;
  if (decoded.kind !== 'refresh') {
    throw new Error('Invalid token kind');
  }
  return decoded;
}
