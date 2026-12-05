import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { ComicSocialPanel } from '../../components/reader/ComicSocialPanel'
import { useAuth } from '../../hooks/useAuth'
import { chapterApi } from '../../services/api/chapterApi'
import { comicApi } from '../../services/api/comicApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { readingHistoryApi } from '../../services/api/readingHistoryApi'
import type { Chapter, ChapterPage } from '../../types/chapter'
import type { Comic } from '../../types/comic'

export function ReadChapterPage() {
  const { chapterId: rawId } = useParams()
  const chapterId = Number(rawId)
  const validId = Number.isSafeInteger(chapterId) && chapterId > 0
  const [searchParams] = useSearchParams()
  const requestedPage = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const pageElements = useRef(new Map<number, HTMLElement>())
  const pendingProgress = useRef<{ chapterId: number; pageNumber: number } | null>(null)
  const progressRequestActive = useRef(false)
  const [chapter, setChapter] = useState<Chapter | null>(null)
  const [comic, setComic] = useState<Comic | null>(null)
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [chapterListComicId, setChapterListComicId] = useState<number | null>(null)
  const [comicError, setComicError] = useState('')
  const [chapterListError, setChapterListError] = useState('')
  const [pages, setPages] = useState<ChapterPage[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [loadedChapterId, setLoadedChapterId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [progressError, setProgressError] = useState('')
  const [savingProgress, setSavingProgress] = useState(false)
  const loading = validId && loadedChapterId !== chapterId

  useEffect(() => {
    let active = true
    if (!validId) return () => { active = false }

    Promise.all([
      chapterApi.getById(chapterId),
      chapterApi.getPages(chapterId),
    ])
      .then(([chapterData, pageData]) => {
        if (!active) return
        setChapter(chapterData)
        setPages(pageData)
        setCurrentPage(Math.min(requestedPage, Math.max(pageData.length, 1)))
        setError('')
        setComicError('')
        setChapterListError('')
        setLoadedChapterId(chapterId)

        chapterApi.listByComic(chapterData.comicId)
          .then((chapterList) => {
            if (!active) return
            setChapters(
              chapterList
                .filter((item) => item.status === 'PUBLISHED')
                .sort((left, right) => left.chapterNumber - right.chapterNumber),
            )
            setChapterListComicId(chapterData.comicId)
            setChapterListError('')
          })
          .catch((requestError: unknown) => {
            if (active) setChapterListError(getApiErrorMessage(requestError))
          })

        comicApi.getById(chapterData.comicId)
          .then((comicData) => {
            if (!active) return
            setComic(comicData)
            setComicError('')
          })
          .catch((requestError: unknown) => {
            if (active) setComicError(getApiErrorMessage(requestError))
          })
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError))
          setLoadedChapterId(chapterId)
        }
      })
    return () => { active = false }
  }, [chapterId, requestedPage, validId])

  useEffect(() => {
    if (loading || !pages.length) return
    const timer = window.setTimeout(() => {
      pageElements.current.get(requestedPage)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 100)
    return () => window.clearTimeout(timer)
  }, [loading, pages.length, requestedPage])

  useEffect(() => {
    if (!pages.length || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        const pageNumber = Number(visible?.target.getAttribute('data-page-number'))
        if (pageNumber > 0) setCurrentPage(pageNumber)
      },
      { threshold: [0.35, 0.6, 0.85], rootMargin: '-15% 0px -15% 0px' },
    )
    pageElements.current.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [pages])

  useEffect(() => {
    if (!isAuthenticated || !chapter || currentPage < 1 || !pages.length) return
    const timer = window.setTimeout(() => {
      pendingProgress.current = { chapterId: chapter.id, pageNumber: currentPage }
      if (progressRequestActive.current) return

      progressRequestActive.current = true
      setSavingProgress(true)
      setProgressError('')
      void (async () => {
        try {
          while (pendingProgress.current) {
            const progress = pendingProgress.current
            pendingProgress.current = null
            await readingHistoryApi.saveProgress(progress.chapterId, progress.pageNumber)
          }
        } catch (requestError) {
          pendingProgress.current = null
          setProgressError(getApiErrorMessage(requestError))
        } finally {
          progressRequestActive.current = false
          setSavingProgress(false)
        }
      })()
    }, 700)
    return () => window.clearTimeout(timer)
  }, [chapter, currentPage, isAuthenticated, pages.length])

  const chapterIndex = useMemo(
    () => (chapterListComicId === chapter?.comicId ? chapters : [])
      .findIndex((item) => item.id === chapterId),
    [chapter, chapterId, chapterListComicId, chapters],
  )
  const readerChapters = chapterListComicId === chapter?.comicId ? chapters : []
  const previousChapter = chapterIndex > 0 ? readerChapters[chapterIndex - 1] : null
  const nextChapter = chapterIndex >= 0 ? readerChapters[chapterIndex + 1] ?? null : null
  const readerComic = chapter && comic?.id === chapter.comicId ? comic : null

  if (!validId) {
    return (
      <main className="reading-page-shell">
        <ErrorMessage message="Đường dẫn chương không hợp lệ." />
        <Link className="back-link reading-back-link" to="/">Trở về trang chủ</Link>
      </main>
    )
  }
  if (loading) return <main className="reading-page-shell"><Loading label="Đang tải chương truyện..." /></main>
  if (error || !chapter) {
    return (
      <main className="reading-page-shell">
        <ErrorMessage message={error || 'Không tìm thấy chương truyện.'} onRetry={() => window.location.reload()} />
        <Link className="back-link reading-back-link" to="/">Trở về trang chủ</Link>
      </main>
    )
  }

  return (
    <main className="reading-page-shell">
      <header className="reading-toolbar">
        <Link aria-label="ComicHub trang chủ" className="brand reading-brand" to="/">
          <span className="brand-mark">C</span><span>comic<span>hub</span></span>
        </Link>
        <div className="reading-title">
          <Link to={`/comics/${chapter.comicId}`}>{readerComic?.title ?? 'Thông tin truyện'}</Link>
          <span>Chương {chapter.chapterNumber}{chapter.title ? ` · ${chapter.title}` : ''}</span>
        </div>
        <div className="reading-toolbar-actions">
          {isAuthenticated && (
            <Link className="text-button" to="/reader/history">Lịch sử đọc</Link>
          )}
          <Link className="text-button" to={`/comics/${chapter.comicId}`}>Chi tiết truyện</Link>
        </div>
      </header>

      <div className="reader-controls">
        <button
          className="reader-control-button"
          disabled={!previousChapter}
          onClick={() => previousChapter && navigate(`/read/${previousChapter.id}`)}
          type="button"
        >
          ← Chương trước
        </button>
        <label className="chapter-picker">
          <span className="sr-only">Chọn chương</span>
          <select
            onChange={(event) => navigate(`/read/${event.target.value}`)}
            value={chapter.id}
          >
            {readerChapters.map((item) => (
              <option key={item.id} value={item.id}>
                Chương {item.chapterNumber}{item.title ? ` · ${item.title}` : ''}
              </option>
            ))}
          </select>
        </label>
        <span className="page-counter">
          Trang <strong>{currentPage}</strong> / {pages.length}
          {savingProgress && <small> · Đang lưu</small>}
        </span>
        <button
          className="reader-control-button"
          disabled={!nextChapter}
          onClick={() => nextChapter && navigate(`/read/${nextChapter.id}`)}
          type="button"
        >
          Chương tiếp <span aria-hidden="true">→</span>
        </button>
      </div>

      {(comicError || chapterListError) && (
        <p className="reader-progress-warning" role="status">
          Nội dung chương đã tải. Một số thông tin phụ chưa khả dụng
          {comicError ? ` (truyện: ${comicError})` : ''}
          {chapterListError ? ` (danh sách chương: ${chapterListError})` : ''}.
        </p>
      )}

      {progressError && (
        <p className="reader-progress-warning" role="status">
          Không thể lưu tiến độ đọc: {progressError}
        </p>
      )}

      {pages.length ? (
        <section className="manga-pages" aria-label="Các trang truyện">
          {pages.map((page) => (
            <figure
              className="manga-page"
              data-page-number={page.pageNumber}
              key={page.id}
              ref={(element) => {
                if (element) pageElements.current.set(page.pageNumber, element)
                else pageElements.current.delete(page.pageNumber)
              }}
            >
              <img
                alt={`${readerComic?.title ?? 'Truyện'}, chương ${chapter.chapterNumber}, trang ${page.pageNumber}`}
                decoding="async"
                fetchPriority={page.pageNumber === 1 ? 'high' : 'auto'}
                loading={page.pageNumber > 2 ? 'lazy' : 'eager'}
                onError={(event) => {
                  event.currentTarget.alt = `Không tải được trang ${page.pageNumber}. Hãy thử tải lại trang.`
                }}
                src={chapterApi.imageUrl(page.imageUrl)}
              />
              <figcaption>{page.pageNumber} / {pages.length}</figcaption>
            </figure>
          ))}
        </section>
      ) : (
        <div className="reader-no-pages">
          <h2>Chương này chưa có trang đọc</h2>
          <p>Vui lòng quay lại sau hoặc chọn chương khác.</p>
        </div>
      )}

      <div className="reader-bottom-nav">
        <button
          className="button button-secondary"
          disabled={!previousChapter}
          onClick={() => previousChapter && navigate(`/read/${previousChapter.id}`)}
          type="button"
        >
          ← Chương trước
        </button>
        <button className="button button-soft" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} type="button">
          Lên đầu trang ↑
        </button>
        <button
          className="button button-primary"
          disabled={!nextChapter}
          onClick={() => nextChapter && navigate(`/read/${nextChapter.id}`)}
          type="button"
        >
          Chương tiếp →
        </button>
      </div>
      <section className="reader-end-card">
        <span className="side-card-icon">◉</span>
        <h2>Bạn vừa đọc xong chương này</h2>
        <p>Tiếp tục hành trình với chương tiếp theo hoặc quay lại trang truyện.</p>
        <div className="reader-end-actions">
          {nextChapter && <Link className="button button-primary" to={`/read/${nextChapter.id}`}>Đọc chương tiếp theo →</Link>}
          <Link className="button button-secondary" to={`/comics/${chapter.comicId}`}>Xem thông tin truyện</Link>
          {!isAuthenticated && <Link className="reader-end-login" to="/login">Đăng nhập để lưu tiến độ đọc</Link>}
        </div>
      </section>
      <ComicSocialPanel chapterId={chapter.id} comicId={chapter.comicId} comicTitle={readerComic?.title ?? ''} />
      <div className="reader-end-link"><Link to={`/comics/${chapter.comicId}`}>← Trở về {readerComic?.title ?? 'truyện'}</Link></div>
    </main>
  )
}
