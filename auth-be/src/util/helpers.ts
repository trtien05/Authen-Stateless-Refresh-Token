import * as crypto from 'crypto';

export function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
export function createRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}
