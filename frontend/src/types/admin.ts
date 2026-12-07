import type { Category, Comic } from './comic'
import type { UserProfile } from './auth'

export interface AdminDashboardSummary {
  pendingComics: number
  pendingComicRevisions: number
  pendingChapters: number
  pendingChapterRevisions: number
  pendingComments: number
  openReports: number
  inProgressReports: number
}

export type AdminAnalyticsPeriod = 'TODAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS'

export interface AdminAnalyticsSummary {
  period: AdminAnalyticsPeriod
  fromDate: string
  toDate: string
  grossRevenueVnd: number
  paidOrderCount: number
  revenueTrend: Array<{
    date: string
    amountVnd: number
    paidOrderCount: number
  }>
  revenueByPlan: Array<{
    planCode: string
    amountVnd: number
    paidOrderCount: number
  }>
  totalUsers: number
  activeUsers: number
  bannedUsers: number
  inactiveUsers: number
  newUsers: number
  userRegistrationTrend: Array<{
    date: string
    registrations: number
  }>
  activeSubscribers: number
  subscriptionsByPlan: Array<{
    planCode: string
    activeSubscriptions: number
  }>
  users: AdminPage<AdminUserAnalyticsRow>
}

export interface AdminUserAnalyticsRow {
  userId: number
  username: string
  status: string
  registeredAt: string
  paidOrderCount: number
  amountPaidVnd: number
  lastPaidAt: string | null
}

export interface AdminPage<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface AdminReport {
  id: number
  reporterId: number
  reporterUsername: string
  targetType: string
  targetId: number
  reason: string
  description: string | null
  status: string
  handledById: number | null
  handledByUsername: string | null
  handledAt: string | null
  resolutionNote: string | null
  createdAt: string
}

export interface AdminModerationLog {
  id: number
  comicId: number | null
  comicTitle: string | null
  chapterId: number | null
  chapterTitle: string | null
  moderatorId: number
  moderatorUsername: string
  action: string
  note: string | null
  createdAt: string
}

export interface AdminRole {
  id: number
  name: string
  description: string | null
}

export interface AdminUserRoles {
  userId: number
  username: string
  roles: string[]
}

export interface AdminComment {
  id: number
  comicId: number | null
  anilistMediaId: number | null
  anilistTitle: string | null
  chapterId: number | null
  parentId: number | null
  userId: number
  username: string
  content: string
  status: string
  moderationReason: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminComicRevision {
  id: number
  comicId: number
  title: string
  description: string | null
  coverUrl: string | null
  publicationStatus: string
  status: string
  rejectReason: string | null
  submittedBy: string
  submittedAt: string
  reviewedBy: string | null
  reviewedAt: string | null
}

export interface AdminChapter {
  id: number
  comicId: number
  chapterNumber: number
  title: string
  status: string
  rejectReason: string | null
  pageCount: number | null
  viewCount: number | null
  publishedAt: string | null
  createdAt: string
}

export interface AdminChapterRevision {
  id: number
  chapterId: number
  chapterNumber: number
  title: string
  status: string
  rejectReason: string | null
  submittedBy: string
  submittedAt: string
  reviewedBy: string | null
  reviewedAt: string | null
  pages: Array<{
    id: number
    pageNumber: number
    imageUrl: string
    width: number | null
    height: number | null
    fileSize: number | null
  }>
}

export type AdminUser = UserProfile
export type AdminCategory = Category
export type AdminComic = Comic
