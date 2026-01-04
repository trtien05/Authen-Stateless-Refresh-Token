// auth/types/jwt-payload.type.ts
export interface JwtPayload {
  sub: string; // userId
  tokenVersion: number;
  iat?: number;
  exp?: number;
}
