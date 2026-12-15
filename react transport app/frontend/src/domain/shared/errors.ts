export interface FieldIssue {
  readonly field: string;
  readonly message: string;
}

export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'BUSINESS_RULE_VIOLATION'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

/** One error type for the whole client, whether it was raised locally or mapped from the API. */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode | (string & {}),
    message: string,
    readonly issues: readonly FieldIssue[] = [],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class ValidationFailed extends AppError {
  constructor(issues: readonly FieldIssue[], message?: string) {
    super('VALIDATION_ERROR', message ?? `Please fix: ${issues.map((i) => `${i.field} ${i.message}`).join('; ')}`, issues);
  }
}

export class BusinessRuleViolation extends AppError {
  constructor(message: string, code: string = 'BUSINESS_RULE_VIOLATION') {
    super(code, message);
  }
}

export class Unauthenticated extends AppError {
  constructor(message = 'Please sign in again') {
    super('UNAUTHENTICATED', message);
  }
}

export class Forbidden extends AppError {
  constructor(message = 'You are not allowed to do this') {
    super('FORBIDDEN', message);
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/** Text safe to show to a person, whatever was thrown. */
export function messageOf(error: unknown): string {
  return isAppError(error) ? error.message : 'Something went wrong. Please try again.';
}
