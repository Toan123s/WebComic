import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatCreatorStatus } from './creatorUtils'

export function CreatorStatus({ value }: { value: string }) {
  const statusClass = value.toLocaleLowerCase().replaceAll('_', '-')
  return <span className={`creator-status creator-status--${statusClass}`}>{formatCreatorStatus(value)}</span>
}

export function CreatorPage({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="creator-page">
      <header className="creator-page__header">
        <div>
          <p className="creator-page__eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          {description && <p className="creator-page__description">{description}</p>}
        </div>
        {actions && <div className="creator-page__actions">{actions}</div>}
      </header>
      {children}
    </main>
  )
}

export function CreatorEmptyState({
  title,
  description,
  actionLabel,
  actionTo,
}: {
  title: string
  description: string
  actionLabel?: string
  actionTo?: string
}) {
  return (
    <section className="creator-empty" aria-live="polite">
      <span className="creator-empty__mark" aria-hidden="true">C</span>
      <h2>{title}</h2>
      <p>{description}</p>
      {actionLabel && actionTo && (
        <Link className="creator-button creator-button--primary" to={actionTo}>
          {actionLabel}
        </Link>
      )}
    </section>
  )
}

export function CreatorPanel({
  heading,
  description,
  action,
  children,
}: {
  heading: string
  description?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="creator-panel">
      <header className="creator-panel__heading">
        <div>
          <h2>{heading}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export function CreatorNotice({
  children,
  tone = 'info',
}: {
  children: ReactNode
  tone?: 'info' | 'success' | 'error'
}) {
  return <div className={`creator-notice creator-notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
}
