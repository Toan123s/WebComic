import { apiClient } from './apiClient'
import type { Follow, FollowPage } from '../../types/social'

export interface FollowRequest {
  targetType: 'COMIC' | 'CREATOR' | 'ANILIST'
  targetId: number
  notifyEnabled?: boolean
  targetName?: string
  targetImageUrl?: string | null
}

export interface FollowFilters {
  targetType?: Follow['targetType']
  page?: number
  size?: number
}

export const followApi = {
  async list(page = 0, size = 20, targetType?: Follow['targetType']): Promise<FollowPage> {
    const { data } = await apiClient.get<FollowPage>('/api/follows', {
      params: { page, size, targetType },
    })
    return data
  },

  async create(request: FollowRequest): Promise<Follow> {
    const { data } = await apiClient.post<Follow>('/api/follows', request)
    return data
  },

  async updateNotifications(id: number, notifyEnabled: boolean): Promise<Follow> {
    const { data } = await apiClient.patch<Follow>(`/api/follows/${id}`, {
      notifyEnabled,
    })
    return data
  },

  async remove(id: number): Promise<void> {
    await apiClient.delete(`/api/follows/${id}`)
  },
}
