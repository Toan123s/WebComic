import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CoverImage } from '../../components/reader/CoverImage'
import { useAuth } from '../../hooks/useAuth'
import { chapterApi } from '../../services/api/chapterApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi } from '../../services/api/creatorApi'
import type { Chapter } from '../../types/chapter'
import type { ComicSummary } from '../../types/comic'
import { formatCount } from '../../utils/media'
import {
  CreatorEmptyState,
  CreatorPage,
  CreatorPanel,
  CreatorStatus,
} from './CreatorComponents'
import './CreatorStudio.css'

interface DashboardComic extends ComicSummary {
  chapters: Chapter[]
}

export function CreatorDashboardPage() {
  const { session } = useAuth()
  const [comics, setComics] = useState<DashboardComic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    await Promise.resolve()
    setLoading(true)
    setError('')
    try {
      const ownedComics = await creatorApi.listMyComics()
      const results = await Promise.all(
        ownedComics.map(async (comic) => ({
          ...comic,
          chapters: await chapterApi.listByComic(comic.id),
        })),
      )
      setComics(results)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(loadDashboard)
  }, [loadDashboard])

  const chapterCount = comics.reduce((total, comic) => total + comic.chapters.length, 0)
  const publishedChapterCount = comics.reduce(
    (total, comic) => total + comic.chapters.filter((chapter) => chapter.status === 'PUBLISHED').length,
    0,
  )
  const pendingChapterCount = comics.reduce(
    (total, comic) => total + comic.chapters.filter((chapter) => chapter.status === 'PENDING').length,
    0,
  )
  const displayedComics = comics.slice(0, 5)

  return (
    <CreatorPage
      actions={
        <>
          <Link className="creator-button" to="/studio/comics">Tất cả truyện</Link>
          <Link className="creator-button" to="/studio/chapters/new">+ Tạo chương</Link>
          <Link className="creator-button creator-button--primary" to="/studio/comics/new">
            + Tạo truyện
          </Link>
        </>
      }
      description="Theo dõi tác phẩm và tiếp tục công việc sáng tác của bạn."
      eyebrow="Creator Studio"
      title={`Chào mừng trở lại, ${session?.displayName || session?.username || 'tác giả'}`}
    >
      {loading ? (
        <Loading label="Đang tải dữ liệu Studio..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => void loadDashboard()} />
      ) : (
        <>
          <section aria-label="Thống kê sáng tác" className="creator-stats">
            <article className="creator-stat">
              <span>Tổng số truyện</span>
              <strong>{formatCount(comics.length)}</strong>
              <small>Truyện thuộc tài khoản của bạn</small>
            </article>
            <article className="creator-stat">
              <span>Tổng số chương</span>
              <strong>{formatCount(chapterCount)}</strong>
              <small>Tổng chương trong các truyện</small>
            </article>
            <article className="creator-stat">
              <span>Chương đã xuất bản</span>
              <strong>{formatCount(publishedChapterCount)}</strong>
              <small>Đang hiển thị cho độc giả</small>
            </article>
            <article className="creator-stat">
              <span>Chờ kiểm duyệt</span>
              <strong>{formatCount(pendingChapterCount)}</strong>
              <small>Chương đã gửi lên duyệt</small>
            </article>
          </section>

          <CreatorPanel
            description="Các tác phẩm được tải từ tài khoản tác giả đang đăng nhập."
            heading="Tác phẩm của bạn"
            action={<Link className="creator-button" to="/studio/comics">Quản lý truyện</Link>}
          >
            {comics.length === 0 ? (
              <CreatorEmptyState
                actionLabel="Tạo truyện đầu tiên"
                actionTo="/studio/comics/new"
                description="Các tác phẩm của bạn sẽ xuất hiện tại đây sau khi được tạo."
                title="Chưa có truyện nào"
              />
            ) : (
              <div className="creator-list">
                {displayedComics.map((comic) => (
                  <article className="creator-row" key={comic.id}>
                    <CoverImage className="creator-row__cover" src={comic.coverUrl} title={comic.title} />
                    <div className="creator-row__body">
                      <h3 className="creator-row__title">{comic.title}</h3>
                      <div className="creator-row__meta">
                        <span>{formatCount(comic.chapters.length)} chương</span>
                        <span>{formatCount(comic.viewCount)} lượt xem</span>
                        <CreatorStatus value={comic.publicationStatus} />
                      </div>
                    </div>
                    <div className="creator-row__actions">
                      <Link className="creator-button" to={`/studio/comics/${comic.id}/edit`}>
                        Chỉnh sửa
                      </Link>
                      <Link className="creator-button creator-button--primary" to={`/studio/chapters/new?comicId=${comic.id}`}>
                        Thêm chương
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </CreatorPanel>
        </>
      )}

      <CreatorPanel
        description="Tình trạng tính năng được hiển thị rõ ràng; chưa có nội dung AI giả lập."
        heading="Trợ lý kịch bản"
        action={<Link className="creator-button" to="/studio/ai">Xem trạng thái</Link>}
      >
        <p className="creator-help">Trợ lý AI chưa được kết nối. Khi dịch vụ sẵn sàng, tính năng sẽ xuất hiện tại đây.</p>
      </CreatorPanel>
    </CreatorPage>
  )
}
