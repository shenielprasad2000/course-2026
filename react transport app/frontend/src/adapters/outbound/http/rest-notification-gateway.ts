import type { NotificationGateway } from '../../../application';
import type { NotificationView, Page } from '../../../domain';
import type { HttpClient } from './http-client';

export class RestNotificationGateway implements NotificationGateway {
  constructor(private readonly http: HttpClient) {}

  async listMine(options: { unreadOnly?: boolean; limit?: number; offset?: number } = {}): Promise<Page<NotificationView>> {
    const { data, meta } = await this.http.request<NotificationView[]>({
      method: 'GET',
      path: '/notifications/mine',
      query: { unread: options.unreadOnly ? 'true' : undefined, limit: options.limit, offset: options.offset },
    });
    const items = data ?? [];
    return { items, total: meta?.total ?? items.length, limit: meta?.limit ?? items.length, offset: meta?.offset ?? 0 };
  }

  async markRead(notificationId: number): Promise<void> {
    await this.http.request({ method: 'POST', path: `/notifications/${notificationId}/read` });
  }
}
