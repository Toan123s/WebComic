import { Link } from 'react-router-dom'
import type { AniListMedia } from '../../types/anilist'
import { formatCount } from '../../utils/media'
import { ANILIST_GENRE_LABELS, formatAniListScore } from '../../utils/wakaCatalog'
import { CoverImage } from './CoverImage'

const badgeByStatus: Record<string, { label: string; tone: string }> = {
  FINISHED: { label: 'HOÀN THÀNH', tone: 'is-free' },
  RELEASING: { label: 'ĐANG RA', tone: 'is-ongoing' },
  HIATUS: { label: 'TẠM NGƯNG', tone: 'is-member' },
  NOT_YET_RELEASED: { label: 'SẮP RA MẮT', tone: 'is-member' },
  CANCELLED: { label: 'ĐÃ HỦY', tone: 'is-member' },
}

export function AniListCard({ media }: { media: AniListMedia }) {
  const badge = badgeByStatus[media.status ?? ''] ?? { label: 'MANGA', tone: 'is-ongoing' }
  const genreLabel = media.genres
    .slice(0, 2)
    .map((genre) => ANILIST_GENRE_LABELS[genre] ?? genre)
    .join(', ')

  return (
    <article className="comic-card anilist-card">
      <Link
        aria-label={`Xem thông tin ${media.title}`}
        className="comic-card-cover-link"
        to={`/anilist/${media.id}`}
      >
        <CoverImage className="comic-card-cover" src={media.coverUrl} title={media.title} />
        <span aria-hidden="true" className="book-border" />
        <span className={`comic-status-tag ${badge.tone}`}>{badge.label}</span>
      </Link>
      <div className="comic-card-copy">
        <Link className="comic-card-title" to={`/anilist/${media.id}`}>
          {media.title}
        </Link>
        <span className="comic-card-author">
          {media.authors.join(', ') || genreLabel || 'Manga AniList'}
        </span>
        <div className="comic-card-meta">
          <span className="rating-mark">★ {formatAniListScore(media.averageScore)}</span>
          <span>
            {media.popularity ? `${formatCount(media.popularity)} lượt theo dõi` : (media.releaseYear ?? 'AniList')}
          </span>
        </div>
      </div>
    </article>
  )
}
