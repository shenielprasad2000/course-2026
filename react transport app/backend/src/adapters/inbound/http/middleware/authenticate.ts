import type { RequestHandler } from 'express';
import type { AuthenticateUseCase } from '../../../../application/ports/inbound/app-use-cases';
import { AuthenticationError } from '../../../../domain/shared/errors';

/** Requires `Authorization: Bearer <jwt>` and stores the resulting Actor in `res.locals`. */
export function authenticate(useCase: AuthenticateUseCase): RequestHandler {
  return async (req, res, next) => {
    const header = req.header('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new AuthenticationError('Send your access token as "Authorization: Bearer <token>"');
    }
    res.locals['actor'] = await useCase.execute({ token });
    next();
  };
}
