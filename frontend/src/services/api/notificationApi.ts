import { apiClient } from './apiClient'
import type { Notification, NotificationPage } from '../../types/social'

export const notificationApi = {
  async list(page = 0, size = 10): Promise<NotificationPage> {
    const { data } = await apiClient.get<NotificationPage>('/api/notifications', {
      params: { page, size },
    })
    return data
  },

  async getUnreadCount(): Promise<number> {
    const { data } = await apiClient.get<{ unreadCount: number }>(
      '/api/notifications/unread-count',
    )
    return data.unreadCount
  },

  async markRead(id: number): Promise<Notification> {
    const { data } = await apiClient.patch<Notification>(`/api/notifications/${id}/read`)
    return data
  },

  async markAllRead(): Promise<void> {
    await apiClient.patch('/api/notifications/read-all')
  },
}
