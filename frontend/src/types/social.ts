export interface Comment {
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

export interface Follow {
  id: number
  targetType: 'COMIC' | 'CREATOR' | 'ANILIST'
  targetId: number
  targetName: string
  targetImageUrl: string | null
  notifyEnabled: boolean
  createdAt: string
}

export interface FollowPage {
  content: Follow[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface Rating {
  comicId: number | null
  anilistMediaId: number | null
  score: number | null
  review: string | null
  ratingAvg: number
  ratingCount: number
  updatedAt: string | null
}

export type ReportTargetType = 'COMIC' | 'CHAPTER' | 'COMMENT'
export type ReportReason = 'SPAM' | 'INAPPROPRIATE' | 'COPYRIGHT' | 'OTHER'

export interface Report {
  id: number
  reporterId: number
  reporterUsername: string
  targetType: ReportTargetType
  targetId: number
  reason: ReportReason
  description: string | null
  status: string
  handledById: number | null
  handledByUsername: string | null
  handledAt: string | null
  resolutionNote: string | null
  createdAt: string
}

export interface Notification {
  id: number
  type: 'NEW_CHAPTER'
  chapterId: number
  chapterTitle: string | null
  comicId: number
  comicTitle: string
  createdAt: string
  readAt: string | null
}

export interface NotificationPage {
  content: Notification[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  unreadCount: number
}
