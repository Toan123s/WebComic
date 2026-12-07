import type { AniListSort } from '../types/anilist'

export interface WakaGenreOption {
  aniListGenre: string
  label: string
  keywords: string[]
}

export const WAKA_GENRE_OPTIONS: WakaGenreOption[] = [
  { aniListGenre: 'Action', label: 'Hành động', keywords: ['hành động', 'action', 'võ thuật'] },
  { aniListGenre: 'Romance', label: 'Ngôn tình / Lãng mạn', keywords: ['ngôn tình', 'lãng mạn', 'tình cảm', 'romance'] },
  { aniListGenre: 'Fantasy', label: 'Giả tưởng', keywords: ['fantasy', 'giả tưởng', 'huyền huyễn', 'xuyên không', 'trọng sinh'] },
  { aniListGenre: 'Comedy', label: 'Hài hước', keywords: ['hài', 'hài hước', 'comedy'] },
  { aniListGenre: 'Slice of Life', label: 'Học đường / Đời thường', keywords: ['học đường', 'đời thường', 'slice of life'] },
  { aniListGenre: 'Horror', label: 'Linh dị / Kinh dị', keywords: ['linh dị', 'kinh dị', 'horror'] },
  { aniListGenre: 'Mystery', label: 'Bí ẩn', keywords: ['bí ẩn', 'trinh thám', 'mystery'] },
  { aniListGenre: 'Adventure', label: 'Phiêu lưu', keywords: ['phiêu lưu', 'adventure'] },
  { aniListGenre: 'Drama', label: 'Kịch tính', keywords: ['kịch tính', 'drama', 'tâm lý'] },
  { aniListGenre: 'Supernatural', label: 'Siêu nhiên', keywords: ['siêu nhiên', 'supernatural'] },
  { aniListGenre: 'Sci-Fi', label: 'Khoa học viễn tưởng', keywords: ['sci-fi', 'khoa học'] },
  { aniListGenre: 'Sports', label: 'Thể thao', keywords: ['thể thao', 'sports'] },
]

export const WAKA_RANKING_TABS: Array<{ sort: AniListSort; label: string }> = [
  { sort: 'TRENDING_DESC', label: 'Thịnh hành' },
  { sort: 'POPULARITY_DESC', label: 'Đọc nhiều nhất' },
  { sort: 'SCORE_DESC', label: 'Đánh giá cao' },
  { sort: 'UPDATED_AT_DESC', label: 'Mới cập nhật' },
]

export const ANILIST_GENRE_LABELS: Record<string, string> = Object.fromEntries(
  WAKA_GENRE_OPTIONS.map((option) => [option.aniListGenre, option.label]),
)

export function formatAniListScore(score: number | null | undefined): string {
  if (!score || score <= 0) return '—'
  return (score / 20).toFixed(1)
}

export function formatAniListRelativeTime(updatedAt: number | null | undefined): string {
  if (!updatedAt || updatedAt <= 0) return 'Mới cập nhật'
  const diffSeconds = Math.max(0, Math.floor(Date.now() / 1000) - updatedAt)
  if (diffSeconds < 3600) {
    return `${Math.max(1, Math.floor(diffSeconds / 60))} phút trước`
  }
  if (diffSeconds < 86400) {
    return `${Math.floor(diffSeconds / 3600)} giờ trước`
  }
  const days = Math.floor(diffSeconds / 86400)
  if (days < 30) {
    return `${days} ngày trước`
  }
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(updatedAt * 1000))
}
