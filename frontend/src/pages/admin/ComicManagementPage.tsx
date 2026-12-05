import { useEffect, useState } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminNotice, AdminPage, AdminStatus } from '../../components/admin/AdminPrimitives'
import { formatAdminDate, getAdminActionError } from '../../components/admin/adminUtils'
import { useAuth } from '../../hooks/useAuth'
import { adminApi } from '../../services/api/adminApi'
import type {
  AdminChapter,
  AdminChapterRevision,
  AdminComicRevision,
} from '../../types/admin'
import type { Comic } from '../../types/comic'
import './admin.css'

type Queue = 'comics' | 'approved-comics' | 'comic-revisions' | 'chapters' | 'approved-chapters' | 'chapter-revisions'

interface ModerationItem {
  id: number
  title: string
  details: string
  description: string | null
  status: string
  rejectReason: string | null
  submittedAt: string
}

const queueLabels: Record<Queue, string> = {
  comics: 'Truyện mới',
  'approved-comics': 'Đã duyệt, chờ xuất bản',
  'comic-revisions': 'Bản sửa truyện',
  chapters: 'Chương mới',
  'approved-chapters': 'Chương đã duyệt, chờ xuất bản',
  'chapter-revisions': 'Bản sửa chương',
}

function mapComic(item: Comic): ModerationItem {
  return {
    id: item.id,
    title: item.title,
    details: `Truyện #${item.id} · Tác giả ${item.authorName || `#${item.authorId}`}`,
    description: item.description,
    status: item.moderationStatus,
    rejectReason: item.rejectReason,
    submittedAt: item.createdAt,
  }
}

function mapComicRevision(item: AdminComicRevision): ModerationItem {
  return {
    id: item.id,
    title: item.title,
    details: `Bản sửa truyện #${item.comicId} · Gửi bởi ${item.submittedBy}`,
    description: item.description,
    status: item.status,
    rejectReason: item.rejectReason,
    submittedAt: item.submittedAt,
  }
}

function mapChapter(item: AdminChapter): ModerationItem {
  return {
    id: item.id,
    title: `Chương ${item.chapterNumber}: ${item.title}`,
    details: `Chương #${item.id} · Truyện #${item.comicId} · ${item.pageCount ?? 0} trang`,
    description: null,
    status: item.status,
    rejectReason: item.rejectReason,
    submittedAt: item.createdAt,
  }
}

function mapChapterRevision(item: AdminChapterRevision): ModerationItem {
  return {
    id: item.id,
    title: `Chương ${item.chapterNumber}: ${item.title}`,
    details: `Bản sửa chương #${item.chapterId} · Gửi bởi ${item.submittedBy} · ${item.pages.length} trang`,
    description: null,
    status: item.status,
    rejectReason: item.rejectReason,
    submittedAt: item.submittedAt,
  }
}

