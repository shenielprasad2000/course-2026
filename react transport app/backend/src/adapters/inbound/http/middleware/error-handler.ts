import type { ErrorRequestHandler, RequestHandler } from 'express';
import {
  AuthenticationError, BusinessRuleError, ConflictError, DomainError, ForbiddenError, NotFoundError, ValidationError,
} from '../../../../domain/shared/errors';

export interface ErrorLogger {
  error(message: string, error?: unknown): void;
}

function statusOf(error: DomainError): number {
  if (error instanceof ValidationError) return 400;
  if (error instanceof AuthenticationError) return 401;
  if (error instanceof ForbiddenError) return 403;
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  if (error instanceof BusinessRuleError) return 422;
  return 400;
}

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: `No route for ${req.method} ${req.path}` } });
};

/** One error shape for every failure: `{ error: { code, message, details? } }`. */
export function errorHandler(logger: ErrorLogger): ErrorRequestHandler {
  return (error, _req, res, _next) => {
    if (error instanceof DomainError) {
      const details = error instanceof ValidationError && error.issues.length > 0 ? error.issues : undefined;
      res.status(statusOf(error)).json({ error: { code: error.code, message: error.message, details } });
      return;
    }
    const type = (error as { type?: string } | null)?.type;
    if (type === 'entity.parse.failed') {
      res.status(400).json({ error: { code: 'MALFORMED_JSON', message: 'The request body is not valid JSON' } });
      return;
    }
    if (type === 'entity.too.large') {
      res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large' } });
      return;
    }
    logger.error('Unhandled error', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side' } });
  };
}
