import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CoverImage } from '../../components/reader/CoverImage'
import { chapterApi } from '../../services/api/chapterApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { creatorApi } from '../../services/api/creatorApi'
import type { Chapter } from '../../types/chapter'
import type { ComicSummary } from '../../types/comic'
import { formatCount } from '../../utils/media'
import { CreatorEmptyState, CreatorNotice, CreatorPage, CreatorStatus } from './CreatorComponents'
import { formatCreatorStatus } from './creatorUtils'
import './CreatorStudio.css'

interface CreatorChapterRow {
  comic: ComicSummary
  chapter: Chapter
}

const chapterStatuses = ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'PUBLISHED']

export function CreatorChaptersPage() {
  const [rows, setRows] = useState<CreatorChapterRow[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [deletingChapterId, setDeletingChapterId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  const loadChapters = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const comics = await creatorApi.listMyComics()
      const comicChapters = await Promise.all(comics.map(async (comic) => ({
        comic,
        chapters: await chapterApi.listByComic(comic.id),
      })))
      const chapterRows = comicChapters.flatMap(({ comic, chapters }) =>
        chapters.map((chapter) => ({ comic, chapter })),
      )
      chapterRows.sort((left, right) =>
        new Date(right.chapter.createdAt).getTime() - new Date(left.chapter.createdAt).getTime(),
      )
      setRows(chapterRows)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(loadChapters)
  }, [loadChapters])

  const deleteChapter = async (chapter: Chapter) => {
    const message = chapter.status === 'PUBLISHED'
      ? 'Ẩn mềm chapter này khỏi độc giả? Bản ghi vẫn được giữ lại.'
      : 'Xóa chapter nháp này cùng các trang ảnh đã tải lên?'
    if (!window.confirm(message)) return

    setDeletingChapterId(chapter.id)
    setActionError('')
    try {
      await creatorApi.deleteChapter(chapter.id)
      setRows((current) => current.filter((row) => row.chapter.id !== chapter.id))
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setDeletingChapterId(null)
    }
  }

  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return rows.filter(({ comic, chapter }) => {
      const matchesStatus = !status || chapter.status === status
      const matchesSearch = !query || [
        comic.title,
        chapter.title ?? '',
        String(chapter.chapterNumber),
      ].some((value) => value.toLocaleLowerCase().includes(query))
      return matchesStatus && matchesSearch
    })
  }, [rows, search, status])

  return (
    <CreatorPage
      actions={
        <>
          <Link className="creator-button" to="/studio/comics">Quản lý truyện</Link>
          <Link className="creator-button creator-button--primary" to="/studio/chapters/new">+ Tạo chương</Link>
        </>
      }
      description="Tìm và tiếp tục chỉnh sửa các chương thuộc những truyện bạn quản lý."
      eyebrow="Creator Studio"
      title="Quản lý chương"
    >
      {loading ? (
        <Loading label="Đang tải danh sách chương..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => void loadChapters()} />
      ) : rows.length === 0 ? (
        <CreatorEmptyState
          actionLabel="Tạo truyện"
          actionTo="/studio/comics/new"
          description="Các chương bạn tạo sẽ xuất hiện ở đây. Hãy bắt đầu bằng việc tạo một truyện."
          title="Chưa có chương nào"
        />
      ) : (
        <section className="creator-panel">
          <header className="creator-panel__heading creator-chapters-toolbar">
            <div>
              <h2>{formatCount(rows.length)} chương</h2>
              <p>Danh sách được tổng hợp từ các truyện của bạn.</p>
            </div>
            <div className="creator-chapters-filters">
              <label>
                <span className="sr-only">Tìm chương</span>
                <input
                  className="creator-search"
                  maxLength={120}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm truyện hoặc chương"
                  type="search"
                  value={search}
                />
              </label>
              <label>
                <span className="sr-only">Lọc theo trạng thái</span>
                <select
                  className="creator-filter"
                  onChange={(event) => setStatus(event.target.value)}
                  value={status}
                >
                  <option value="">Mọi trạng thái</option>
                  {chapterStatuses.map((chapterStatus) => (
                    <option key={chapterStatus} value={chapterStatus}>
                      {formatCreatorStatus(chapterStatus)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </header>
          {actionError && <CreatorNotice tone="error">{actionError}</CreatorNotice>}
          {filteredRows.length === 0 ? (
            <CreatorEmptyState
              description="Thử đổi từ khóa hoặc trạng thái lọc."
              title="Không tìm thấy chương phù hợp"
            />
          ) : (
            <div className="creator-list creator-chapters-list">
              {filteredRows.map(({ comic, chapter }) => (
                <article className="creator-row creator-chapter-row" key={chapter.id}>
                  <CoverImage className="creator-row__cover" src={comic.coverUrl} title={comic.title} />
                  <div className="creator-row__body">
                    <p className="creator-chapter-comic">{comic.title}</p>
                    <h3 className="creator-row__title">
                      Chương {chapter.chapterNumber}{chapter.title ? ` · ${chapter.title}` : ''}
                    </h3>
                    <div className="creator-row__meta">
                      <CreatorStatus value={chapter.status} />
                      <span>{formatCount(chapter.pageCount)} trang</span>
                      <span>{formatCount(chapter.viewCount)} lượt xem</span>
                    </div>
                  </div>
                  <div className="creator-row__actions">
                    <Link className="creator-button" to={`/studio/chapters/${chapter.id}/pages`}>Quản lý trang</Link>
                    {chapter.status === 'PUBLISHED' && (
                      <Link
                        className="creator-button"
                        to={`/studio/chapters/${chapter.id}/revisions`}
                      >
                        Bản sửa
                      </Link>
                    )}
                    <Link className="creator-button creator-button--primary" to={`/studio/chapters/${chapter.id}/edit`}>Mở chương</Link>
                    {['DRAFT', 'REJECTED', 'PUBLISHED'].includes(chapter.status) && (
                      <button
                        className="creator-button creator-button--danger"
                        disabled={deletingChapterId === chapter.id}
                        onClick={() => void deleteChapter(chapter)}
                        type="button"
                      >
                        {deletingChapterId === chapter.id ? 'Đang xóa...' : 'Xóa chương'}
                      </button>
                    )}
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
