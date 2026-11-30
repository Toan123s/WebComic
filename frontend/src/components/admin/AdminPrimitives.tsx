import type { ReactNode } from 'react'
import { ErrorMessage } from '../common/ErrorMessage'
import { Loading } from '../common/Loading'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { isAdminForbidden } from './adminUtils'

export function AdminPage({
  eyebrow = 'COMICHUB · ADMIN',
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: string
  title: string
  description: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="admin-page">
      <header className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {actions && <div className="admin-page-actions">{actions}</div>}
      </header>
      {children}
    </main>
  )
}

export function AdminLoading({ label = 'Đang tải dữ liệu quản trị…' }: { label?: string }) {
  return (
    <section className="admin-panel admin-state-panel">
      <Loading label={label} />
    </section>
  )
}

export function AdminError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  if (isAdminForbidden(error)) {
    return (
      <section className="admin-panel admin-access-denied" role="alert">
        <span className="admin-state-icon" aria-hidden="true">!</span>
        <div>
          <h2>Không đủ quyền truy cập</h2>
          <p>Tài khoản hiện tại không được phép xem dữ liệu này. Hãy đăng nhập bằng tài khoản có quyền phù hợp.</p>
        </div>
      </section>
    )
  }
  return (
    <div className="admin-error">
      <ErrorMessage
        message={getApiErrorMessage(error)}
        onRetry={onRetry}
      />
    </div>
  )
}

export function AdminEmpty({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <section className="admin-empty">
      <span className="admin-empty-mark" aria-hidden="true">✓</span>
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  )
}

export function AdminNotice({
  children,
  tone = 'info',
}: {
  children: ReactNode
  tone?: 'info' | 'success' | 'error'
}) {
  return <p className={`admin-notice is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>
}

export function AdminMetric({
  label,
  value,
  detail,
  accent = 'coral',
}: {
  label: string
  value: number
  detail: string
  accent?: 'coral' | 'amber' | 'mint' | 'lavender'
}) {
  return (
    <article className={`admin-metric is-${accent}`}>
      <span className="admin-metric-label">{label}</span>
      <strong>{value.toLocaleString()}</strong>
      <span className="admin-metric-detail">{detail}</span>
    </article>
  )
}

export function AdminStatus({ value }: { value: string }) {
  const normalized = value.toLowerCase().replaceAll('_', '-')
  return <span className={`admin-status is-${normalized}`}>{value.replaceAll('_', ' ')}</span>
}
