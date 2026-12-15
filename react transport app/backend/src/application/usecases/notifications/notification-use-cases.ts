import type { Notification } from '../../../domain/entities';
import { ForbiddenError, NotFoundError } from '../../../domain/shared/errors';
import type {
  ListMyNotificationsUseCase, MarkNotificationReadUseCase, NotificationView,
} from '../../ports/inbound/app-use-cases';
import type { Page } from '../../ports/inbound/use-case';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { Clock } from '../../ports/outbound/services.ports';
import type { UnitOfWork } from '../../ports/outbound/unit-of-work.port';
import { pageParams, unique } from '../params';

/** Every signed-in user can read and mark their own notifications, whatever their role. */
export class ListMyNotifications implements ListMyNotificationsUseCase {
  constructor(private readonly repositories: RepositoryMap) {}

  async execute({ actor, unreadOnly, limit, offset }: Parameters<ListMyNotificationsUseCase['execute']>[0]): Promise<Page<NotificationView>> {
    const where = { user_id: actor.userId, ...(unreadOnly ? { read_at: null } : {}) };
    const page = pageParams(limit, offset);
    const repo = this.repositories.notifications;
    const [rows, total] = await Promise.all([
      repo.findMany({ where, ...page, orderBy: { field: 'notification_id', direction: 'desc' } }),
      repo.count({ where }),
    ]);
    const alerts = rows.length === 0
      ? []
      : await this.repositories['stock-alerts'].findMany({ where: { alert_id: unique(rows.map((n) => n.alert_id)) } });
    const alertById = new Map(alerts.map((a) => [a.alert_id, a]));
    return { items: rows.map((n) => ({ ...n, alert: alertById.get(n.alert_id) ?? null })), total, ...page };
  }
}

export class MarkNotificationRead implements MarkNotificationReadUseCase {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  execute({ actor, id }: Parameters<MarkNotificationReadUseCase['execute']>[0]): Promise<Notification> {
    return this.unitOfWork.run(async () => {
      const notification = await this.repositories.notifications.findById(id);
      if (!notification) throw new NotFoundError('Notification', id);
      if (notification.user_id !== actor.userId) throw new ForbiddenError('This notification belongs to another user');
      if (notification.read_at !== null) return notification;
      return this.repositories.notifications.update({ ...notification, read_at: this.clock.now() });
    });
  }
}
