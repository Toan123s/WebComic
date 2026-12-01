import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminEmpty, AdminError, AdminLoading, AdminMetric, AdminPage } from '../../components/admin/AdminPrimitives'
import { adminApi } from '../../services/api/adminApi'
import type { AdminDashboardSummary } from '../../types/admin'
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel'
import './admin.css'

export function AdminDashboardPage() {
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setError(null)
        }
        return adminApi.getDashboard()
      })
      .then((result) => {
        if (active) setSummary(result)
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [attempt])

  return (
    <AdminPage
      title="Tổng quan"
      description="Theo dõi doanh thu, tăng trưởng người dùng và các công việc quản trị cần xử lý."
      actions={
        <button className="admin-button" onClick={() => setAttempt((value) => value + 1)} type="button">
          Làm mới
        </button>
      }
    >
      <AdminAnalyticsPanel key={attempt} />
      {loading && <AdminLoading label="Đang tải số liệu quản trị…" />}
      {!loading && error !== null && <AdminError error={error} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && error === null && !summary && (
        <AdminEmpty title="Chưa có số liệu tổng quan" description="Hiện chưa có dữ liệu để hiển thị. Hãy thử tải lại trang." />
      )}
      {!loading && !error && summary && (
        <>
          <div className="admin-grid admin-metrics-grid">
            <AdminMetric accent="coral" detail="Trong hàng đợi kiểm duyệt" label="Truyện chờ duyệt" value={summary.pendingComics} />
            <AdminMetric accent="lavender" detail="Nội dung gửi cập nhật" label="Bản sửa truyện" value={summary.pendingComicRevisions} />
            <AdminMetric accent="amber" detail="Trong hàng đợi kiểm duyệt" label="Chương chờ duyệt" value={summary.pendingChapters} />
            <AdminMetric accent="mint" detail="Nội dung gửi cập nhật" label="Bản sửa chương" value={summary.pendingChapterRevisions} />
            <AdminMetric accent="lavender" detail="Chờ kiểm duyệt" label="Bình luận chờ duyệt" value={summary.pendingComments} />
            <AdminMetric accent="coral" detail="Chưa có người xử lý" label="Báo cáo mới" value={summary.openReports} />
            <AdminMetric accent="amber" detail="Đang được xử lý" label="Báo cáo đang xử lý" value={summary.inProgressReports} />
          </div>
          <section className="admin-panel">
            <div className="admin-section-heading">
              <div>
                <h2>Truy cập nhanh</h2>
                <p>Số liệu được tải trực tiếp từ hệ thống. Chọn một khu vực để tiếp tục xử lý.</p>
              </div>
            </div>
            <div className="admin-quick-links">
              <Link className="admin-quick-link" to="/admin/comics">
                <span><strong>Kiểm duyệt nội dung</strong><small>Truyện, chương và các bản cập nhật</small></span>
                <span className="admin-quick-link__count">
                  {summary.pendingComics + summary.pendingComicRevisions + summary.pendingChapters + summary.pendingChapterRevisions}
                </span>
              </Link>
              <Link className="admin-quick-link" to="/admin/comments">
                <span><strong>Bình luận</strong><small>Chờ kiểm duyệt</small></span>
                <span className="admin-quick-link__count">{summary.pendingComments}</span>
              </Link>
              <Link className="admin-quick-link" to="/admin/reports">
                <span><strong>Báo cáo</strong><small>Mới và đang được xử lý</small></span>
                <span className="admin-quick-link__count">{summary.openReports + summary.inProgressReports}</span>
              </Link>
              <Link className="admin-quick-link" to="/admin/users">
                <span><strong>Người dùng</strong><small>Tra cứu và quản lý tài khoản</small></span>
                <span aria-hidden="true" className="admin-quick-link__count">→</span>
              </Link>
            </div>
          </section>
        </>
      )}
    </AdminPage>
  )
}
