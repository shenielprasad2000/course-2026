import { describe, expect, it } from 'vitest';
import { fieldLabel, firstName, initials, labelOf, shortDateTime, timeAgo, toneFor } from '../../src/adapters/inbound/ui/format';

const NOW = new Date(2026, 10, 15, 14, 0, 0); // 15 Nov 2026 14:00 local

describe('UI wording', () => {
  it('turns stored values into labels without changing them', () => {
    expect(labelOf('in_use')).toBe('In use');
    expect(labelOf('warehouse_staff')).toBe('Warehouse staff');
    expect(labelOf('RECEIPT')).toBe('Receipt');
    expect(labelOf('LOW_STOCK')).toBe('Low stock');
    expect(labelOf(null)).toBe('');
  });

  it('labels reference columns by what they point at', () => {
    expect(fieldLabel('customer_id')).toBe('Customer');
    expect(fieldLabel('qty_on_hand')).toBe('Qty on hand');
  });

  it('writes dates the way people say them', () => {
    expect(shortDateTime(new Date(2026, 10, 15, 7, 12).toISOString(), NOW)).toBe('Today 07:12');
    expect(shortDateTime(new Date(2026, 10, 14, 18, 3).toISOString(), NOW)).toBe('Yesterday 18:03');
    expect(shortDateTime(new Date(2026, 10, 5, 12, 14).toISOString(), NOW)).toBe('5 Nov 12:14');
    expect(shortDateTime(new Date(2025, 0, 2, 9, 0).toISOString(), NOW)).toBe('2 Jan 2025 09:00');
    expect(shortDateTime(null, NOW)).toBe('-');
    expect(shortDateTime('not a date', NOW)).toBe('not a date');
  });

  it('says how long ago something happened', () => {
    expect(timeAgo(new Date(NOW.getTime() - 20_000).toISOString(), NOW)).toBe('just now');
    expect(timeAgo(new Date(NOW.getTime() - 12 * 60_000).toISOString(), NOW)).toBe('12 min ago');
    expect(timeAgo(new Date(NOW.getTime() - 9 * 3_600_000).toISOString(), NOW)).toBe('9 h ago');
    expect(timeAgo(new Date(NOW.getTime() - 26 * 3_600_000).toISOString(), NOW)).toBe('1 day ago');
    expect(timeAgo(new Date(NOW.getTime() - 6 * 86_400_000).toISOString(), NOW)).toBe('6 days ago');
    expect(timeAgo(new Date(2026, 9, 1).toISOString(), NOW)).toBe('1 Oct');
    expect(timeAgo(undefined, NOW)).toBe('');
  });

  it('builds names and initials', () => {
    expect(firstName('Pieter Jansen')).toBe('Pieter');
    expect(initials('Sanne de Vries')).toBe('SV');
    expect(initials('Noor')).toBe('N');
    expect(initials('')).toBe('?');
  });

  it('gives every status a tone, and unknown values stay neutral', () => {
    expect(toneFor('picking')).toBe('blue');
    expect(toneFor('delivered')).toBe('green');
    expect(toneFor('dispatched')).toBe('orange');
    expect(toneFor('critical')).toBe('red');
    expect(toneFor('pending')).toBe('gray');
    expect(toneFor('something_new')).toBe('gray');
  });
});

describe('field labels', () => {
  it('spells abbreviations the way people read them', () => {
    expect(fieldLabel('sku')).toBe('SKU');
    expect(fieldLabel('image_url')).toBe('Image URL');
    expect(fieldLabel('weight_kg')).toBe('Weight (kg)');
    expect(fieldLabel('qty_reserved')).toBe('Qty reserved');
  });
});
