import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export const NOTIFICATION_CHANNELS = ['push', 'in_app'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export interface NotificationProps {
  user_id: number;
  alert_id: number;
  channel: NotificationChannel;
  sent_at: string;
  read_at: string | null;
}

export interface Notification extends NotificationProps {
  notification_id: number;
}

export const notificationDescriptor = defineEntity<Notification, NotificationProps>({
  name: 'notifications',
  label: 'Notification',
  idFields: ['notification_id'],
  mutability: 'full',
  schema: {
    user_id: field.fk({ immutable: true }),
    alert_id: field.fk({ immutable: true }),
    channel: field.enum(NOTIFICATION_CHANNELS, { default: 'in_app' }),
    sent_at: field.datetime({ default: 'now' }),
    read_at: field.datetime({ nullable: true }),
  },
  unique: [],
  references: {
    user_id: { entity: 'users', onDelete: 'cascade' },
    alert_id: { entity: 'stock-alerts', onDelete: 'cascade' },
  },
});
