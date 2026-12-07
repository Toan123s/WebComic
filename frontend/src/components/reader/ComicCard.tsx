import { Link } from 'react-router-dom'
import type { ComicSummary } from '../../types/comic'
import { formatCount } from '../../utils/media'
import { CoverImage } from './CoverImage'

const publicationBadges: Record<string, { label: string; tone: string }> = {
  COMPLETED: { label: 'HOÀN THÀNH', tone: 'is-free' },
  ONGOING: { label: 'ĐANG RA', tone: 'is-ongoing' },
  HIATUS: { label: 'TẠM NGƯNG', tone: 'is-member' },
}

export function ComicCard({ comic }: { comic: ComicSummary }) {
  const badge = publicationBadges[comic.publicationStatus] ?? {
    label: comic.publicationStatus,
    tone: 'is-ongoing',
  }

  return (
    <article className="comic-card">
      <Link
        aria-label={`Xem truyện ${comic.title}`}
        className="comic-card-cover-link"
        to={`/comics/${comic.id}`}
      >
        <CoverImage className="comic-card-cover" src={comic.coverUrl} title={comic.title} />
        <span aria-hidden="true" className="book-border" />
        <span className={`comic-status-tag ${badge.tone}`}>
          {badge.label}
        </span>
      </Link>
      <div className="comic-card-copy">
        <Link className="comic-card-title" to={`/comics/${comic.id}`}>
          {comic.title}
        </Link>
        <span className="comic-card-author">{comic.authorName || 'Tác giả ẩn danh'}</span>
        <div className="comic-card-meta">
          <span className="rating-mark">★ {comic.ratingAvg?.toFixed(1) ?? '—'}</span>
          <span>{formatCount(comic.viewCount)} lượt đọc</span>
        </div>
      </div>
    </article>
  )
}
