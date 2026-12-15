import { can } from '../../domain';
import type { DashboardSummary, GetDashboard } from '../ports/inbound/use-cases';
import type { EntityRepository } from '../ports/outbound/entity-repository.port';
import type { NotificationGateway } from '../ports/outbound/notification-gateway.port';
import type { SessionStore } from '../session/session-store';
import { requireSession } from './access';

/** Home-screen numbers. Each section degrades to null on its own so one failure never blanks the screen. */
export class GetDashboardUseCase implements GetDashboard {
  constructor(
    private readonly repo: EntityRepository,
    private readonly notifications: NotificationGateway,
    private readonly session: SessionStore,
  ) {}

  async execute(): Promise<DashboardSummary> {
    const { role } = requireSession(this.session);
    const [alerts, unread] = await Promise.allSettled([
      can(role, 'stock-alerts', 'read')
        ? this.repo.list('stock-alerts', { filters: { status: 'open' }, limit: 5, sort: 'alert_id', order: 'desc' })
        : Promise.reject(new Error('not allowed')),
      this.notifications.listMine({ unreadOnly: true, limit: 1 }),
    ]);
    return {
      openAlerts: alerts.status === 'fulfilled' ? { total: alerts.value.total, latest: alerts.value.items } : null,
      unreadNotifications: unread.status === 'fulfilled' ? unread.value.total : null,
    };
  }
}
