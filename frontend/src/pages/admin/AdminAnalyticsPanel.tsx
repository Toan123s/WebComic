import { useEffect, useState, type FormEvent } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminStatus } from '../../components/admin/AdminPrimitives'
import { formatAdminDate } from '../../components/admin/adminUtils'
import { adminApi } from '../../services/api/adminApi'
import type { AdminAnalyticsPeriod, AdminAnalyticsSummary } from '../../types/admin'
import './admin-analytics.css'

const pageSize = 10

const periodLabels: Record<AdminAnalyticsPeriod, string> = {
  TODAY: 'Hôm nay',
  LAST_7_DAYS: '7 ngày gần nhất',
  LAST_30_DAYS: '30 ngày gần nhất',
}

function formatVnd(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`
}

function formatShortDate(value: string): string {
  const [, month, day] = value.split('-')
  return `${day}/${month}`
}

function planLabel(code: string): string {
  switch (code) {
    case 'READER_AI': return 'Reader AI'
    case 'CREATOR': return 'Creator'
    default: return code
  }
}

function TrendChart({
  title,
  description,
  values,
  formatValue,
}: {
  title: string
  description: string
  values: Array<{ date: string; value: number }>
  formatValue: (value: number) => string
}) {
  const maxValue = Math.max(1, ...values.map((entry) => entry.value))

  return (
    <section className="admin-panel admin-analytics-panel">
      <div className="admin-section-heading">
        <div><h2>{title}</h2><p>{description}</p></div>
      </div>
      <div aria-label={title} className="admin-analytics-chart" role="img">
        {values.map((entry) => (
          <div className="admin-analytics-chart__column" key={entry.date}>
            <span className="admin-analytics-chart__tooltip">
              {formatValue(entry.value)}
            </span>
            <div className="admin-analytics-chart__bar-area">
              <span
                className="admin-analytics-chart__bar"
                style={{ height: entry.value > 0 ? `${Math.max((entry.value / maxValue) * 100, 2)}%` : '0%' }}
                title={`${entry.date}: ${formatValue(entry.value)}`}
              />
            </div>
            <span className="admin-analytics-chart__date">{formatShortDate(entry.date)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function MetricCard({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <article className="admin-analytics-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}

export function AdminAnalyticsPanel() {
  const [period, setPeriod] = useState<AdminAnalyticsPeriod>('LAST_30_DAYS')
  const [result, setResult] = useState<AdminAnalyticsSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setError(null)
        }
        return adminApi.getAnalytics(period, page, pageSize, query)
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
  }, [period, page, query, attempt])

  const applySearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPage(0)
    setQuery(searchInput.trim())
  }

  const clearSearch = () => {
    setSearchInput('')
    setQuery('')
    setPage(0)
  }

  return (
    <section className="admin-analytics">
      <div className="admin-analytics-heading">
        <div>
          <span className="admin-eyebrow">PHÂN TÍCH</span>
          <h2>Doanh thu và người dùng</h2>
          <p>Doanh thu tính từ đơn đã thanh toán; không bao gồm hoàn tiền.</p>
        </div>
        <label className="admin-analytics-period">
          Khoảng thời gian
          <select
            onChange={(event) => {
              setPage(0)
              setPeriod(event.target.value as AdminAnalyticsPeriod)
            }}
            value={period}
          >
            {Object.entries(periodLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>

      {loading && <AdminLoading label="Đang tải thống kê…" />}
      {!loading && error !== null && (
        <AdminError error={error} onRetry={() => setAttempt((value) => value + 1)} />
      )}
      {!loading && error === null && result && (
        <>
          <p className="admin-analytics-range">
            Khoảng dữ liệu: {formatAdminDate(result.fromDate)} – {formatAdminDate(result.toDate)}
          </p>

          <div className="admin-analytics-metrics">
            <MetricCard
              detail="Tổng tiền từ đơn PAID trong kỳ"
              label="Doanh thu đã thanh toán"
              value={formatVnd(result.grossRevenueVnd)}
            />
            <MetricCard
              detail="Giao dịch thành công trong kỳ"
              label="Đơn đã thanh toán"
              value={result.paidOrderCount.toLocaleString('vi-VN')}
            />
            <MetricCard
              detail={`Trong kỳ · tổng cộng ${result.totalUsers.toLocaleString('vi-VN')} tài khoản`}
              label="Người dùng mới"
              value={result.newUsers.toLocaleString('vi-VN')}
            />
            <MetricCard
              detail="Còn hiệu lực tại thời điểm hiện tại"
              label="Người dùng có thuê bao"
              value={result.activeSubscribers.toLocaleString('vi-VN')}
            />
          </div>

          <div className="admin-analytics-trends">
            <TrendChart
              description="Tổng giá trị đơn PAID mỗi ngày."
              formatValue={formatVnd}
              title="Doanh thu theo ngày"
              values={result.revenueTrend.map((entry) => ({
                date: entry.date,
                value: entry.amountVnd,
              }))}
            />
            <TrendChart
              description="Số tài khoản được tạo mỗi ngày."
              formatValue={(value) => value.toLocaleString('vi-VN')}
              title="Đăng ký người dùng theo ngày"
              values={result.userRegistrationTrend.map((entry) => ({
                date: entry.date,
                value: entry.registrations,
              }))}
            />
          </div>

          <div className="admin-analytics-breakdowns">
            <section className="admin-panel admin-analytics-panel">
              <div className="admin-section-heading">
                <div><h2>Doanh thu theo gói</h2><p>Chỉ tính giao dịch đã thanh toán trong kỳ.</p></div>
              </div>
              {result.revenueByPlan.length === 0
                ? <AdminEmpty title="Chưa có doanh thu" description="Không có đơn thanh toán thành công trong khoảng thời gian này." />
                : <div className="admin-analytics-breakdown-list">
                  {result.revenueByPlan.map((entry) => (
                    <div className="admin-analytics-breakdown-row" key={entry.planCode}>
                      <span><strong>{planLabel(entry.planCode)}</strong><small>{entry.paidOrderCount} đơn</small></span>
                      <strong>{formatVnd(entry.amountVnd)}</strong>
                    </div>
                  ))}
                </div>}
            </section>
            <section className="admin-panel admin-analytics-panel">
              <div className="admin-section-heading">
                <div><h2>Thuê bao đang hoạt động</h2><p>{result.activeSubscribers} người dùng có ít nhất một gói còn hạn.</p></div>
              </div>
              {result.subscriptionsByPlan.length === 0
                ? <AdminEmpty title="Chưa có thuê bao hoạt động" description="Hiện không có gói trả phí nào còn hiệu lực." />
                : <div className="admin-analytics-breakdown-list">
                  {result.subscriptionsByPlan.map((entry) => (
                    <div className="admin-analytics-breakdown-row" key={entry.planCode}>
                      <strong>{planLabel(entry.planCode)}</strong>
                      <strong>{entry.activeSubscriptions.toLocaleString('vi-VN')} gói</strong>
                    </div>
                  ))}
                </div>}
            </section>
          </div>

          <section className="admin-panel admin-analytics-panel">
            <div className="admin-section-heading">
              <div>
                <h2>Tình trạng tài khoản</h2>
                <p>Tổng số tài khoản hiện có trong hệ thống.</p>
              </div>
            </div>
            <div className="admin-analytics-statuses">
              <span>Tổng <strong>{result.totalUsers.toLocaleString('vi-VN')}</strong></span>
              <span>Đang hoạt động <strong>{result.activeUsers.toLocaleString('vi-VN')}</strong></span>
              <span>Bị khóa <strong>{result.bannedUsers.toLocaleString('vi-VN')}</strong></span>
              <span>Không hoạt động <strong>{result.inactiveUsers.toLocaleString('vi-VN')}</strong></span>
            </div>
          </section>

          <section className="admin-panel admin-analytics-panel">
            <div className="admin-section-heading">
              <div>
                <h2>Chi tiết theo người dùng</h2>
                <p>Xếp theo số tiền đã thanh toán trong kỳ; không hiển thị email.</p>
              </div>
            </div>
            <form className="admin-analytics-search" onSubmit={applySearch}>
              <label>
                Tìm theo tên đăng nhập hoặc ID
                <input
                  maxLength={100}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Nhập username hoặc ID"
                  value={searchInput}
                />
              </label>
              <button className="admin-button is-primary" type="submit">Tìm</button>
              {query && <button className="admin-button" onClick={clearSearch} type="button">Xóa lọc</button>}
            </form>

            {result.users.content.length === 0
              ? <AdminEmpty title="Không có người dùng phù hợp" description="Thử thay đổi từ khóa tìm kiếm." />
              : <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Người dùng</th>
                      <th>Trạng thái</th>
                      <th>Ngày tham gia</th>
                      <th>Đơn đã trả</th>
                      <th>Đã thanh toán</th>
                      <th>Thanh toán gần nhất</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.users.content.map((user) => (
                      <tr key={user.userId}>
                        <td><strong>@{user.username}</strong><span className="admin-subline">#{user.userId}</span></td>
                        <td><AdminStatus value={user.status} /></td>
                        <td>{formatAdminDate(user.registeredAt)}</td>
                        <td>{user.paidOrderCount.toLocaleString('vi-VN')}</td>
                        <td>{formatVnd(user.amountPaidVnd)}</td>
                        <td>{formatAdminDate(user.lastPaidAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>}

            <div className="admin-analytics-pagination">
              <span>{result.users.totalElements.toLocaleString('vi-VN')} tài khoản</span>
              <div className="admin-actions">
                <button
                  className="admin-button"
                  disabled={page <= 0}
                  onClick={() => setPage((value) => value - 1)}
                  type="button"
                >
                  Trước
                </button>
                <span>Trang {result.users.totalPages === 0 ? 0 : page + 1} / {result.users.totalPages}</span>
                <button
                  className="admin-button"
                  disabled={page >= result.users.totalPages - 1}
                  onClick={() => setPage((value) => value + 1)}
                  type="button"
                >
                  Tiếp
                </button>
              </div>
            </div>
          </section>
        </>
      )}
    </section>
  )
}
