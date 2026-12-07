import { useEffect, useState } from 'react'
import axios from 'axios'
import { Link, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CoverImage } from '../../components/reader/CoverImage'
import { aniListApi } from '../../services/api/aniListApi'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { AniListMedia } from '../../types/anilist'
import type { MangaDexChapter, MangaDexManga } from '../../types/mangadex'

const statusLabels: Record<string, string> = {
  FINISHED: 'Đã hoàn thành',
  RELEASING: 'Đang phát hành',
  NOT_YET_RELEASED: 'Sắp phát hành',
  CANCELLED: 'Đã hủy',
  HIATUS: 'Tạm ngưng',
}

export function AniListDetailPage() {
  const { mediaId: rawId } = useParams()
  const id = Number(rawId)
  const validId = Number.isSafeInteger(id) && id > 0
  const [loadResult, setLoadResult] = useState<{
    id: number
    media: AniListMedia | null
    error: string
  } | null>(null)
  const [mangaDexResult, setMangaDexResult] = useState<{
    id: number
    manga: MangaDexManga | null
    chapters: MangaDexChapter[]
    language: string
    notFound: boolean
    error: string
  } | null>(null)
  const loading = validId && loadResult?.id !== id

  useEffect(() => {
    let active = true
    if (!validId) return () => { active = false }
    aniListApi.getById(id)
      .then((result) => {
        if (active) {
          setLoadResult({ id, media: result, error: '' })
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setLoadResult({
            id,
            media: null,
            error: getApiErrorMessage(requestError),
          })
        }
      })
    return () => { active = false }
  }, [id, validId])

  useEffect(() => {
    let active = true
    if (!validId) return () => { active = false }
    const loadMangaDex = async () => {
      const media = await aniListApi.getById(id)
      const manga = await mangaDexApi.findManga(media.title, media.nativeTitle ?? undefined)
      const allChapters = await mangaDexApi.listChapters(manga.id, 'all')
      const languages = [...new Set(allChapters.map((chapter) => chapter.language).filter(Boolean))]
      const priority = ['vi', 'en', 'pt-br']
      const language = priority.find((candidate) => languages.includes(candidate))
        ?? languages[0]
        ?? ''
      const chapters = language
        ? allChapters.filter((chapter) => chapter.language === language)
        : allChapters
      if (active) setMangaDexResult({ id, manga, chapters, language, notFound: false, error: '' })
    }
    loadMangaDex().catch((requestError: unknown) => {
      const noExactMatch = axios.isAxiosError(requestError) && requestError.response?.status === 404
      if (active) {
        setMangaDexResult({
          id,
          manga: null,
          chapters: [],
          language: '',
          notFound: noExactMatch,
          error: noExactMatch ? '' : getApiErrorMessage(requestError),
        })
      }
    })
    return () => { active = false }
  }, [id, validId])

  if (!validId) {
    return <main className="reader-content"><ErrorMessage message="Mã manga AniList không hợp lệ." /></main>
  }
  if (loading) {
    return <main className="reader-content"><Loading label="Đang tải thông tin manga..." /></main>
  }
  const media = loadResult?.id === id ? loadResult.media : null
  const error = loadResult?.id === id ? loadResult.error : ''
  if (error || !media) {
    return (
      <main className="reader-content">
        <ErrorMessage
          message={error || 'Không tìm thấy manga trên AniList.'}
          onRetry={() => window.location.reload()}
        />
      </main>
    )
  }

  return (
    <main className="reader-content anilist-detail-page">
      <Link className="back-link" to="/anilist"><span aria-hidden="true">←</span> Trở về AniList</Link>
      <section className="comic-detail-hero anilist-detail-hero">
        <div className="detail-cover-wrap">
          <CoverImage className="detail-cover" src={media.coverUrl} title={media.title} />
        </div>
        <div className="detail-copy">
          <div className="detail-kickers">
            <span className="hero-tag">MANGA · ANILIST</span>
            {media.status && (
              <span className="hero-tag hero-tag-live">
                {statusLabels[media.status] ?? media.status}
              </span>
            )}
          </div>
          <h1>{media.title}</h1>
          {media.nativeTitle && media.nativeTitle !== media.title && (
            <p className="detail-subtitle">{media.nativeTitle}</p>
          )}
          <div className="anilist-facts">
            <div><span>TÁC GIẢ</span><strong>{media.authors.join(', ') || 'Chưa có thông tin'}</strong></div>
            <div><span>NĂM PHÁT HÀNH</span><strong>{media.releaseYear ?? 'Chưa cập nhật'}</strong></div>
          </div>
          <div className="detail-badges">
            {media.genres.map((genre) => <span className="detail-category" key={genre}>{genre}</span>)}
          </div>
          <p className="detail-summary">
            {media.description || 'AniList chưa có phần mô tả cho manga này.'}
          </p>
          {media.sourceUrl && (
            <div className="detail-actions">
              <a
                className="button button-secondary"
                href={media.sourceUrl}
                rel="noreferrer"
                target="_blank"
              >
                Xem trên AniList ↗
              </a>
            </div>
          )}
        </div>
      </section>
      <p className="anilist-attribution">
        Metadata được lấy từ AniList. Nội dung chương không thuộc API AniList.
      </p>
      <section className="reader-section mangadex-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">ĐỌC TỪ MANGADEX</span>
            <h2>
              Danh sách chương
              {mangaDexResult?.language && (
                <> · {mangaDexResult.language === 'en' ? 'English' : mangaDexResult.language === 'pt-br' ? 'Português' : 'Tiếng Việt'}</>
              )}
            </h2>
          </div>
          {mangaDexResult?.manga && (
            <a
              href={`https://mangadex.org/title/${mangaDexResult.manga.id}`}
              rel="noreferrer"
              target="_blank"
            >
              Xem trên MangaDex ↗
            </a>
          )}
        </div>
        {!mangaDexResult ? (
          <Loading label="Đang đối chiếu truyện trên MangaDex..." />
        ) : mangaDexResult.notFound ? (
          <div className="mangadex-empty-state">
            <p>Chưa tìm thấy bản truyện khớp trên MangaDex. MangaDex có thể chưa lưu truyện này hoặc dùng tên khác.</p>
            <a
              href={`https://mangadex.org/titles?q=${encodeURIComponent(media.title)}`}
              rel="noreferrer"
              target="_blank"
            >
              Tìm thủ công trên MangaDex ↗
            </a>
          </div>
        ) : mangaDexResult.error ? (
          <ErrorMessage message={mangaDexResult.error} />
        ) : mangaDexResult.chapters.length === 0 ? (
          <p className="mangadex-empty-state">
            Đã tìm thấy truyện trên MangaDex nhưng hiện chưa có chương đọc được.
          </p>
        ) : (
          <div className="mangadex-chapter-list">
            {[...mangaDexResult.chapters].reverse().map((chapter) => {
              const content = (
                <>
                  <div>
                    <strong>{chapter.chapter ? `Chương ${chapter.chapter}` : 'Chương ngoài số'}</strong>
                    {chapter.title && <span>{chapter.title}</span>}
                  </div>
                  <span>{chapter.pages > 0 ? `${chapter.pages} trang` : 'Nguồn ngoài ↗'}</span>
                </>
              )
              return chapter.externalUrl ? (
                <a
                  className="mangadex-chapter-link"
                  href={chapter.externalUrl}
                  key={chapter.id}
                  rel="noreferrer"
                  target="_blank"
                >
                  {content}
                </a>
              ) : (
                <Link
                  className="mangadex-chapter-link"
                  key={chapter.id}
                  to={`/mangadex/read/${chapter.id}`}
                >
                  {content}
                </Link>
              )
            })}
          </div>
        )}
        <p className="mangadex-attribution">
          Dữ liệu chương được cung cấp bởi MangaDex. Các nhóm dịch và điều khoản gỡ bỏ nội dung được hiển thị trong trình đọc.
        </p>
      </section>
    </main>
  )
}
