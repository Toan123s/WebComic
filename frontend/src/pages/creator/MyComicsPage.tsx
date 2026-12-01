import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CoverImage } from '../../components/reader/CoverImage'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi } from '../../services/api/creatorApi'
import type { ComicSummary } from '../../types/comic'
import { formatCount } from '../../utils/media'
import { CreatorEmptyState, CreatorNotice, CreatorPage, CreatorStatus } from './CreatorComponents'
import './CreatorStudio.css'

export function MyComicsPage() {
  const [comics, setComics] = useState<ComicSummary[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [deletingComicId, setDeletingComicId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  const loadComics = useCallback(async () => {
    await Promise.resolve()
    setLoading(true)
    setError('')
    try {
      setComics(await creatorApi.listMyComics())
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(loadComics)
  }, [loadComics])

  const deleteComic = async (comic: ComicSummary) => {
    if (!window.confirm(
      `Xóa mềm truyện “${comic.title}”? Truyện sẽ không còn hiển thị công khai.`,
    )) {
      return
    }
    setDeletingComicId(comic.id)
    setActionError('')
    try {
      await creatorApi.deleteComic(comic.id)
      setComics((current) => current.filter((item) => item.id !== comic.id))
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setDeletingComicId(null)
    }
  }

  const filteredComics = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return comics.filter((comic) => {
      const matchesSearch = !query || comic.title.toLocaleLowerCase().includes(query)
      const matchesStatus = !status || comic.publicationStatus === status
      return matchesSearch && matchesStatus
    })
  }, [comics, search, status])

  return (
    <CreatorPage
      actions={
        <Link className="creator-button creator-button--primary" to="/studio/comics/new">
          + Tạo truyện
        </Link>
      }
      description="Các tác phẩm được lấy từ tài khoản tác giả đang đăng nhập."
      eyebrow="Creator Studio"
      title="Truyện của tôi"
    >
      {loading ? (
        <Loading label="Đang tải danh sách truyện..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => void loadComics()} />
      ) : comics.length === 0 ? (
        <CreatorEmptyState
          actionLabel="Tạo truyện đầu tiên"
          actionTo="/studio/comics/new"
          description="Khi bạn tạo truyện, danh sách quản lý sẽ xuất hiện ở đây."
          title="Bạn chưa có tác phẩm nào"
        />
      ) : (
        <section className="creator-panel">
          {actionError && <CreatorNotice tone="error">{actionError}</CreatorNotice>}
          <div className="creator-panel__heading creator-comics-toolbar">
            <div>
              <h2>{formatCount(comics.length)} tác phẩm</h2>
              <p>Lọc danh sách theo tên truyện hoặc trạng thái phát hành.</p>
            </div>
            <div className="creator-comics-filters">
              <label>
                <span className="sr-only">Tìm truyện của tôi</span>
                <input
                  className="creator-search"
                  maxLength={100}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm tên truyện"
                  type="search"
                  value={search}
                />
              </label>
              <label>
                <span className="sr-only">Lọc theo trạng thái phát hành</span>
                <select
                  className="creator-filter"
                  onChange={(event) => setStatus(event.target.value)}
                  value={status}
                >
                  <option value="">Mọi trạng thái</option>
                  <option value="ONGOING">Đang phát hành</option>
                  <option value="COMPLETED">Hoàn thành</option>
                  <option value="HIATUS">Tạm ngưng</option>
                </select>
              </label>
            </div>
          </div>
          {filteredComics.length === 0 ? (
            <CreatorEmptyState
              description={`Không có truyện nào khớp với “${search}” và bộ lọc đã chọn.`}
              title="Không tìm thấy kết quả"
            />
          ) : (
            <div className="creator-comic-grid">
              {filteredComics.map((comic) => (
                <article className="creator-comic-card" key={comic.id}>
                  <div className="creator-comic-card__art">
                    <CoverImage className="creator-comic-card__cover" src={comic.coverUrl} title={comic.title} />
                    <CreatorStatus value={comic.publicationStatus} />
                  </div>
                  <div className="creator-comic-card__content">
                    <h2 title={comic.title}>{comic.title}</h2>
                    <p className="creator-comic-card__slug">/{comic.slug}</p>
                    <div className="creator-comic-card__metrics">
                      <span>{formatCount(comic.viewCount)} lượt xem</span>
                      <span>
                        {comic.ratingAvg === null
                          ? 'Chưa có đánh giá'
                          : `★ ${comic.ratingAvg.toFixed(1)} · ${formatCount(comic.ratingCount)} đánh giá`}
                      </span>
                    </div>
                    <div className="creator-comic-card__actions">
                      <Link className="creator-button creator-button--primary" to={`/studio/comics/${comic.id}/edit`}>
                        Chỉnh sửa
                      </Link>
                      <Link className="creator-button" to={`/studio/chapters/new?comicId=${comic.id}`}>
                        Thêm chương
                      </Link>
                      <button
                        className="creator-button creator-button--danger"
                        disabled={deletingComicId === comic.id}
                        onClick={() => void deleteComic(comic)}
                        type="button"
                      >
                        {deletingComicId === comic.id ? 'Đang xóa...' : 'Xóa truyện'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </CreatorPage>
  )
}
