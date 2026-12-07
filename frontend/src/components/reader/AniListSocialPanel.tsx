import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { bookmarkApi } from '../../services/api/bookmarkApi'
import { commentApi } from '../../services/api/commentApi'
import { followApi } from '../../services/api/followApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { ratingApi } from '../../services/api/ratingApi'
import type { Bookmark } from '../../types/reader'
import type { Comment, Follow, Rating } from '../../types/social'
import { formatDate } from '../../utils/media'
import './ComicSocialPanel.css'

export function AniListSocialPanel({
  mediaId,
  title,
  coverUrl,
}: {
  mediaId: number
  title: string
  coverUrl: string | null
}) {
  const { isAuthenticated, session } = useAuth()
  const navigate = useNavigate()
  const [commentsState, setCommentsState] = useState<{ key: string; items: Comment[] } | null>(null)
  const [commentsLoading, setCommentsLoading] = useState(true)
  const [commentsError, setCommentsError] = useState('')
  const [commentText, setCommentText] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const [commentNotice, setCommentNotice] = useState('')
  const [ratingState, setRatingState] = useState<{ key: string; value: Rating } | null>(null)
  const [ratingForm, setRatingForm] = useState<{ key: string; score: string; review: string } | null>(null)
  const [ratingError, setRatingError] = useState('')
  const [ratingNotice, setRatingNotice] = useState('')
  const [ratingBusy, setRatingBusy] = useState(false)
  const [bookmark, setBookmark] = useState<Bookmark | null>(null)
  const [follow, setFollow] = useState<Follow | null>(null)
  const [interactionOwnerId, setInteractionOwnerId] = useState<number | null>(null)
  const [interactionError, setInteractionError] = useState('')
  const [interactionBusy, setInteractionBusy] = useState(false)
  const sessionUserId = session?.userId ?? null
  const viewerKey = `${mediaId}:${sessionUserId ?? 'anonymous'}`
  const comments = commentsState?.key === viewerKey ? commentsState.items : []
  const rating = ratingState?.key === viewerKey ? ratingState.value : null
  const ratingScore = ratingForm?.key === viewerKey ? ratingForm.score : ''
  const ratingReview = ratingForm?.key === viewerKey ? ratingForm.review : ''
  const currentBookmark = isAuthenticated && interactionOwnerId === sessionUserId ? bookmark : null
  const currentFollow = isAuthenticated && interactionOwnerId === sessionUserId ? follow : null

  const loadComments = useCallback(async () => {
    setCommentsLoading(true)
    setCommentsError('')
    try {
      setCommentsState({ key: viewerKey, items: await commentApi.listAniList(mediaId) })
    } catch (requestError) {
      setCommentsError(getApiErrorMessage(requestError))
    } finally {
      setCommentsLoading(false)
    }
  }, [mediaId, viewerKey])

  useEffect(() => {
    void Promise.resolve().then(() => loadComments())
  }, [loadComments])

  useEffect(() => {
    let active = true
    ratingApi.getAniListRating(mediaId)
      .then((result) => {
        if (active) {
          setRatingState({ key: viewerKey, value: result })
          setRatingForm({
            key: viewerKey,
            score: result.score === null ? '' : String(result.score),
            review: result.review ?? '',
          })
          setRatingError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setRatingError(getApiErrorMessage(requestError))
      })
    return () => { active = false }
  }, [isAuthenticated, mediaId, viewerKey])

  useEffect(() => {
    let active = true
    if (!isAuthenticated || sessionUserId === null) return () => { active = false }

    const loadInteractions = async () => {
      try {
        const [bookmarks, firstFollowPage] = await Promise.all([
          bookmarkApi.list(),
          followApi.list(0, 100, 'ANILIST'),
        ])
        let matchingFollow = firstFollowPage.content.find(
          (item) => item.targetId === mediaId,
        ) ?? null
        let page = 1
        while (!matchingFollow && page < firstFollowPage.totalPages) {
          const nextPage = await followApi.list(page, 100, 'ANILIST')
          matchingFollow = nextPage.content.find((item) => item.targetId === mediaId) ?? null
          page += 1
        }
        if (active) {
          setBookmark(bookmarks.find((item) => item.anilistMediaId === mediaId) ?? null)
          setFollow(matchingFollow)
          setInteractionOwnerId(sessionUserId)
          setInteractionError('')
        }
      } catch (requestError) {
        if (active) setInteractionError(getApiErrorMessage(requestError))
      }
    }

    void loadInteractions()
    return () => { active = false }
  }, [isAuthenticated, mediaId, sessionUserId])

  const hasOwnPendingComment = comments.some(
    (comment) => comment.userId === session?.userId && comment.status === 'PENDING',
  )

  useEffect(() => {
    if (!isAuthenticated || !hasOwnPendingComment) return
    let active = true
    const intervalId = window.setInterval(() => {
      commentApi.listAniList(mediaId)
        .then((latest) => {
          if (active) setCommentsState({ key: viewerKey, items: latest })
        })
        .catch((requestError: unknown) => {
          if (active) setCommentsError(getApiErrorMessage(requestError))
        })
    }, 5000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [hasOwnPendingComment, isAuthenticated, mediaId, viewerKey])

  const login = () => {
    navigate('/login', { state: { from: { pathname: `/anilist/${mediaId}` } } })
  }

  const toggleBookmark = async () => {
    if (!isAuthenticated) {
      login()
      return
    }
    setInteractionBusy(true)
    setInteractionError('')
    try {
      if (currentBookmark) {
        await bookmarkApi.remove(currentBookmark.id)
        setBookmark(null)
      } else {
        setBookmark(await bookmarkApi.addAniList(mediaId, title, coverUrl))
      }
      setInteractionOwnerId(sessionUserId)
    } catch (requestError) {
      setInteractionError(getApiErrorMessage(requestError))
    } finally {
      setInteractionBusy(false)
    }
  }

  const toggleFollow = async () => {
    if (!isAuthenticated) {
      login()
      return
    }
    setInteractionBusy(true)
    setInteractionError('')
    try {
      if (currentFollow) {
        await followApi.remove(currentFollow.id)
        setFollow(null)
      } else {
        setFollow(await followApi.create({
          targetType: 'ANILIST',
          targetId: mediaId,
          notifyEnabled: false,
          targetName: title,
          targetImageUrl: coverUrl,
        }))
      }
      setInteractionOwnerId(sessionUserId)
    } catch (requestError) {
      setInteractionError(getApiErrorMessage(requestError))
    } finally {
      setInteractionBusy(false)
    }
  }

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isAuthenticated) {
      login()
      return
    }
    const content = commentText.trim()
    if (!content) return
    setCommentBusy(true)
    setCommentsError('')
    setCommentNotice('')
    try {
      const created = await commentApi.createAniList(mediaId, { title, content })
      setCommentsState((current) => {
        const items = current?.key === viewerKey ? current.items : []
        return {
          key: viewerKey,
          items: items.some((item) => item.id === created.id)
            ? items
            : [...items, created],
        }
      })
      setCommentText('')
      setCommentNotice(created.status === 'VISIBLE'
        ? 'Bình luận đã được kiểm duyệt và hiển thị.'
        : created.status === 'REJECTED'
          ? 'Bình luận bị từ chối tự động. Xem lý do bên dưới.'
          : 'Đã gửi bình luận, đang chờ kiểm duyệt.')
    } catch (requestError) {
      setCommentsError(getApiErrorMessage(requestError))
    } finally {
      setCommentBusy(false)
    }
  }

  const submitRating = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isAuthenticated) {
      login()
      return
    }
    if (!ratingScore) {
      setRatingError('Hãy chọn điểm đánh giá từ 1 đến 5.')
      return
    }
    setRatingBusy(true)
    setRatingError('')
    setRatingNotice('')
    try {
      const updatedRating = await ratingApi.rateAniList(mediaId, {
        score: Number(ratingScore),
        review: ratingReview.trim() || null,
      })
      setRatingState({ key: viewerKey, value: updatedRating })
      setRatingNotice('Đánh giá của bạn đã được lưu.')
    } catch (requestError) {
      setRatingError(getApiErrorMessage(requestError))
    } finally {
      setRatingBusy(false)
    }
  }

  const updateRatingForm = (changes: Partial<{ score: string; review: string }>) => {
    setRatingForm((current) => ({
      key: viewerKey,
      score: current?.key === viewerKey ? current.score : '',
      review: current?.key === viewerKey ? current.review : '',
      ...changes,
    }))
  }

  return (
    <div className="comic-social-panel">
      <section className="detail-panel social-interactions">
        <div className="section-heading"><div><h2>Tương tác với manga</h2></div></div>
        <div className="anilist-social-actions">
          <button
            aria-pressed={currentBookmark !== null}
            className={`button ${currentBookmark ? 'button-saved' : 'button-secondary'}`}
            disabled={interactionBusy}
            onClick={() => void toggleBookmark()}
            type="button"
          >
            {interactionBusy ? 'Đang cập nhật...' : currentBookmark ? 'Đã lưu vào tủ truyện' : 'Lưu vào tủ truyện'}
          </button>
          <button
            aria-pressed={currentFollow !== null}
            className={`button ${currentFollow ? 'button-saved' : 'button-secondary'}`}
            disabled={interactionBusy}
            onClick={() => void toggleFollow()}
            type="button"
          >
            {interactionBusy ? 'Đang cập nhật...' : currentFollow ? 'Đang theo dõi' : 'Theo dõi manga'}
          </button>
        </div>
        {!isAuthenticated && (
          <p className="social-muted"><Link to="/login" state={{ from: { pathname: `/anilist/${mediaId}` } }}>Đăng nhập</Link> để lưu manga và theo dõi.</p>
        )}
        {interactionError && <p className="social-error" role="alert">{interactionError}</p>}
        {currentFollow && <p className="social-muted">Theo dõi manga đã lưu vào thư viện. Thông báo chương mới từ AniList chưa được cung cấp.</p>}

        <form className="social-form" onSubmit={(event) => void submitRating(event)}>
          <label htmlFor={`anilist-rating-${mediaId}`}>Đánh giá của cộng đồng ComicHub</label>
          <div className="social-rating-fields">
            <select
              id={`anilist-rating-${mediaId}`}
              onChange={(event) => updateRatingForm({ score: event.target.value })}
              value={ratingScore}
            >
              <option value="">Chọn điểm</option>
              {[5, 4, 3, 2, 1].map((score) => (
                <option key={score} value={score}>{score} / 5</option>
              ))}
            </select>
            <input
              aria-label="Nhận xét đánh giá manga"
              maxLength={300}
              onChange={(event) => updateRatingForm({ review: event.target.value })}
              placeholder="Nhận xét (không bắt buộc)"
              value={ratingReview}
            />
            {isAuthenticated ? (
              <button className="button button-primary" disabled={ratingBusy || !ratingScore} type="submit">
                {ratingBusy ? 'Đang lưu...' : rating?.score ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}
              </button>
            ) : (
              <Link className="button button-primary" to="/login" state={{ from: { pathname: `/anilist/${mediaId}` } }}>
                Đăng nhập để đánh giá
              </Link>
            )}
          </div>
          {ratingError && <p className="social-error" role="alert">{ratingError}</p>}
          {ratingNotice && <p className="social-success" role="status">{ratingNotice}</p>}
          {rating && (
            <small className="social-muted">
              Điểm ComicHub: ★ {rating.ratingAvg.toFixed(2)} ({rating.ratingCount} đánh giá)
            </small>
          )}
        </form>
      </section>

      <section className="detail-panel detail-comments">
        <div className="section-heading">
          <div><h2>Bình luận độc giả</h2></div>
          <span className="chapter-count">{comments.length} bình luận</span>
        </div>
        {commentsLoading ? (
          <p className="social-muted">Đang tải bình luận...</p>
        ) : commentsError ? (
          <p className="social-error" role="alert">
            Không tải được bình luận: {commentsError}{' '}
            <button className="text-button" onClick={() => void loadComments()} type="button">Thử lại</button>
          </p>
        ) : comments.length === 0 ? (
          <p className="social-muted">Chưa có bình luận công khai. Hãy là người đầu tiên chia sẻ cảm nhận.</p>
        ) : (
          <div className="social-comment-list">
            {comments.map((comment) => (
              <article className="social-comment" key={comment.id}>
                <div className="social-comment-heading">
                  <strong>{comment.username}</strong>
                  <time dateTime={comment.createdAt}>{formatDate(comment.createdAt)}</time>
                  {comment.status === 'PENDING' && <span className="social-pending">Chờ xem xét</span>}
                  {comment.status === 'REJECTED' && <span className="social-pending">Bị từ chối</span>}
                </div>
                <p>{comment.content}</p>
                {comment.status === 'REJECTED' && comment.moderationReason && (
                  <small className="social-muted">Lý do từ chối: {comment.moderationReason}</small>
                )}
              </article>
            ))}
          </div>
        )}
        <form className="social-form" onSubmit={(event) => void submitComment(event)}>
          <label htmlFor={`anilist-comment-${mediaId}`}>Viết bình luận</label>
          <textarea
            id={`anilist-comment-${mediaId}`}
            maxLength={1000}
            onChange={(event) => setCommentText(event.target.value)}
            placeholder={isAuthenticated ? 'Chia sẻ cảm nhận của bạn...' : 'Đăng nhập để bình luận'}
            value={commentText}
          />
          <div className="social-form-footer">
            <small>{commentText.length}/1000 · Bình luận chờ kiểm duyệt trước khi hiển thị.</small>
            {isAuthenticated ? (
              <button className="button button-primary" disabled={commentBusy || !commentText.trim()} type="submit">
                {commentBusy ? 'Đang gửi...' : 'Gửi bình luận'}
              </button>
            ) : (
              <Link className="button button-primary" to="/login" state={{ from: { pathname: `/anilist/${mediaId}` } }}>
                Đăng nhập để bình luận
              </Link>
            )}
          </div>
          {commentNotice && <p className="social-success" role="status">{commentNotice}</p>}
        </form>
      </section>
    </div>
  )
}