export function ComicManagementPage() {
  const { session } = useAuth()
  const isAdmin = session?.roles.some(
    (role) => role.trim().toUpperCase().replace(/^ROLE_/, '') === 'ADMIN',
  ) ?? false
  const visibleQueues = (Object.keys(queueLabels) as Queue[])
    .filter((key) => (
      key !== 'approved-comics' && key !== 'approved-chapters'
    ) || isAdmin)
  const [queue, setQueue] = useState<Queue>('comics')
  const [items, setItems] = useState<ModerationItem[]>([])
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
        switch (queue) {
          case 'comics': return adminApi.getPendingComics().then((data) => data.map(mapComic))
          case 'approved-comics': return adminApi.getApprovedComics().then((data) => data.map(mapComic))
          case 'comic-revisions': return adminApi.getPendingComicRevisions().then((data) => data.map(mapComicRevision))
          case 'chapters': return adminApi.getPendingChapters().then((data) => data.map(mapChapter))
          case 'approved-chapters': return adminApi.getApprovedChapters().then((data) => data.map(mapChapter))
          case 'chapter-revisions': return adminApi.getPendingChapterRevisions().then((data) => data.map(mapChapterRevision))
        }
      })
      .then((data) => {
        if (active && data) setItems(data)
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [queue, attempt])

  const decide = async (item: ModerationItem, decision: 'approve' | 'reject') => {
    if (queue === 'approved-comics' || queue === 'approved-chapters') return
    const note = notes[item.id]?.trim() ?? ''
    if (decision === 'reject' && !note) {
      setActionError('Cần ghi lý do khi từ chối nội dung.')
      return
    }
    setActionError('')
    setBusyId(item.id)
    try {
      if (decision === 'approve') {
        switch (queue) {
          case 'comics': await adminApi.approveComic(item.id); break
          case 'comic-revisions': await adminApi.approveComicRevision(item.id); break
          case 'chapters': await adminApi.approveChapter(item.id); break
          case 'chapter-revisions': await adminApi.approveChapterRevision(item.id); break
        }
      } else {
        switch (queue) {
          case 'comics': await adminApi.rejectComic(item.id, note); break
          case 'comic-revisions': await adminApi.rejectComicRevision(item.id, note); break
          case 'chapters': await adminApi.rejectChapter(item.id, note); break
          case 'chapter-revisions': await adminApi.rejectChapterRevision(item.id, note); break
        }
      }
      setItems((current) => current.filter((entry) => entry.id !== item.id))
      setNotes((current) => {
        const remaining = { ...current }
        delete remaining[item.id]
        return remaining
      })
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền kiểm duyệt nội dung.'))
    } finally {
      setBusyId(null)
    }
  }

  const publishApprovedComic = async (item: ModerationItem) => {
    if (!isAdmin) return
    setActionError('')
    setBusyId(item.id)
    try {
      await adminApi.publishComic(item.id)
      setItems((current) => current.filter((entry) => entry.id !== item.id))
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Chỉ ADMIN mới có quyền xuất bản truyện.'))
    } finally {
      setBusyId(null)
    }
  }

  const publishApprovedChapter = async (item: ModerationItem) => {
    if (!isAdmin) return
    setActionError('')
    setBusyId(item.id)
    try {
      await adminApi.publishChapter(item.id)
      setItems((current) => current.filter((entry) => entry.id !== item.id))
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Chỉ ADMIN mới có quyền xuất bản chương.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <AdminPage
      title="Kiểm duyệt nội dung"
      description="Xem xét truyện, chương mới và các bản cập nhật trước khi nội dung được xuất bản."
      actions={
        <button className="admin-button" onClick={() => setAttempt((value) => value + 1)} type="button">Làm mới hàng đợi</button>
      }
    >
      <nav aria-label="Hàng đợi kiểm duyệt" className="admin-tabs">
        {visibleQueues.map((key) => (
          <button
            aria-pressed={queue === key}
            className="admin-tab"
            key={key}
            onClick={() => { setQueue(key); setActionError(''); setNotes({}) }}
            type="button"
          >
            {queueLabels[key]}
          </button>
        ))}
      </nav>
      {loading && <AdminLoading label={`Đang tải hàng đợi: ${queueLabels[queue]}…`} />}
      {!loading && loadError !== null && <AdminError error={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && loadError === null && (
        <>
          {actionError && <AdminNotice tone="error">{actionError}</AdminNotice>}
          {(queue === 'comics' || queue === 'approved-comics') && (
            <AdminNotice tone="info">
              AI chỉ kiểm tra tên và mô tả truyện, không phân tích ảnh bìa hay trang chương.
              Truyện được AI duyệt vẫn cần ADMIN xuất bản.
            </AdminNotice>
          )}
          {items.length === 0
            ? <AdminEmpty title="Hàng đợi đang trống" description={`Hiện không có mục nào cần xử lý trong nhóm “${queueLabels[queue]}”.`} />
            : <div className="admin-card-list">
              {items.map((item) => (
                <article className="admin-item-card" key={item.id}>
                  <div className="admin-item-top">
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.details}<span className="admin-subline">Gửi lúc {formatAdminDate(item.submittedAt)}</span></p>
                    </div>
                    <AdminStatus value={item.status} />
                  </div>
                  {item.description && <p>{item.description}</p>}
                  {item.rejectReason && <p className="admin-muted">Ghi chú trước đó: {item.rejectReason}</p>}
                  {queue === 'approved-comics' || queue === 'approved-chapters' ? (
                    <div className="admin-actions" style={{ marginTop: 14 }}>
                      <button
                        className="admin-button is-success"
                        disabled={busyId !== null}
                        onClick={() => void (
                          queue === 'approved-comics'
                            ? publishApprovedComic(item)
                            : publishApprovedChapter(item)
                        )}
                        type="button"
                      >
                        {busyId === item.id
                          ? 'Đang xuất bản…'
                          : queue === 'approved-comics'
                            ? 'Xuất bản công khai'
                            : 'Xuất bản chương'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <label className="admin-field">
                        Lý do từ chối (bắt buộc)
                        <input
                          className="admin-note-input"
                          maxLength={500}
                          onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                          value={notes[item.id] ?? ''}
                        />
                      </label>
                      <div className="admin-actions" style={{ marginTop: 14 }}>
                        <button className="admin-button is-success" disabled={busyId !== null} onClick={() => void decide(item, 'approve')} type="button">
                          {busyId === item.id ? 'Đang gửi…' : 'Duyệt'}
                        </button>
                        <button className="admin-button is-danger" disabled={busyId !== null || !notes[item.id]?.trim()} onClick={() => void decide(item, 'reject')} type="button">Từ chối</button>
                      </div>
                    </>
                  )}
                </article>
              ))}
            </div>}
        </>
      )}
    </AdminPage>
  )
}
