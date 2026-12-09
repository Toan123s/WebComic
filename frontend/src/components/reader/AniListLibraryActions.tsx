import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { bookmarkApi } from '../../services/api/bookmarkApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import type { Bookmark } from '../../types/reader'
import './ComicSocialPanel.css'

export function AniListLibraryActions({
  mediaId,
  title,
  coverUrl,
  returnPath = `/anilist/${mediaId}`,
  inline = false,
}: {
  mediaId: number
  title: string
  coverUrl: string | null
  returnPath?: string
  inline?: boolean
}) {
  const { isAuthenticated, session } = useAuth()
  const navigate = useNavigate()
  const [bookmark, setBookmark] = useState<Bookmark | null>(null)
  const [interactionOwnerId, setInteractionOwnerId] = useState<number | null>(null)
  const [interactionErrorState, setInteractionErrorState] = useState<{
    key: string
    message: string
  } | null>(null)
  const [interactionBusy, setInteractionBusy] = useState(false)
  const [interactionRetry, setInteractionRetry] = useState(0)
  const sessionUserId = session?.userId ?? null
  const interactionKey = `${mediaId}:${sessionUserId ?? 'anonymous'}`
  const interactionError = interactionErrorState?.key === interactionKey
    ? interactionErrorState.message
    : ''
  const currentBookmark = isAuthenticated && interactionOwnerId === sessionUserId ? bookmark : null
  const interactionsLoading = isAuthenticated
    && sessionUserId !== null
    && interactionOwnerId !== sessionUserId
    && !interactionError

  useEffect(() => {
    let active = true
    if (!isAuthenticated || sessionUserId === null) return () => { active = false }

    const loadInteractions = async () => {
      try {
        const bookmarks = await bookmarkApi.list()
        if (active) {
          setBookmark(bookmarks.find((item) => item.anilistMediaId === mediaId) ?? null)
          setInteractionOwnerId(sessionUserId)
          setInteractionErrorState(null)
        }
      } catch (requestError: unknown) {
        if (active) {
          setInteractionErrorState({
            key: interactionKey,
            message: getApiErrorMessage(requestError),
          })
        }
      }
    }

    void loadInteractions()
    return () => { active = false }
  }, [interactionKey, interactionRetry, isAuthenticated, mediaId, sessionUserId])

  const login = () => {
    navigate('/login', { state: { from: { pathname: returnPath } } })
  }

  const toggleBookmark = async () => {
    if (!isAuthenticated) {
      login()
      return
    }
    setInteractionBusy(true)
    setInteractionErrorState(null)
    try {
      if (currentBookmark) {
        await bookmarkApi.remove(currentBookmark.id)
        setBookmark(null)
      } else {
        setBookmark(await bookmarkApi.addAniList(mediaId, title, coverUrl))
      }
      setInteractionOwnerId(sessionUserId)
    } catch (requestError: unknown) {
      setInteractionErrorState({
        key: interactionKey,
        message: getApiErrorMessage(requestError),
      })
    } finally {
      setInteractionBusy(false)
    }
  }

  const saveButton = (
    <button
      aria-pressed={currentBookmark !== null}
      className={`button ${currentBookmark ? 'button-saved' : 'button-secondary'}`}
      disabled={interactionBusy || interactionsLoading || Boolean(interactionError)}
      onClick={() => void toggleBookmark()}
      type="button"
    >
      {interactionBusy
        ? 'Đang lưu...'
        : interactionsLoading ? 'Đang tải...'
          : currentBookmark ? 'Đã lưu truyện' : 'Lưu truyện'}
    </button>
  )

  const errorNotice = interactionError && (
    <p className={`social-error ${inline ? 'waka-detail-action-notice' : ''}`} role="alert">
      {interactionError}{' '}
      <button
        className="text-button"
        onClick={() => {
          setInteractionOwnerId(null)
          setInteractionErrorState(null)
          setInteractionRetry((value) => value + 1)
        }}
        type="button"
      >
        Thử tải lại
      </button>
    </p>
  )

  if (inline) {
    return (
      <>
        {saveButton}
        {errorNotice}
      </>
    )
  }

  return (
    <div className="anilist-library-actions">
      <div className="anilist-social-actions">
        {saveButton}
      </div>
      {!isAuthenticated && (
        <p className="social-muted">
          <Link to="/login" state={{ from: { pathname: returnPath } }}>Đăng nhập</Link> để lưu truyện.
        </p>
      )}
      {errorNotice}
    </div>
  )
}
