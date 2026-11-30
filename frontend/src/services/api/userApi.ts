import { apiClient } from './apiClient'
import type { UserProfile } from '../../types/auth'

export interface UpdateUserProfile {
  username: string
  email: string
  displayName: string | null
  avatarUrl: string | null
  bio: string | null
}

export const userApi = {
  async getById(id: number): Promise<UserProfile> {
    const { data } = await apiClient.get<UserProfile>(`/api/users/${id}`)
    return data
  },

  async update(id: number, profile: UpdateUserProfile): Promise<UserProfile> {
    const { data } = await apiClient.put<UserProfile>(`/api/users/${id}`, profile)
    return data
  },

  async uploadAvatar(file: File): Promise<UserProfile> {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await apiClient.post<UserProfile>(
      '/api/users/me/avatar',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    )
    return data
  },

  async removeAvatar(): Promise<void> {
    await apiClient.delete('/api/users/me/avatar')
  },
}
