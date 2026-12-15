export interface FieldIssue {
  readonly field: string;
  readonly message: string;
}

/** Base class for every error the domain / application layers raise on purpose. */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  readonly code: string = 'VALIDATION_ERROR';

  constructor(
    message: string,
    readonly issues: ReadonlyArray<FieldIssue> = [],
  ) {
    super(message);
  }

  static single(field: string, message: string): ValidationError {
    return new ValidationError(`${field} ${message}`, [{ field, message }]);
  }
}

export class NotFoundError extends DomainError {
  readonly code: string = 'NOT_FOUND';

  constructor(entity: string, id: unknown) {
    super(`${entity} '${String(id)}' was not found`);
  }
}

export class ConflictError extends DomainError {
  readonly code: string = 'CONFLICT';

  constructor(message: string) {
    super(message);
  }
}

export class BusinessRuleError extends DomainError {
  readonly code: string = 'BUSINESS_RULE_VIOLATION';

  constructor(message: string) {
    super(message);
  }
}

export class InsufficientStockError extends BusinessRuleError {
  override readonly code: string = 'INSUFFICIENT_STOCK';
}

export class AuthenticationError extends DomainError {
  readonly code: string = 'UNAUTHENTICATED';

  constructor(message = 'Authentication is required') {
    super(message);
  }
}

export class ForbiddenError extends DomainError {
  readonly code: string = 'FORBIDDEN';

  constructor(message = 'You are not allowed to perform this action') {
    super(message);
  }
}
