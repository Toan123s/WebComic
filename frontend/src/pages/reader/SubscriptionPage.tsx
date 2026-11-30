import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { subscriptionApi } from '../../services/api/subscriptionApi'
import type { SubscriptionOverview, SubscriptionPlan } from '../../types/subscription'
import './SubscriptionPage.css'

const formatPrice = (amount: number) => new Intl.NumberFormat('vi-VN').format(amount)

const formatExpiry = (value: string | null) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value))
  : null

export function SubscriptionPage() {
  const { isAuthenticated } = useAuth()
  const [searchParams] = useSearchParams()
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [overview, setOverview] = useState<SubscriptionOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null)
  const [error, setError] = useState('')
  const preferredPlan = searchParams.get('plan')

  useEffect(() => {
    let active = true
    Promise.all([
      subscriptionApi.listPlans(),
      isAuthenticated ? subscriptionApi.getMine() : Promise.resolve(null),
    ])
      .then(([items, current]) => {
        if (!active) return
        setPlans(items)
        setOverview(current)
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [isAuthenticated])

  const startCheckout = async (planCode: SubscriptionPlan['code']) => {
    setCheckoutPlan(planCode)
    setError('')
    try {
      const { paymentUrl } = await subscriptionApi.startCheckout(planCode)
      window.location.assign(paymentUrl)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
      setCheckoutPlan(null)
    }
  }

  return (
    <main className="subscription-page">
      <header className="subscription-page__header">
        <p className="subscription-page__eyebrow">COMICHUB MEMBERSHIP</p>
        <h1>Chọn gói phù hợp</h1>
        <p>Đọc truyện vẫn miễn phí. Gói tháng mở quyền dùng AI và công cụ sáng tác.</p>
      </header>

      {error && <p className="subscription-page__error" role="alert">{error}</p>}
      {loading ? (
        <p className="subscription-page__loading" role="status">Đang tải thông tin gói...</p>
      ) : (
        <section aria-label="Các gói thành viên" className="subscription-plans">
          {plans.map((plan) => {
            const active = plan.code === 'CREATOR'
              ? overview?.creatorAccessActive
              : overview?.readerAiAccessActive
            const expiry = plan.code === 'CREATOR'
              ? overview?.creatorExpiresAt
              : overview?.readerAiExpiresAt
            const highlighted = preferredPlan === plan.code
            return (
              <article
                className={`subscription-plan ${highlighted ? 'subscription-plan--highlighted' : ''}`}
                key={plan.code}
              >
                <p className="subscription-plan__eyebrow">
                  {plan.code === 'CREATOR' ? 'DÀNH CHO NHÀ SÁNG TẠO' : 'DÀNH CHO NGƯỜI ĐỌC'}
                </p>
                <h2>{plan.name}</h2>
                <p className="subscription-plan__description">{plan.description}</p>
                <p className="subscription-plan__price">
                  {plan.monthlyPriceVnd > 0
                    ? <><strong>{formatPrice(plan.monthlyPriceVnd)} ₫</strong><span> / tháng</span></>
                    : <strong>Giá đang cập nhật</strong>}
                </p>
                {active && <p className="subscription-plan__status" role="status">
                  Đang hoạt động{expiry && ` đến ${formatExpiry(expiry)}`}
                </p>}
                {!isAuthenticated ? (
                  <Link
                    className="subscription-plan__button"
                    state={{ from: { pathname: '/plans', search: `?plan=${plan.code}` } }}
                    to="/login"
                  >
                    Đăng nhập để đăng ký
                  </Link>
                ) : (
                  <button
                    className="subscription-plan__button"
                    disabled={!plan.purchaseEnabled || checkoutPlan !== null}
                    onClick={() => void startCheckout(plan.code)}
                    type="button"
                  >
                    {checkoutPlan === plan.code
                      ? 'Đang chuyển đến VNPay...'
                      : active
                        ? 'Gia hạn gói'
                        : plan.purchaseEnabled
                          ? 'Thanh toán qua VNPay'
                          : 'Chưa mở đăng ký'}
                  </button>
                )}
              </article>
            )
          })}
        </section>
      )}
      <p className="subscription-page__note">
        Gia hạn thủ công theo tháng. Thanh toán chỉ được ghi nhận sau khi VNPay xác nhận.
      </p>
    </main>
  )
}
