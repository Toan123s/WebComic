import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { MangaDexChapter, MangaDexPageData, MangaDexReaderContext } from '../../types/mangadex'

function isMangaDexReaderContext(value: unknown): value is MangaDexReaderContext {
  return typeof value === 'object'
    && value !== null
    && (!('mediaId' in value)
      || (typeof value.mediaId === 'number' && Number.isSafeInteger(value.mediaId)))
    && 'mangaId' in value
    && typeof value.mangaId === 'string'
    && 'mangaTitle' in value
    && typeof value.mangaTitle === 'string'
    && 'language' in value
    && typeof value.language === 'string'
    && (!('detailPath' in value) || typeof value.detailPath === 'string')
}

export function MangaDexReaderPage() {
  const { chapterId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const readerContext = isMangaDexReaderContext(location.state) ? location.state : null
  const readerMangaId = readerContext?.mangaId ?? ''
  const readerLanguage = readerContext?.language ?? ''
  const mangaDetailPath = readerContext?.detailPath
    ?? (readerContext?.mediaId ? `/anilist/${readerContext.mediaId}` : '/#mangadex')
  const [loadResult, setLoadResult] = useState<{
    chapterId: string
    data: MangaDexPageData | null
    error: string
  } | null>(null)
  const [chapterListResult, setChapterListResult] = useState<{
    mangaId: string
    chapters: MangaDexChapter[]
    error: string
  } | null>(null)
  const [dataSaver, setDataSaver] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [retry, setRetry] = useState(0)
  const loading = !chapterId || loadResult?.chapterId !== chapterId

  useEffect(() => {
    let active = true
    if (!chapterId) return () => { active = false }
    mangaDexApi.getPages(chapterId)
      .then((data) => {
        if (active) setLoadResult({ chapterId, data, error: '' })
      })
      .catch((error: unknown) => {
        const unavailable = axios.isAxiosError(error) && error.response?.status === 404
        if (active) setLoadResult({
          chapterId,
          data: null,
          error: unavailable
          ? 'MangaDex hiện không cung cấp trang ảnh công khai cho chương này nên ComicHub không thể hiển thị nội dung.'
            : getApiErrorMessage(error),
        })
      })
    return () => { active = false }
  }, [chapterId, retry])

  useEffect(() => {
    let active = true
    if (!readerMangaId) return () => { active = false }
    mangaDexApi.listChapters(readerMangaId, readerLanguage)
      .then((chapters) => {
        if (active) {
          setChapterListResult({
            mangaId: readerMangaId,
            chapters: chapters.filter((chapter) => chapter.pages > 0),
            error: '',
          })
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setChapterListResult({
            mangaId: readerMangaId,
            chapters: [],
            error: getApiErrorMessage(requestError),
          })
        }
      })
    return () => { active = false }
  }, [readerLanguage, readerMangaId])

  const data = loadResult?.chapterId === chapterId ? loadResult.data : null
  const error = loadResult?.chapterId === chapterId ? loadResult.error : ''
  const chapterListLoading = Boolean(readerContext && chapterListResult?.mangaId !== readerContext.mangaId)
  const readerChapters = readerContext && chapterListResult?.mangaId === readerContext.mangaId
    ? chapterListResult.chapters
    : []
  const chapterIndex = readerChapters.findIndex((chapter) => chapter.id === chapterId)
  const previousChapter = chapterIndex > 0 ? readerChapters[chapterIndex - 1] : null
  const nextChapter = chapterIndex >= 0 ? readerChapters[chapterIndex + 1] ?? null : null
  const visiblePages = useMemo(
    () => dataSaver ? data?.pages.map((page) => page.replace('/data/', '/data-saver/')) ?? [] : data?.pages ?? [],
    [data, dataSaver],
  )

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
      setFullscreen(true)
    } else {
      await document.exitFullscreen()
      setFullscreen(false)
    }
  }

  if (loading) {
    return <main className="reader-content"><Loading label="Đang tải trang truyện MangaDex..." /></main>
  }
  if (error || !data) {
    return (
      <main className="reader-content">
        <Link
          className="back-link"
          to={mangaDetailPath}
        >
          <span aria-hidden="true">←</span> {readerContext ? 'Thông tin manga' : 'Thư viện'}
        </Link>
        <ErrorMessage
          message={error || 'Không tải được chương MangaDex.'}
          onRetry={() => {
            setLoadResult(null)
            setRetry((value) => value + 1)
          }}
        />
      </main>
    )
  }

  return (
    <main className="mangadex-reader">
      <header className="mangadex-reader-toolbar">
        <Link
          className="back-link"
          to={mangaDetailPath}
        >
          <span aria-hidden="true">←</span> {readerContext ? 'Thông tin manga' : 'Thư viện'}
        </Link>
        <div>
          <strong>{readerContext?.mangaTitle || 'MangaDex'}</strong>
          <span>
            {data.chapter ? `Chương ${data.chapter}` : 'Chương MangaDex'}
            {data.title ? ` · ${data.title}` : ''}
          </span>
        </div>
        <div className="mangadex-reader-actions">
          <button type="button" className="button button-secondary" onClick={() => setDataSaver((value) => !value)}>
            {dataSaver ? 'Ảnh chất lượng cao' : 'Tiết kiệm dữ liệu'}
          </button>
          <button type="button" className="button button-secondary" onClick={() => void toggleFullscreen()}>
            {fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
          </button>
        </div>
      </header>
      {readerContext && (
        <nav aria-label="Điều hướng chương MangaDex" className="mangadex-reader-chapter-controls">
          <button
            className="button button-secondary"
            disabled={!previousChapter || chapterListLoading}
            onClick={() => previousChapter && navigate(`/mangadex/read/${previousChapter.id}`, { state: readerContext })}
            type="button"
          >
            ← Chương trước
          </button>
          {chapterListLoading ? (
            <span role="status">Đang tải danh sách chương...</span>
          ) : chapterListResult?.error ? (
            <span role="status">Không tải được danh sách chương: {chapterListResult.error}</span>
          ) : chapterIndex >= 0 ? (
            <label>
              <span className="sr-only">Chọn chương</span>
              <select
                onChange={(event) => navigate(`/mangadex/read/${event.target.value}`, { state: readerContext })}
                value={chapterId}
              >
                {readerChapters.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.chapter ? `Chương ${chapter.chapter}` : 'Chương ngoài số'}
                    {chapter.title ? ` · ${chapter.title}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            className="button button-secondary"
            disabled={!nextChapter || chapterListLoading}
            onClick={() => nextChapter && navigate(`/mangadex/read/${nextChapter.id}`, { state: readerContext })}
            type="button"
          >
            Chương tiếp →
          </button>
        </nav>
      )}
      <div className="mangadex-pages">
        {visiblePages.map((page, index) => (
          <img
            key={page}
            src={page}
            alt={`Trang ${index + 1}`}
            loading={index < 3 ? 'eager' : 'lazy'}
          />
        ))}
      </div>
      <footer className="mangadex-attribution">
        <p>
          Nguồn: <a href="https://mangadex.org/" target="_blank" rel="noreferrer">MangaDex</a>
          {' · '}
          <a href={data.mangaDexChapterUrl} target="_blank" rel="noreferrer">Xem trang chương trên MangaDex</a>
        </p>
        {data.scanlationGroups.length > 0 && (
          <p>Nhóm dịch: {data.scanlationGroups.join(', ')}</p>
        )}
      </footer>
    </main>
  )
}
