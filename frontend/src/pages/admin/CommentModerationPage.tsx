import { useEffect, useState } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminNotice, AdminPage } from '../../components/admin/AdminPrimitives'
import { formatAdminDate, getAdminActionError } from '../../components/admin/adminUtils'
import { adminApi } from '../../services/api/adminApi'
import type { AdminComment } from '../../types/admin'
import './admin.css'

export function CommentModerationPage() {
  const [comments, setComments] = useState<AdminComment[]>([])
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setLoadError(null)
        }
        return adminApi.getPendingComments()
      })
      .then((result) => {
        if (active) setComments(result)
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [attempt])

  const decide = async (comment: AdminComment, decision: 'approve' | 'reject') => {
    const note = notes[comment.id]?.trim() ?? ''
    if (decision === 'reject' && !note) {
      setActionError('Cần ghi lý do khi từ chối bình luận.')
      return
    }
    setActionError('')
    setBusyId(comment.id)
    try {
      if (decision === 'approve') await adminApi.approveComment(comment.id)
      else await adminApi.rejectComment(comment.id, note)
      setComments((current) => current.filter((item) => item.id !== comment.id))
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền kiểm duyệt bình luận.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <AdminPage
      title="Kiểm duyệt bình luận"
      description="Rà soát bình luận mới trước khi hiển thị công khai. Cần ghi lý do nếu từ chối."
      actions={
        <button className="admin-button" onClick={() => setAttempt((value) => value + 1)} type="button">Làm mới hàng đợi</button>
      }
    >
      {loading && <AdminLoading label="Đang tải bình luận chờ duyệt…" />}
      {!loading && loadError !== null && <AdminError error={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && !loadError && (
        <>
          {actionError && <AdminNotice tone="error">{actionError}</AdminNotice>}
          {comments.length === 0
            ? <AdminEmpty title="Không có bình luận chờ duyệt" description="Hàng đợi moderation hiện không có bình luận cần xử lý." />
            : <div className="admin-card-list">
              {comments.map((comment) => (
                <article className="admin-item-card" key={comment.id}>
                  <div className="admin-item-top">
                    <div>
                      <h3>{comment.username} <span className="admin-muted">· Bình luận #{comment.id}</span></h3>
                      <p>
                        {comment.anilistMediaId !== null
                          ? `Manga AniList #${comment.anilistMediaId}${comment.anilistTitle ? ` · ${comment.anilistTitle}` : ''}`
                          : `Truyện #${comment.comicId}`}
                        {comment.chapterId !== null && ` · Chương #${comment.chapterId}`}
                        {comment.parentId !== null && ` · Trả lời bình luận #${comment.parentId}`}
                        <span className="admin-subline">Gửi lúc {formatAdminDate(comment.createdAt)} · Người dùng #{comment.userId}</span>
                      </p>
                    </div>
                    <span className="admin-status is-pending">{comment.status}</span>
                  </div>
                  <p className="admin-comment-content">{comment.content}</p>
                  <label className="admin-field">
                    Lý do từ chối
                    <input
                      className="admin-note-input"
                      maxLength={500}
                      onChange={(event) => setNotes((current) => ({ ...current, [comment.id]: event.target.value }))}
                      value={notes[comment.id] ?? ''}
                    />
                  </label>
                  <div className="admin-actions" style={{ marginTop: 14 }}>
                    <button className="admin-button is-success" disabled={busyId !== null} onClick={() => void decide(comment, 'approve')} type="button">
                      {busyId === comment.id ? 'Đang gửi…' : 'Duyệt'}
                    </button>
                    <button className="admin-button is-danger" disabled={busyId !== null || !notes[comment.id]?.trim()} onClick={() => void decide(comment, 'reject')} type="button">
                      Từ chối
                    </button>
                  </div>
                </article>
              ))}
            </div>}
        </>
      )}
    </AdminPage>
  )
}
