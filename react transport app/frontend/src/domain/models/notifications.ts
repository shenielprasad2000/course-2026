import type { EntityRecord } from './common';

export interface NotificationView extends EntityRecord {
  readonly notification_id: number;
  readonly read_at: string | null;
  readonly sent_at: string;
  readonly alert: EntityRecord | null;
}
