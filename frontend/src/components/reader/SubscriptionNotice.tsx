import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { subscriptionApi } from '../../services/api/subscriptionApi'
import type { SubscriptionOverview } from '../../types/subscription'

export function SubscriptionNotice() {
  const { isAuthenticated } = useAuth()
  const [overview, setOverview] = useState<SubscriptionOverview | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!isAuthenticated) {
      return () => { active = false }
    }

    subscriptionApi.getMine()
      .then((result) => {
        if (active) {
          setOverview(result)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setOverview(null)
          setError(getApiErrorMessage(requestError))
        }
      })
    return () => { active = false }
  }, [isAuthenticated])

  if (!isAuthenticated) return null
  if (error) {
    return <p className="inline-notice" role="alert">Không thể tải trạng thái gói: {error}</p>
  }
  if (!overview || overview.readerAiStatus !== 'EXPIRED') {
    return null
  }

  return (
    <aside className="subscription-notice" role="status">
      <p>Gói ComicHub AI đã hết hạn. Bạn vẫn có thể đọc truyện miễn phí.</p>
      <Link to="/plans">Gia hạn gói Reader AI</Link>
    </aside>
  )
}
