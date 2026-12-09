import { useEffect, useState, type FormEvent } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminStatus } from '../../components/admin/AdminPrimitives'
import { formatAdminDate } from '../../components/admin/adminUtils'
import { adminApi } from '../../services/api/adminApi'
import type { AdminAnalyticsPeriod, AdminAnalyticsSummary } from '../../types/admin'
import { downloadAnalyticsWorkbook } from './adminAnalyticsExport'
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

function getDateLabelIndexes(length: number): number[] {
  const labelCount = Math.min(5, length)
  if (labelCount <= 1) return length === 0 ? [] : [0]
  return Array.from({ length: labelCount }, (_, index) =>
    Math.round((index * (length - 1)) / (labelCount - 1)),
  )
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
  const chartWidth = 640
  const chartHeight = 220
  const padding = { top: 16, right: 12, bottom: 30, left: 12 }
  const plotWidth = chartWidth - padding.left - padding.right
  const plotHeight = chartHeight - padding.top - padding.bottom
  const maxValue = Math.max(1, ...values.map((entry) => entry.value))
  const x = (index: number) => values.length <= 1
    ? padding.left + plotWidth / 2
    : padding.left + (index / (values.length - 1)) * plotWidth
  const y = (value: number) =>
    padding.top + plotHeight - (value / maxValue) * plotHeight
  const points = values.map((entry, index) => ({
    ...entry,
    x: x(index),
    y: y(entry.value),
  }))
  const linePoints = points.map((point) => `${point.x},${point.y}`).join(' ')
  const dateLabelIndexes = getDateLabelIndexes(values.length)

  return (
    <section className="admin-panel admin-analytics-panel">
      <div className="admin-section-heading">
        <div><h2>{title}</h2><p>{description}</p></div>
      </div>
      <svg
        aria-label={title}
        className="admin-analytics-chart"
        role="img"
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        preserveAspectRatio="none"
      >
        <title>{title}</title>
        <desc>{description}</desc>
        {[0, 0.5, 1].map((fraction) => {
          const gridY = padding.top + plotHeight * fraction
          return (
            <line
              className="admin-analytics-chart__grid"
              key={fraction}
              x1={padding.left}
              x2={chartWidth - padding.right}
              y1={gridY}
              y2={gridY}
            />
          )
        })}
        {points.length > 1 && (
          <polyline
            className="admin-analytics-chart__line"
            points={linePoints}
          />
        )}
        {points.map((point) => (
          <circle
            className="admin-analytics-chart__point"
            cx={point.x}
            cy={point.y}
            key={point.date}
            r="3.5"
          >
            <title>{`${point.date}: ${formatValue(point.value)}`}</title>
          </circle>
        ))}
        <line
          className="admin-analytics-chart__axis"
          x1={padding.left}
          x2={chartWidth - padding.right}
          y1={padding.top + plotHeight}
          y2={padding.top + plotHeight}
        />
        {dateLabelIndexes.map((index) => {
          const point = points[index]
          const textAnchor = index === 0
            ? 'start'
            : index === points.length - 1
              ? 'end'
              : 'middle'
          return (
            <text
              className="admin-analytics-chart__date"
              key={point.date}
              textAnchor={textAnchor}
              x={point.x}
              y={chartHeight - 6}
            >
              {formatShortDate(point.date)}
            </text>
          )
        })}
      </svg>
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
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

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

  const exportExcel = async () => {
    if (!result) return
    setExporting(true)
    setExportError(null)
    try {
      downloadAnalyticsWorkbook(result, periodLabels[result.period])
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Lỗi không xác định'
      setExportError(`Không thể tạo file Excel: ${detail}`)
    } finally {
      setExporting(false)
    }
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
        <div className="admin-analytics-actions">
          <button
            className="admin-button"
            disabled={!result || loading || error !== null || exporting}
            onClick={() => window.print()}
            title="Mở hộp thoại in để lưu báo cáo thành PDF"
            type="button"
          >
            Xuất PDF
          </button>
          <button
            className="admin-button is-primary"
            disabled={!result || loading || error !== null || exporting}
            onClick={() => void exportExcel()}
            type="button"
          >
            {exporting ? 'Đang xuất…' : 'Xuất Excel'}
          </button>
        </div>
      </div>

      {loading && <AdminLoading label="Đang tải thống kê…" />}
      {!loading && error !== null && (
        <AdminError error={error} onRetry={() => setAttempt((value) => value + 1)} />
      )}
      {!loading && error === null && result && (
        <>
          {exportError && <p className="admin-analytics-export-error" role="alert">{exportError}</p>}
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
              detail="Doanh thu chia cho số đơn thành công"
              label="Giá trị trung bình / đơn"
              value={formatVnd(result.paidOrderCount === 0
                ? 0
                : Math.round(result.grossRevenueVnd / result.paidOrderCount))}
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
            <TrendChart
              description="Số đơn thanh toán thành công mỗi ngày."
              formatValue={(value) => value.toLocaleString('vi-VN')}
              title="Đơn đã thanh toán theo ngày"
              values={result.revenueTrend.map((entry) => ({
                date: entry.date,
                value: entry.paidOrderCount,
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
                      <span>
                        <strong>{planLabel(entry.planCode)}</strong>
                        <small>
                          {entry.paidOrderCount.toLocaleString('vi-VN')} đơn · {' '}
                          {result.grossRevenueVnd === 0
                            ? '0'
                            : ((entry.amountVnd / result.grossRevenueVnd) * 100).toLocaleString('vi-VN', {
                              maximumFractionDigits: 1,
                            })}% doanh thu
                        </small>
                      </span>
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

          <section className="admin-panel admin-analytics-panel admin-analytics-users">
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
