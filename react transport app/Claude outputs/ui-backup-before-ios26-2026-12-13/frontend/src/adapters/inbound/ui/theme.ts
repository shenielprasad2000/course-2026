import { StyleSheet } from 'react-native';

export const colors = {
  primary: '#0B5FFF',
  primaryDark: '#0847BF',
  background: '#F3F5F9',
  surface: '#FFFFFF',
  text: '#16202E',
  muted: '#667085',
  border: '#D9DEE7',
  danger: '#C62828',
  warning: '#B26A00',
  success: '#1B7F3B',
  info: '#0B5FFF',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const text = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  heading: { fontSize: 17, fontWeight: '600', color: colors.text },
  body: { fontSize: 15, color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  label: { fontSize: 13, fontWeight: '600', color: colors.muted },
});

/** Badge colour for status-like values ("open", "critical", "RECEIPT"...). */
export function toneFor(value: string): string {
  switch (value.toLowerCase()) {
    case 'active': case 'available': case 'received': case 'delivered': case 'resolved': case 'closed': case 'receipt': case 'in_app':
      return colors.success;
    case 'warning': case 'acknowledged': case 'in_progress': case 'in_use': case 'maintenance': case 'receiving': case 'picking':
    case 'expected': case 'pending': case 'adjustment': case 'transfer': case 'push':
      return colors.warning;
    case 'critical': case 'open': case 'cancelled': case 'inactive': case 'out_of_service': case 'discontinued': case 'dispatch':
      return colors.danger;
    default:
      return colors.info;
  }
}
