import type { ListMyNotifications, MarkNotificationRead } from '../ports/inbound/use-cases';
import type { NotificationGateway } from '../ports/outbound/notification-gateway.port';
import type { SessionStore } from '../session/session-store';
import { requireSession } from './access';

/** Every signed-in user can see their own notifications, whatever their role. */
export class ListMyNotificationsUseCase implements ListMyNotifications {
  constructor(private readonly gateway: NotificationGateway, private readonly session: SessionStore) {}
  async execute(options: Parameters<ListMyNotifications['execute']>[0]) {
    requireSession(this.session);
    return this.gateway.listMine(options ?? {});
  }
}

export class MarkNotificationReadUseCase implements MarkNotificationRead {
  constructor(private readonly gateway: NotificationGateway, private readonly session: SessionStore) {}
  async execute({ notificationId }: Parameters<MarkNotificationRead['execute']>[0]): Promise<void> {
    requireSession(this.session);
    await this.gateway.markRead(notificationId);
  }
}
