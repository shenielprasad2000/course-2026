/**
 * Display wording for the UI. Pure functions (no React) so they can be unit-tested.
 * They only change what is shown, never a stored or sent value.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SPECIAL: Record<string, string> = {
  warehouse_staff: 'Warehouse staff',
  in_use: 'In use',
  out_of_service: 'Out of service',
  in_app: 'In app',
  in_progress: 'In progress',
  qr: 'QR',
};

/** `in_use` -> "In use", `RECEIPT` -> "Receipt", `warehouse_staff` -> "Warehouse staff". */
export function labelOf(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (raw === '') return '';
  const key = raw.toLowerCase();
  if (SPECIAL[key]) return SPECIAL[key] as string;
  const text = key.replace(/[_-]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function parse(iso: unknown): Date | null {
  if (iso === null || iso === undefined || iso === '') return null;
  const date = new Date(String(iso));
  return Number.isNaN(date.getTime()) ? null : date;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const sameDay = (a: Date, b: Date): boolean => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Today 07:12", "Yesterday 18:03", "5 Nov 12:14", "5 Nov 2025 12:14". */
export function shortDateTime(iso: unknown, now: Date = new Date()): string {
  const date = parse(iso);
  if (!date) return iso === null || iso === undefined || iso === '' ? '-' : String(iso);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (sameDay(date, now)) return `Today ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return `Yesterday ${time}`;
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? `${day} ${time}` : `${day} ${date.getFullYear()} ${time}`;
}

/** "just now", "12 min ago", "9 h ago", "6 days ago", then a date. */
export function timeAgo(iso: unknown, now: Date = new Date()): string {
  const date = parse(iso);
  if (!date) return '';
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return '1 day ago';
  if (days < 7) return `${days} days ago`;
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? '';
}

export function initials(fullName: string | null | undefined): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.charAt(0) ?? '' : '';
  return (first + last).toUpperCase();
}

/** "Customer" for `customer_id`, "Qty on hand" for `qty_on_hand`. */
export function fieldLabel(name: string): string {
  const base = name.replace(/_id$/, '');
  const text = base.replace(/_/g, ' ')
    .replace(/\bsku\b/g, 'SKU')
    .replace(/\burl\b/g, 'URL')
    .replace(/ kg$/, ' (kg)')
    .replace(/\bqty\b/g, 'qty');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export type Tone = 'gray' | 'blue' | 'green' | 'orange' | 'red' | 'indigo';

/** Pill tone for status-like values ("picking", "critical", "RECEIPT"). Text is always shown too. */
export function toneFor(value: string): Tone {
  switch (value.toLowerCase()) {
    case 'active': case 'available': case 'received': case 'delivered': case 'resolved': case 'closed': case 'completed':
    case 'receipt': case 'in_app': case 'in_stock':
      return 'green';
    case 'picking': case 'receiving': case 'in_progress': case 'in_use': case 'info': case 'transfer': case 'push':
      return 'blue';
    case 'warning': case 'acknowledged': case 'maintenance': case 'dispatched': case 'dispatch': case 'open': case 'low':
      return 'orange';
    case 'critical': case 'cancelled': case 'out_of_service': case 'discontinued':
      return 'red';
    default:
      return 'gray';
  }
}
