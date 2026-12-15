import jwt from 'jsonwebtoken';
import type { IssuedToken, TokenClaims, TokenService } from '../../../application/ports/outbound/services.ports';
import { ROLE_NAMES, type RoleName } from '../../../domain/entities';

export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresInSeconds: number,
  ) {}

  async issue(claims: TokenClaims): Promise<IssuedToken> {
    const token = jwt.sign({ role: claims.role }, this.secret, {
      algorithm: 'HS256',
      subject: String(claims.userId),
      expiresIn: this.expiresInSeconds,
    });
    const { exp } = jwt.decode(token) as { exp: number };
    return { token, expiresAt: new Date(exp * 1000).toISOString() };
  }

  async verify(token: string): Promise<TokenClaims | null> {
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
      if (typeof payload === 'string' || !payload.sub) return null;
      const userId = Number(payload.sub);
      const role = payload['role'] as RoleName;
      if (!Number.isInteger(userId) || !ROLE_NAMES.includes(role)) return null;
      return { userId, role };
    } catch {
      return null;
    }
  }
}
