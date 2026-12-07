import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { Link, useParams } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { mangaDexApi } from '../../services/api/mangaDexApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { MangaDexPageData } from '../../types/mangadex'

export function MangaDexReaderPage() {
  const { chapterId = '' } = useParams()
  const [loadResult, setLoadResult] = useState<{
    chapterId: string
    data: MangaDexPageData | null
    error: string
  } | null>(null)
  const [dataSaver, setDataSaver] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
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
            ? 'Chương này được lưu trữ ở nguồn ngoài hoặc MangaDex tạm chưa cung cấp trang ảnh. Hãy mở trang chương trên MangaDex.'
            : getApiErrorMessage(error),
        })
      })
    return () => { active = false }
  }, [chapterId])

  const data = loadResult?.chapterId === chapterId ? loadResult.data : null
  const error = loadResult?.chapterId === chapterId ? loadResult.error : ''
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
        <Link className="back-link" to="/anilist"><span aria-hidden="true">←</span> Trở về AniList</Link>
        <ErrorMessage message={error || 'Không tải được chương MangaDex.'} />
      </main>
    )
  }

  return (
    <main className="mangadex-reader">
      <header className="mangadex-reader-toolbar">
        <Link className="back-link" to="/anilist"><span aria-hidden="true">←</span> Thư viện</Link>
        <div>
          <strong>{data.chapter ? `Chương ${data.chapter}` : 'Chương MangaDex'}</strong>
          {data.title && <span>{data.title}</span>}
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
