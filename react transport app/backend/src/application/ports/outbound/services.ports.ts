import type { RoleName } from '../../../domain/entities';

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}

export interface TokenClaims {
  readonly userId: number;
  readonly role: RoleName;
}

export interface IssuedToken {
  readonly token: string;
  readonly expiresAt: string;
}

export interface TokenService {
  issue(claims: TokenClaims): Promise<IssuedToken>;
  /** Returns null when the token is malformed, tampered with or expired. */
  verify(token: string): Promise<TokenClaims | null>;
}

export interface Clock {
  /** Current time as an ISO-8601 string. */
  now(): string;
}
