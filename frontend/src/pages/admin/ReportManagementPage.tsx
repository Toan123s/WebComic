import { useEffect, useState } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminNotice, AdminPage, AdminStatus } from '../../components/admin/AdminPrimitives'
import { formatAdminDate, getAdminActionError } from '../../components/admin/adminUtils'
import { adminApi } from '../../services/api/adminApi'
import type { AdminPage as AdminPageResult, AdminReport } from '../../types/admin'
import './admin.css'

const PAGE_SIZE = 20

export function ReportManagementPage() {
  const [result, setResult] = useState<AdminPageResult<AdminReport> | null>(null)
  const [status, setStatus] = useState('')
  const [targetType, setTargetType] = useState('')
  const [page, setPage] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [actionError, setActionError] = useState('')
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setLoadError(null)
        }
        return adminApi.getReports({
          status: status || undefined,
          targetType: targetType || undefined,
          page,
          size: PAGE_SIZE,
        })
      })
      .then((data) => {
        if (active) setResult(data)
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [status, targetType, page, attempt])

  const applyAction = async (
    report: AdminReport,
    nextStatus: 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED',
  ) => {
    const note = notes[report.id]?.trim() ?? ''
    if ((nextStatus === 'RESOLVED' || nextStatus === 'REJECTED') && !note) {
      setActionError('Ghi chú kết luận là bắt buộc khi giải quyết hoặc từ chối báo cáo.')
      return
    }
    setActionError('')
    setBusyId(report.id)
    try {
      await adminApi.updateReport(report.id, nextStatus, note || undefined)
      setAttempt((value) => value + 1)
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền xử lý báo cáo.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <AdminPage
      title="Quản lý báo cáo"
      description="Theo dõi và xử lý báo cáo theo quy trình OPEN → IN_PROGRESS → RESOLVED hoặc REJECTED."
      actions={
        <button className="admin-button" onClick={() => setAttempt((value) => value + 1)} type="button">Làm mới</button>
      }
    >
      <section className="admin-panel">
        <div className="admin-toolbar">
          <label>Trạng thái
            <select onChange={(event) => { setPage(0); setStatus(event.target.value) }} value={status}>
              <option value="">Tất cả</option>
              <option value="OPEN">OPEN</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </label>
          <label>Loại nội dung
            <select onChange={(event) => { setPage(0); setTargetType(event.target.value) }} value={targetType}>
              <option value="">Tất cả</option>
              <option value="COMIC">COMIC</option>
              <option value="CHAPTER">CHAPTER</option>
              <option value="COMMENT">COMMENT</option>
            </select>
          </label>
        </div>
      </section>
      <div style={{ height: 18 }} />
      {actionError && <AdminNotice tone="error">{actionError}</AdminNotice>}
      {loading && <AdminLoading label="Đang tải báo cáo…" />}
      {!loading && loadError !== null && <AdminError error={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && loadError === null && !result && (
        <AdminEmpty title="Chưa có dữ liệu báo cáo" description="Hiện chưa có báo cáo nào để hiển thị." />
      )}
      {!loading && !loadError && result && (
        result.content.length === 0
          ? <AdminEmpty title="Không có báo cáo phù hợp" description="Thử thay đổi bộ lọc trạng thái hoặc loại nội dung." />
          : <section className="admin-card-list">
            {result.content.map((report) => (
              <article className="admin-item-card" key={report.id}>
                <div className="admin-item-top">
                  <div>
                    <h3>Báo cáo #{report.id} · {report.targetType} #{report.targetId}</h3>
                    <p>
                      Gửi bởi {report.reporterUsername} · {report.reason}
                      <span className="admin-subline">Tạo lúc {formatAdminDate(report.createdAt)}</span>
                    </p>
                  </div>
                  <AdminStatus value={report.status} />
                </div>
                <p>{report.description || 'Người báo cáo không thêm mô tả.'}</p>
                {report.resolutionNote && <p><strong>Ghi chú xử lý:</strong> {report.resolutionNote}</p>}
                {report.status === 'OPEN' && (
                  <div className="admin-actions">
                    <button className="admin-button is-primary" disabled={busyId !== null} onClick={() => void applyAction(report, 'IN_PROGRESS')} type="button">
                      {busyId === report.id ? 'Đang gửi…' : 'Bắt đầu xử lý'}
                    </button>
                  </div>
                )}
                {report.status === 'IN_PROGRESS' && (
                  <>
                    <label className="admin-field">
                      Ghi chú kết luận (bắt buộc)
                      <input
                        className="admin-note-input"
                        maxLength={500}
                        onChange={(event) => setNotes((current) => ({ ...current, [report.id]: event.target.value }))}
                        value={notes[report.id] ?? ''}
                      />
                    </label>
                    <div className="admin-actions" style={{ marginTop: 12 }}>
                      <button className="admin-button is-success" disabled={busyId !== null || !notes[report.id]?.trim()} onClick={() => void applyAction(report, 'RESOLVED')} type="button">
                        Giải quyết
                      </button>
                      <button className="admin-button is-danger" disabled={busyId !== null || !notes[report.id]?.trim()} onClick={() => void applyAction(report, 'REJECTED')} type="button">
                        Từ chối
                      </button>
                    </div>
                  </>
                )}
                {(report.status === 'RESOLVED' || report.status === 'REJECTED') && (
                  <p className="admin-muted">Báo cáo đã kết thúc và không thể thay đổi kết luận.</p>
                )}
              </article>
            ))}
            <div className="admin-pagination">
              <span>{result.totalElements.toLocaleString()} báo cáo · Trang {result.page + 1} / {Math.max(result.totalPages, 1)}</span>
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
