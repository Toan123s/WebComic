import { useEffect, useState, type FormEvent } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminPage } from '../../components/admin/AdminPrimitives'
import { formatAdminDate } from '../../components/admin/adminUtils'
import { adminApi, type AdminModerationLogFilters } from '../../services/api/adminApi'
import type { AdminPage as AdminPageResult, AdminModerationLog } from '../../types/admin'
import './admin.css'

const PAGE_SIZE = 20

export function ModerationLogsPage() {
  const [result, setResult] = useState<AdminPageResult<AdminModerationLog> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState(0)
  const [filters, setFilters] = useState<AdminModerationLogFilters>({ page: 0, size: PAGE_SIZE })
  const [comicId, setComicId] = useState('')
  const [chapterId, setChapterId] = useState('')
  const [moderatorId, setModeratorId] = useState('')
  const [action, setAction] = useState('')
  const [filterError, setFilterError] = useState('')

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setError(null)
        }
        return adminApi.getModerationLogs({ ...filters, page, size: PAGE_SIZE })
      })
      .then((data) => {
        if (active) setResult(data)
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [filters, page, attempt])

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const ids = [comicId, chapterId, moderatorId].filter(Boolean)
    if (ids.some((value) => !/^\d+$/.test(value) || Number(value) < 1)) {
      setFilterError('ID phải là số nguyên dương.')
      return
    }
    setFilterError('')
    setPage(0)
    setFilters({
      comicId: comicId ? Number(comicId) : undefined,
      chapterId: chapterId ? Number(chapterId) : undefined,
      moderatorId: moderatorId ? Number(moderatorId) : undefined,
      action: action || undefined,
      page: 0,
      size: PAGE_SIZE,
    })
  }

  const clearFilters = () => {
    setComicId('')
    setChapterId('')
    setModeratorId('')
    setAction('')
    setFilterError('')
    setPage(0)
    setFilters({ page: 0, size: PAGE_SIZE })
  }

  return (
    <AdminPage
      title="Nhật ký kiểm duyệt"
      description="Tra cứu lịch sử duyệt nội dung, người thực hiện và ghi chú theo từng tác vụ."
      actions={
        <button className="admin-button" onClick={() => setAttempt((value) => value + 1)} type="button">Làm mới</button>
      }
    >
      <section className="admin-panel">
        <form className="admin-toolbar" onSubmit={applyFilters}>
          <label>ID truyện<input inputMode="numeric" onChange={(event) => setComicId(event.target.value)} value={comicId} /></label>
          <label>ID chương<input inputMode="numeric" onChange={(event) => setChapterId(event.target.value)} value={chapterId} /></label>
          <label>ID moderator<input inputMode="numeric" onChange={(event) => setModeratorId(event.target.value)} value={moderatorId} /></label>
          <label>Hành động
            <select onChange={(event) => setAction(event.target.value)} value={action}>
              <option value="">Tất cả</option>
              <option value="APPROVE">APPROVE</option>
              <option value="REJECT">REJECT</option>
              <option value="PUBLISH">PUBLISH</option>
            </select>
          </label>
          <div className="admin-actions">
            <button className="admin-button is-primary" type="submit">Lọc nhật ký</button>
            <button className="admin-button" onClick={clearFilters} type="button">Xóa lọc</button>
          </div>
        </form>
        {filterError && <p className="admin-notice is-error" role="alert">{filterError}</p>}
      </section>
      <div style={{ height: 18 }} />
      {loading && <AdminLoading label="Đang tải nhật ký…" />}
      {!loading && error !== null && <AdminError error={error} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && error === null && !result && (
        <AdminEmpty title="Chưa có dữ liệu nhật ký" description="Nhật ký kiểm duyệt hiện chưa có bản ghi." />
      )}
      {!loading && !error && result && (
        result.content.length === 0
          ? <AdminEmpty title="Không có bản ghi phù hợp" description="Thử thay đổi bộ lọc để tìm hoạt động khác." />
          : <section className="admin-panel">
            <div className="admin-section-heading">
              <div><h2>Hoạt động đã ghi</h2><p>{result.totalElements.toLocaleString()} bản ghi</p></div>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Thời gian</th><th>Người kiểm duyệt</th><th>Nội dung</th><th>Hành động</th><th>Ghi chú</th></tr></thead>
                <tbody>
                  {result.content.map((log) => (
                    <tr key={log.id}>
                      <td>{formatAdminDate(log.createdAt)}</td>
                      <td><strong>{log.moderatorUsername}</strong><span className="admin-subline">ID #{log.moderatorId}</span></td>
                      <td>
                        {log.chapterTitle || log.comicTitle || 'Nội dung'}
                        <span className="admin-subline">
                          {log.chapterId !== null ? `Chương #${log.chapterId}` : log.comicId !== null ? `Truyện #${log.comicId}` : '—'}
                        </span>
                      </td>
                      <td><span className="admin-status">{log.action}</span></td>
                      <td>{log.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-pagination">
              <span>Trang {result.page + 1} / {Math.max(result.totalPages, 1)}</span>
              <div className="admin-actions">
                <button className="admin-button" disabled={page <= 0} onClick={() => setPage((value) => value - 1)} type="button">Trước</button>
                <button className="admin-button" disabled={page >= result.totalPages - 1} onClick={() => setPage((value) => value + 1)} type="button">Tiếp</button>
              </div>
            </div>
          </section>
      )}
    </AdminPage>
  )
}
