import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/domain/shared/errors';
import { applyPatch, buildProps, field, type Schema } from '../../src/domain/shared/schema';

interface Sample {
  name: string;
  email: string | null;
  qty: number;
  kind: 'a' | 'b';
  active: boolean;
  at: string;
  ref: number;
  owner: number;
  secret: string;
}

const schema: Schema<Sample> = {
  name: field.string({ max: 5 }),
  email: field.string({ nullable: true, format: 'email' }),
  qty: field.decimal({ min: 0, default: 0 }),
  kind: field.enum(['a', 'b'] as const, { default: 'a' }),
  active: field.boolean({ default: true }),
  at: field.datetime({ default: 'now' }),
  ref: field.fk({ immutable: true }),
  owner: field.fk({ readOnly: true }),
  secret: field.string({ hidden: true }),
};
const ctx = { now: '2026-01-01T00:00:00.000Z' };
const trusted = { owner: 9, secret: 'x' };

describe('buildProps', () => {
  it('fills defaults, nulls and trusted values', () => {
    const props = buildProps(schema, { name: 'abc', ref: 1 }, ctx, trusted);
    expect(props).toEqual({
      name: 'abc', email: null, qty: 0, kind: 'a', active: true, at: ctx.now, ref: 1, owner: 9, secret: 'x',
    });
  });

  it('trims strings, lowercases e-mail and rounds decimals to 3 places', () => {
    const props = buildProps(schema, { name: '  ab ', email: ' Bob@Example.COM ', qty: 1.23456, ref: 1 }, ctx, trusted);
    expect(props.name).toBe('ab');
    expect(props.email).toBe('bob@example.com');
    expect(props.qty).toBe(1.235);
  });

  it('reports every problem at once', () => {
    try {
      buildProps(schema, { name: 'toolong!', email: 'nope', qty: -1, kind: 'z', bogus: 1 }, ctx, trusted);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      const fields = (error as ValidationError).issues.map((i) => i.field).sort();
      expect(fields).toEqual(['bogus', 'email', 'kind', 'name', 'qty', 'ref']);
    }
  });

  it('rejects system-managed fields sent by a client', () => {
    expect(() => buildProps(schema, { name: 'a', ref: 1, owner: 2 }, ctx, { secret: 'x' })).toThrow(/owner is managed by the system/);
    expect(() => buildProps(schema, { name: 'a', ref: 1, secret: 'hack' }, ctx, { owner: 1 })).toThrow(/secret is managed by the system/);
    // even when the system supplies its own value for that column, the client's attempt is an error
    expect(() => buildProps(schema, { name: 'a', ref: 1, owner: 2 }, ctx, trusted)).toThrow(/owner is managed by the system/);
  });

  it('requires non-null values, rejects non-objects, and treats empty strings as missing for nullable fields', () => {
    expect(() => buildProps(schema, { name: null, ref: 1 }, ctx, trusted)).toThrow(/name must not be null/);
    expect(() => buildProps(schema, 'text', ctx, trusted)).toThrow(/must be a JSON object/);
    expect(buildProps(schema, { name: 'a', ref: 1, email: '   ' }, ctx, trusted).email).toBeNull();
  });
});

describe('applyPatch', () => {
  const current = buildProps(schema, { name: 'abc', ref: 1 }, ctx, trusted);

  it('merges only the provided fields', () => {
    expect(applyPatch(schema, current, { qty: 5 })).toEqual({ ...current, qty: 5 });
  });

  it('refuses to change immutable fields but accepts the same value', () => {
    expect(() => applyPatch(schema, current, { ref: 2 })).toThrow(/ref cannot be changed after creation/);
    expect(applyPatch(schema, current, { ref: 1 })).toEqual(current);
  });

  it('refuses system-managed and unknown fields, but lets the system set trusted ones', () => {
    expect(() => applyPatch(schema, current, { owner: 5 })).toThrow(ValidationError);
    expect(() => applyPatch(schema, current, { nope: 1 })).toThrow(/not a known field/);
    expect(applyPatch(schema, current, {}, { owner: 5 }).owner).toBe(5);
  });
});
