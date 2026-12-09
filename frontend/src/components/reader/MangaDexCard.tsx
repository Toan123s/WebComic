import { Link } from 'react-router-dom'
import { MangaDexCoverImage } from './MangaDexCoverImage'
import type { MangaDexManga } from '../../types/mangadex'

const statusLabels: Record<string, string> = {
  ongoing: 'ĐANG RA',
  completed: 'HOÀN THÀNH',
  hiatus: 'TẠM NGƯNG',
  cancelled: 'ĐÃ HỦY',
}

export function MangaDexCard({
  manga,
  className = '',
}: {
  manga: MangaDexManga
  className?: string
}) {
  return (
    <article className={`comic-card ${className}`.trim()}>
      <Link
        aria-label={`Xem danh sách chương ${manga.title}`}
        className="comic-card-cover-link"
        to={`/mangadex/${manga.id}`}
      >
        <MangaDexCoverImage className="comic-card-cover" manga={manga} />
        <span aria-hidden="true" className="book-border" />
        <span className="comic-status-tag is-ongoing">
          {statusLabels[manga.status] ?? 'CÓ CHAPTER'}
        </span>
      </Link>
      <div className="comic-card-copy">
        <Link className="comic-card-title" to={`/mangadex/${manga.id}`}>
          {manga.title}
        </Link>
        <span className="comic-card-author">
          {manga.nativeTitle !== manga.title ? manga.nativeTitle : 'MangaDex'}
        </span>
        <div className="comic-card-meta">
          <span>{manga.year > 0 ? manga.year : 'Chưa rõ năm'}</span>
          <span>Chapter khả dụng</span>
        </div>
      </div>
    </article>
  )
}
