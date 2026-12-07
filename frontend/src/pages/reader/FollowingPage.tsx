import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { CoverImage } from '../../components/reader/CoverImage'
import { useAuth } from '../../hooks/useAuth'
import { followApi } from '../../services/api/followApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { FollowPage } from '../../types/social'
import { DEFAULT_AVATAR_URL, formatDate } from '../../utils/media'
import './FollowingPage.css'

const PAGE_SIZE = 20

export function FollowingPage() {
  const { isAuthenticated, session } = useAuth()
  const [result, setResult] = useState<FollowPage | null>(null)
  const [page, setPage] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      if (!active) return
      setLoading(true)
      setError('')
      if (!isAuthenticated) {
        setResult(null)
        setLoading(false)
        return
      }
      try {
        setResult(await followApi.list(page, PAGE_SIZE))
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    })
    return () => { active = false }
  }, [attempt, isAuthenticated, page, session?.userId])

  const updateNotifications = async (id: number, enabled: boolean) => {
    setBusyId(id)
    setActionError('')
    try {
      const updated = await followApi.updateNotifications(id, enabled)
      setResult((current) => current && ({
        ...current,
        content: current.content.map((item) => item.id === id ? updated : item),
      }))
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setBusyId(null)
    }
  }

  const removeFollow = async (id: number) => {
    setBusyId(id)
    setActionError('')
    try {
      await followApi.remove(id)
      setAttempt((value) => value + 1)
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setBusyId(null)
    }
  }

  if (!isAuthenticated) {
    return (
      <main className="reader-content feature-unavailable">
        <span className="eyebrow">TỦ THEO DÕI</span>
        <h1>Theo dõi truyện<br /><span>và tác giả bạn yêu thích.</span></h1>
        <p>Đăng nhập để xem và quản lý danh sách theo dõi của bạn.</p>
        <Link className="button button-primary" to="/login" state={{ from: { pathname: '/reader/following' } }}>
          Đăng nhập
        </Link>
      </main>
    )
  }

  return (
    <main className="reader-content">
      <header className="history-intro">
        <span className="eyebrow">THƯ VIỆN CỦA BẠN</span>
        <h1>Đang theo dõi</h1>
        <p>Cập nhật thông báo hoặc bỏ theo dõi truyện và tác giả.</p>
      </header>
      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      {loading ? (
        <Loading label="Đang tải danh sách theo dõi..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : !result || result.content.length === 0 ? (
        <EmptyState
          description="Khi theo dõi truyện hoặc tác giả, chúng sẽ xuất hiện tại đây."
          title="Bạn chưa theo dõi nội dung nào"
        />
      ) : (
        <section className="following-list">
          {result.content.map((item) => (
            <article className="following-card" key={item.id}>
              {item.targetType === 'COMIC' || item.targetType === 'ANILIST' ? (
                <CoverImage className="following-card__image" src={item.targetImageUrl} title={item.targetName} />
              ) : (
                <span aria-hidden="true" className="following-card__avatar">
                  <img alt="" src={DEFAULT_AVATAR_URL} />
                </span>
              )}
              <div className="following-card__content">
                <h2>
                  {item.targetType === 'COMIC'
                    ? <Link to={`/comics/${item.targetId}`}>{item.targetName}</Link>
                    : item.targetType === 'ANILIST'
                      ? <Link to={`/anilist/${item.targetId}`}>{item.targetName}</Link>
                    : item.targetName}
                </h2>
                <p>
                  {item.targetType === 'COMIC'
                    ? 'Truyện ComicHub'
                    : item.targetType === 'ANILIST'
                      ? 'Manga AniList'
                      : 'Tác giả'}
                  {' · '}Theo dõi từ {formatDate(item.createdAt)}
                </p>
              </div>
              <div className="following-card__actions">
                {item.targetType !== 'ANILIST' ? (
                  <label>
                    <input
                      checked={item.notifyEnabled}
                      disabled={busyId === item.id}
                      onChange={(event) => void updateNotifications(item.id, event.target.checked)}
                      type="checkbox"
                    />
                    Nhận thông báo
                  </label>
                ) : (
                  <span className="social-muted">Theo dõi trên thư viện AniList</span>
                )}
                <button
                  className="button button-secondary"
                  disabled={busyId === item.id}
                  onClick={() => void removeFollow(item.id)}
                  type="button"
                >
                  {busyId === item.id ? 'Đang cập nhật...' : 'Bỏ theo dõi'}
                </button>
              </div>
            </article>
          ))}
          <div className="following-pagination">
            <span>{result.totalElements} mục · Trang {result.page + 1} / {Math.max(result.totalPages, 1)}</span>
            <div>
              <button className="button button-secondary" disabled={page === 0} onClick={() => setPage((value) => value - 1)} type="button">Trước</button>
              <button className="button button-secondary" disabled={page + 1 >= result.totalPages} onClick={() => setPage((value) => value + 1)} type="button">Tiếp</button>
            </div>
          </div>
        </section>
      )}
    </main>
  )
}
