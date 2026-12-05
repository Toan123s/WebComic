import { apiClient } from './apiClient'
import type { UserProfile } from '../../types/auth'
import type { Category, Comic } from '../../types/comic'
import type {
  AdminDashboardSummary,
  AdminChapter,
  AdminChapterRevision,
  AdminComment,
  AdminAnalyticsPeriod,
  AdminAnalyticsSummary,
  AdminComicRevision,
  AdminModerationLog,
  AdminPage,
  AdminReport,
  AdminRole,
  AdminUserRoles,
} from '../../types/admin'

export interface AdminReportFilters {
  status?: string
  targetType?: string
  page?: number
  size?: number
}

export interface AdminModerationLogFilters {
  comicId?: number
  chapterId?: number
  moderatorId?: number
  action?: string
  page?: number
  size?: number
}

export interface CategoryPayload {
  name: string
  description: string
}

export const adminApi = {
  async getDashboard(): Promise<AdminDashboardSummary> {
    const { data } = await apiClient.get<AdminDashboardSummary>('/api/admin/dashboard')
    return data
  },

  async getAnalytics(
    period: AdminAnalyticsPeriod,
    page: number,
    size: number,
    query: string,
  ): Promise<AdminAnalyticsSummary> {
    const { data } = await apiClient.get<AdminAnalyticsSummary>('/api/admin/analytics', {
      params: { period, page, size, query: query || undefined },
    })
    return data
  },

  async getCurrentProfile(): Promise<UserProfile> {
    const { data } = await apiClient.get<UserProfile>('/api/users/me')
    return data
  },

  async updateCurrentProfile(payload: {
    username: string
    email: string
    displayName: string | null
    avatarUrl: string | null
    bio: string | null
  }): Promise<UserProfile> {
    const { data } = await apiClient.put<UserProfile>('/api/users/me', payload)
    return data
  },

  async getCategories(): Promise<Category[]> {
    const { data } = await apiClient.get<Category[]>('/api/categories')
    return data
  },

  async createCategory(payload: CategoryPayload): Promise<Category> {
    const { data } = await apiClient.post<Category>('/api/categories', payload)
    return data
  },

  async updateCategory(id: number, payload: Partial<CategoryPayload>): Promise<Category> {
    const { data } = await apiClient.patch<Category>(`/api/categories/${id}`, payload)
    return data
  },

  async deleteCategory(id: number): Promise<void> {
    await apiClient.delete(`/api/categories/${id}`)
  },

  async getPendingComics(): Promise<Comic[]> {
    const { data } = await apiClient.get<Comic[]>('/api/moderation/comics/pending')
    return data
  },

  async getApprovedComics(): Promise<Comic[]> {
    const { data } = await apiClient.get<Comic[]>('/api/moderation/comics/approved')
    return data
  },

  async approveComic(id: number): Promise<Comic> {
    const { data } = await apiClient.post<Comic>(`/api/moderation/comics/${id}/approve`)
    return data
  },

  async publishComic(id: number): Promise<Comic> {
    const { data } = await apiClient.patch<Comic>(`/api/comics/${id}/publish`)
    return data
  },

  async rejectComic(id: number, note: string): Promise<Comic> {
    const { data } = await apiClient.post<Comic>(
      `/api/moderation/comics/${id}/reject`,
      { note },
    )
    return data
  },

  async getPendingComicRevisions(): Promise<AdminComicRevision[]> {
    const { data } = await apiClient.get<AdminComicRevision[]>('/api/moderation/comic-revisions/pending')
    return data
  },

  async approveComicRevision(id: number): Promise<AdminComicRevision> {
    const { data } = await apiClient.post<AdminComicRevision>(
      `/api/moderation/comic-revisions/${id}/approve`,
    )
    return data
  },

  async rejectComicRevision(id: number, note: string): Promise<AdminComicRevision> {
    const { data } = await apiClient.post<AdminComicRevision>(
      `/api/moderation/comic-revisions/${id}/reject`,
      { note },
    )
    return data
  },

  async getPendingChapters(): Promise<AdminChapter[]> {
    const { data } = await apiClient.get<AdminChapter[]>('/api/moderation/chapters/pending')
    return data
  },

  async getApprovedChapters(): Promise<AdminChapter[]> {
    const { data } = await apiClient.get<AdminChapter[]>('/api/moderation/chapters/approved')
    return data
  },

  async approveChapter(id: number): Promise<AdminChapter> {
    const { data } = await apiClient.post<AdminChapter>(`/api/moderation/chapters/${id}/approve`)
    return data
  },

  async publishChapter(id: number): Promise<AdminChapter> {
    const { data } = await apiClient.post<AdminChapter>(`/api/chapters/${id}/publish`)
    return data
  },

  async rejectChapter(id: number, note: string): Promise<AdminChapter> {
    const { data } = await apiClient.post<AdminChapter>(`/api/moderation/chapters/${id}/reject`, { note })
    return data
  },

  async getPendingChapterRevisions(): Promise<AdminChapterRevision[]> {
    const { data } = await apiClient.get<AdminChapterRevision[]>('/api/moderation/chapter-revisions/pending')
    return data
  },

  async approveChapterRevision(id: number): Promise<AdminChapterRevision> {
    const { data } = await apiClient.post<AdminChapterRevision>(
      `/api/moderation/chapter-revisions/${id}/approve`,
    )
    return data
  },

  async rejectChapterRevision(id: number, note: string): Promise<AdminChapterRevision> {
    const { data } = await apiClient.post<AdminChapterRevision>(
      `/api/moderation/chapter-revisions/${id}/reject`,
      { note },
    )
    return data
  },

  async getPendingComments(): Promise<AdminComment[]> {
    const { data } = await apiClient.get<AdminComment[]>('/api/moderation/comments/pending')
    return data
  },

  async approveComment(id: number): Promise<AdminComment> {
    const { data } = await apiClient.post<AdminComment>(`/api/moderation/comments/${id}/approve`)
    return data
  },

  async rejectComment(id: number, note: string): Promise<AdminComment> {
    const { data } = await apiClient.post<AdminComment>(`/api/moderation/comments/${id}/reject`, { note })
    return data
  },

  async getReports(filters: AdminReportFilters): Promise<AdminPage<AdminReport>> {
    const { data } = await apiClient.get<AdminPage<AdminReport>>('/api/admin/reports', {
      params: filters,
    })
    return data
  },

  async updateReport(
    id: number,
    status: 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED',
    resolutionNote?: string,
  ): Promise<AdminReport> {
    const { data } = await apiClient.patch<AdminReport>(`/api/admin/reports/${id}`, {
      status,
      resolutionNote,
    })
    return data
  },

  async getModerationLogs(
    filters: AdminModerationLogFilters,
  ): Promise<AdminPage<AdminModerationLog>> {
    const { data } = await apiClient.get<AdminPage<AdminModerationLog>>(
      '/api/admin/moderation-logs',
      { params: filters },
    )
    return data
  },

  async getRoles(): Promise<AdminRole[]> {
    const { data } = await apiClient.get<AdminRole[]>('/api/admin/roles')
    return data
  },

  async getUserRoles(userId: number): Promise<AdminUserRoles> {
    const { data } = await apiClient.get<AdminUserRoles>(`/api/admin/users/${userId}/roles`)
    return data
  },

  async updateUserRoles(userId: number, roles: string[]): Promise<AdminUserRoles> {
    const { data } = await apiClient.put<AdminUserRoles>(`/api/admin/users/${userId}/roles`, {
      roles,
    })
    return data
  },

  async getUsers(): Promise<UserProfile[]> {
    const { data } = await apiClient.get<UserProfile[]>('/api/users')
    return data
  },

  async updateUser(
    id: number,
    payload: {
      username: string
      email: string
      displayName: string | null
      avatarUrl: string | null
      bio: string | null
    },
  ): Promise<UserProfile> {
    const { data } = await apiClient.put<UserProfile>(`/api/users/${id}`, payload)
    return data
  },

  async updateUserStatus(
    id: number,
    status: 'ACTIVE' | 'BANNED',
  ): Promise<UserProfile> {
    const { data } = await apiClient.patch<UserProfile>(`/api/users/${id}/status`, {
      status,
    })
    return data
  },

  async deleteUser(id: number): Promise<void> {
    await apiClient.delete(`/api/users/${id}`)
  },
}
