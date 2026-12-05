import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { commentApi } from '../../services/api/commentApi'
import { followApi } from '../../services/api/followApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { ratingApi } from '../../services/api/ratingApi'
import { reportApi } from '../../services/api/reportApi'
import type { Comment, Follow, Rating, ReportReason } from '../../types/social'
import { formatDate } from '../../utils/media'
import './ComicSocialPanel.css'

const reportReasons: Array<{ value: ReportReason; label: string }> = [
  { value: 'SPAM', label: 'Spam hoặc quảng cáo' },
  { value: 'INAPPROPRIATE', label: 'Nội dung không phù hợp' },
  { value: 'COPYRIGHT', label: 'Vi phạm bản quyền' },
  { value: 'OTHER', label: 'Lý do khác' },
]

export function ComicSocialPanel({
  comicId,
  comicTitle,
  chapterId,
}: {
  comicId: number
  comicTitle: string
  chapterId?: number
}) {
  const { isAuthenticated, session } = useAuth()
  const navigate = useNavigate()
  const [comments, setComments] = useState<Comment[]>([])
  const [commentsLoading, setCommentsLoading] = useState(true)
  const [commentsError, setCommentsError] = useState('')
  const [commentPollingError, setCommentPollingError] = useState('')
  const [commentText, setCommentText] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const [commentNotice, setCommentNotice] = useState('')
  const [rating, setRating] = useState<Rating | null>(null)
  const [ratingScore, setRatingScore] = useState('')
  const [ratingReview, setRatingReview] = useState('')
  const [ratingError, setRatingError] = useState('')
  const [ratingNotice, setRatingNotice] = useState('')
  const [ratingBusy, setRatingBusy] = useState(false)
  const [comicFollow, setComicFollow] = useState<Follow | null>(null)
  const [followError, setFollowError] = useState('')
  const [followBusy, setFollowBusy] = useState(false)
  const [reportReason, setReportReason] = useState<ReportReason>('OTHER')
  const [reportDescription, setReportDescription] = useState('')
  const [reportError, setReportError] = useState('')
  const [reportNotice, setReportNotice] = useState('')
  const [reportBusy, setReportBusy] = useState(false)

  const loadComments = useCallback(async () => {
    setCommentsLoading(true)
    setCommentsError('')
    try {
      setComments(await commentApi.list(comicId, chapterId))
    } catch (requestError) {
      setCommentsError(getApiErrorMessage(requestError))
    } finally {
      setCommentsLoading(false)
    }
  }, [chapterId, comicId])

  useEffect(() => {
    void Promise.resolve().then(() => loadComments())
  }, [loadComments])

  const hasOwnPendingComment = comments.some(
    (comment) => comment.userId === session?.userId && comment.status === 'PENDING',
  )

  useEffect(() => {
    if (!isAuthenticated || !session?.userId || !hasOwnPendingComment) return

    let active = true
    const refreshPendingComments = async () => {
      try {
        const latestComments = await commentApi.list(comicId, chapterId)
        if (active) {
          setComments(latestComments)
          setCommentPollingError('')
        }
      } catch (requestError) {
        if (active) setCommentPollingError(getApiErrorMessage(requestError))
      }
    }

    const intervalId = window.setInterval(() => {
      void refreshPendingComments()
    }, 5000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [chapterId, comicId, hasOwnPendingComment, isAuthenticated, session?.userId])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      if (!active) return
      setRating(null)
      setComicFollow(null)
      setRatingScore('')
      setRatingReview('')
      setRatingError('')
      setFollowError('')
      if (!isAuthenticated || chapterId !== undefined) return

      try {
        const result = await ratingApi.getMyRating(comicId)
        if (active) {
          setRating(result)
          setRatingScore(result.score === null ? '' : String(result.score))
          setRatingReview(result.review ?? '')
        }
      } catch (requestError) {
        if (active) setRatingError(getApiErrorMessage(requestError))
      }

      try {
        let page = 0
        let result = await followApi.list(page, 100, 'COMIC')
        let matchingFollow = result.content.find(
          (item) => item.targetType === 'COMIC' && item.targetId === comicId,
        ) ?? null
        while (!matchingFollow && page + 1 < result.totalPages) {
          result = await followApi.list(++page, 100, 'COMIC')
          matchingFollow = result.content.find(
            (item) => item.targetType === 'COMIC' && item.targetId === comicId,
          ) ?? null
        }
        if (active) setComicFollow(matchingFollow)
      } catch (requestError) {
        if (active) setFollowError(getApiErrorMessage(requestError))
      }
    })

    return () => { active = false }
  }, [chapterId, comicId, isAuthenticated, session?.userId])

  const requireLogin = () => {
    navigate('/login', { state: { from: { pathname: `/comics/${comicId}` } } })
  }

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isAuthenticated) {
      requireLogin()
      return
    }
    const content = commentText.trim()
    if (!content) return
    setCommentBusy(true)
    setCommentsError('')
    setCommentNotice('')
    try {
      const created = await commentApi.create(comicId, { content, chapterId })
      setComments((current) => current.some((item) => item.id === created.id)
        ? current
        : [...current, created])
      setCommentText('')
      setCommentNotice(created.status === 'VISIBLE'
        ? 'Bình luận đã được kiểm duyệt và hiển thị.'
        : created.status === 'REJECTED'
          ? 'Bình luận bị từ chối tự động. Xem lý do bên dưới.'
          : 'Đã gửi bình luận. AI đang kiểm duyệt; trường hợp chưa rõ sẽ chuyển moderator xem xét.')
    } catch (requestError) {
      setCommentsError(getApiErrorMessage(requestError))
    } finally {
      setCommentBusy(false)
    }
  }

  const submitRating = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isAuthenticated) {
      requireLogin()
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
      const result = await ratingApi.rate(comicId, {
        score: Number(ratingScore),
        review: ratingReview.trim() || null,
      })
      setRating(result)
      setRatingNotice('Đánh giá của bạn đã được lưu.')
    } catch (requestError) {
      setRatingError(getApiErrorMessage(requestError))
    } finally {
      setRatingBusy(false)
    }
  }

  const toggleFollow = async () => {
    if (!isAuthenticated) {
      requireLogin()
      return
    }
    setFollowBusy(true)
    setFollowError('')
    try {
      if (comicFollow) {
        await followApi.remove(comicFollow.id)
        setComicFollow(null)
      } else {
        setComicFollow(await followApi.create({
          targetType: 'COMIC',
          targetId: comicId,
          notifyEnabled: true,
        }))
      }
    } catch (requestError) {
      setFollowError(getApiErrorMessage(requestError))
    } finally {
      setFollowBusy(false)
    }
  }

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isAuthenticated) {
      requireLogin()
      return
    }
    setReportBusy(true)
    setReportError('')
    setReportNotice('')
    try {
      await reportApi.create({
        targetType: 'COMIC',
        targetId: comicId,
        reason: reportReason,
        description: reportDescription.trim() || null,
      })
      setReportDescription('')
      setReportNotice('Đã gửi báo cáo để đội ngũ kiểm duyệt xem xét.')
    } catch (requestError) {
      setReportError(getApiErrorMessage(requestError))
    } finally {
      setReportBusy(false)
    }
  }

  return (
    <div className="comic-social-panel">
      <section className="detail-panel detail-comments">
        <div className="section-heading">
          <div><h2>{chapterId === undefined ? 'Bình luận độc giả' : 'Bình luận chương'}</h2></div>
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
              <article className={`social-comment ${comment.parentId ? 'is-reply' : ''}`} key={comment.id}>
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
        {commentPollingError && (
          <p className="social-error" role="alert">
            Không thể cập nhật trạng thái kiểm duyệt: {commentPollingError}
          </p>
        )}
        {commentNotice && <p className="social-success" role="status">{commentNotice}</p>}
        <form className="social-form" onSubmit={(event) => void submitComment(event)}>
          <label htmlFor={`comic-comment-${comicId}`}>Viết bình luận</label>
          <textarea
            id={`comic-comment-${comicId}`}
            maxLength={1000}
            onChange={(event) => setCommentText(event.target.value)}
            placeholder={isAuthenticated ? 'Chia sẻ cảm nhận của bạn...' : 'Đăng nhập để bình luận'}
            value={commentText}
          />
          <div className="social-form-footer">
            <small>{commentText.length}/1000 · Bình luận sẽ được AI kiểm duyệt; trường hợp chưa rõ sẽ chờ moderator.</small>
            {isAuthenticated ? (
              <button className="button button-primary" disabled={commentBusy || !commentText.trim()} type="submit">
                {commentBusy ? 'Đang gửi...' : 'Gửi bình luận'}
              </button>
            ) : (
              <Link className="button button-primary" to="/login" state={{ from: { pathname: `/comics/${comicId}` } }}>
                Đăng nhập để bình luận
              </Link>
            )}
          </div>
        </form>
      </section>

      <section className="detail-panel social-interactions">
        {chapterId === undefined && (
        <>
        <div className="section-heading"><div><h2>Tương tác với truyện</h2></div></div>
        <button
          aria-pressed={comicFollow !== null}
          className={`button ${comicFollow ? 'button-saved' : 'button-secondary'}`}
          disabled={followBusy}
          onClick={() => void toggleFollow()}
          type="button"
        >
          {followBusy ? 'Đang cập nhật...' : comicFollow ? 'Đang theo dõi truyện' : 'Theo dõi truyện'}
        </button>
        {followError && <p className="social-error" role="alert">{followError}</p>}
        <form className="social-form" onSubmit={(event) => void submitRating(event)}>
          <label htmlFor={`comic-rating-${comicId}`}>Đánh giá {comicFollow ? `· ${comicTitle}` : ''}</label>
          <div className="social-rating-fields">
            <select
              id={`comic-rating-${comicId}`}
              onChange={(event) => setRatingScore(event.target.value)}
              value={ratingScore}
            >
              <option value="">Chọn điểm</option>
              {[5, 4, 3, 2, 1].map((score) => (
                <option key={score} value={score}>{score} / 5</option>
              ))}
            </select>
            <input
              aria-label="Nhận xét đánh giá"
              maxLength={300}
              onChange={(event) => setRatingReview(event.target.value)}
              placeholder="Nhận xét (không bắt buộc)"
              value={ratingReview}
            />
            {isAuthenticated && (
              <button className="button button-primary" disabled={ratingBusy || !ratingScore} type="submit">
                {ratingBusy ? 'Đang lưu...' : rating?.score ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}
              </button>
            )}
          </div>
          {!isAuthenticated && <p className="social-muted"><Link to="/login">Đăng nhập</Link> để gửi đánh giá.</p>}
          {ratingError && <p className="social-error" role="alert">{ratingError}</p>}
          {ratingNotice && <p className="social-success" role="status">{ratingNotice}</p>}
          {rating && <small className="social-muted">Điểm cộng đồng: ★ {rating.ratingAvg.toFixed(2)} ({rating.ratingCount} đánh giá)</small>}
        </form>
        <form className="social-form" onSubmit={(event) => void submitReport(event)}>
          <label htmlFor={`comic-report-${comicId}`}>Báo cáo truyện</label>
          <div className="social-rating-fields">
            <select
              id={`comic-report-${comicId}`}
              onChange={(event) => setReportReason(event.target.value as ReportReason)}
              value={reportReason}
            >
              {reportReasons.map((reason) => (
                <option key={reason.value} value={reason.value}>{reason.label}</option>
              ))}
            </select>
            <input
              aria-label="Mô tả báo cáo"
              maxLength={500}
              onChange={(event) => setReportDescription(event.target.value)}
              placeholder="Mô tả thêm (không bắt buộc)"
              value={reportDescription}
            />
            {isAuthenticated && (
              <button className="button button-secondary" disabled={reportBusy} type="submit">
                {reportBusy ? 'Đang gửi...' : 'Gửi báo cáo'}
              </button>
            )}
          </div>
          {!isAuthenticated && <p className="social-muted"><Link to="/login">Đăng nhập</Link> để báo cáo nội dung.</p>}
          {reportError && <p className="social-error" role="alert">{reportError}</p>}
          {reportNotice && <p className="social-success" role="status">{reportNotice}</p>}
        </form>
        </>
        )}
      </section>
    </div>
  )
}
