import { ValidationError } from '../errors';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export function assertPasswordPolicy(password: unknown): asserts password is string {
  if (typeof password !== 'string') {
    throw ValidationError.single('password', 'must be a string');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw ValidationError.single('password', `must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw ValidationError.single('password', `must be at most ${MAX_PASSWORD_LENGTH} characters long`);
  }
}
