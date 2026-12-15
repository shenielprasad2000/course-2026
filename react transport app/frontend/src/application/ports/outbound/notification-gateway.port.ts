import type { NotificationView, Page } from '../../../domain';

export interface NotificationGateway {
  listMine(options?: { unreadOnly?: boolean; limit?: number; offset?: number }): Promise<Page<NotificationView>>;
  markRead(notificationId: number): Promise<void>;
}
