import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage, refreshCurrentSession } from '../../services/api/apiClient'
import { subscriptionApi } from '../../services/api/subscriptionApi'
import type {
  PaymentOrderStatus,
  SubscriptionOverview,
  SubscriptionPlan,
} from '../../types/subscription'
import './SubscriptionPage.css'

const formatPrice = (amount: number) => new Intl.NumberFormat('vi-VN').format(amount)

const formatExpiry = (value: string | null) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value))
  : null

const formatOrderDate = (value: string) => new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
}).format(new Date(value))

const getPlanName = (code: PaymentOrderStatus['planCode']) =>
  code === 'CREATOR' ? 'Creator' : 'ComicHub AI'

const getOrderStatusLabel = (status: PaymentOrderStatus['status']) => ({
  PAID: 'Đã thanh toán',
  PENDING: 'Đang chờ xác nhận',
  FAILED: 'Thất bại',
}[status])

export function SubscriptionPage({ planCode }: { planCode: SubscriptionPlan['code'] }) {
  const { isAuthenticated } = useAuth()
  const [searchParams] = useSearchParams()
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [overview, setOverview] = useState<SubscriptionOverview | null>(null)
  const [paymentHistory, setPaymentHistory] = useState<PaymentOrderStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [checkoutOption, setCheckoutOption] = useState<string | null>(null)
  const [checkingTxnRef, setCheckingTxnRef] = useState<string | null>(null)
  const [reconciliationNotice, setReconciliationNotice] = useState<{
    txnRef: string
    message: string
  } | null>(null)
  const [error, setError] = useState('')
  const preferredPlan = searchParams.get('plan')
  const planPath = planCode === 'CREATOR' ? '/creator/plans' : '/plans'
  const hasPendingPayments = paymentHistory.some((order) => order.status === 'PENDING')
  const hasPendingOrder = (code: PaymentOrderStatus['planCode']) =>
    paymentHistory.some((order) => order.planCode === code && order.status === 'PENDING')

  useEffect(() => {
    let active = true
    subscriptionApi.listPlans()
      .then(async (items) => {
        if (!active) return
        setPlans(items)
        if (isAuthenticated) {
          try {
            const [current, history] = await Promise.all([
              subscriptionApi.getMine(),
              subscriptionApi.getPaymentHistory(),
            ])
            if (!active) return
            setOverview(current)
            setPaymentHistory(history)
            setError('')
          } catch (requestError: unknown) {
            if (active) setError(getApiErrorMessage(requestError))
          }
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated || !hasPendingPayments) return

    let active = true
    const refreshHistory = async () => {
      try {
        const history = await subscriptionApi.getPaymentHistory()
        if (active) setPaymentHistory(history)
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      }
    }

    const intervalId = window.setInterval(() => {
      void refreshHistory()
    }, 10_000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [hasPendingPayments, isAuthenticated])

  const startCheckout = async (
    planCode: SubscriptionPlan['code'],
    durationMonths: number,
  ) => {
    const option = `${planCode}-${durationMonths}`
    setCheckoutOption(option)
    setError('')
    try {
      const { paymentUrl } = await subscriptionApi.startCheckout(planCode, durationMonths)
      window.location.assign(paymentUrl)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
      setCheckoutOption(null)
    }
  }

  const checkWithVnPay = async (txnRef: string) => {
    setCheckingTxnRef(txnRef)
    setReconciliationNotice(null)
    setError('')
    try {
      const result = await subscriptionApi.checkVnPayStatus(txnRef)
      setPaymentHistory((history) => history.map((order) =>
        order.txnRef === txnRef ? result.order : order))
      setReconciliationNotice({ txnRef, message: result.message })
      if (result.order.status === 'PAID') {
        setOverview(await subscriptionApi.getMine())
        if (result.order.planCode === 'CREATOR') {
          await refreshCurrentSession()
        }
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setCheckingTxnRef(null)
    }
  }

  return (
    <main className="subscription-page">
      <header className="subscription-page__header">
        <p className="subscription-page__eyebrow">
          {planCode === 'CREATOR' ? 'CREATOR MEMBERSHIP' : 'READER MEMBERSHIP'}
        </p>
        <h1>{planCode === 'CREATOR' ? 'Gói Creator' : 'Gói dành cho độc giả'}</h1>
        <p>
          {planCode === 'CREATOR'
            ? 'Quản lý tác phẩm và sử dụng công cụ sáng tác trong Creator Studio.'
            : 'Đọc truyện vẫn miễn phí. Gói này mở quyền sử dụng ComicHub AI.'}
        </p>
      </header>

      {error && <p className="subscription-page__error" role="alert">{error}</p>}
      {loading ? (
        <p className="subscription-page__loading" role="status">Đang tải thông tin gói...</p>
      ) : (
        <section
          aria-label="Các gói thành viên"
          className="subscription-plans subscription-plans--single"
        >
          {plans.filter((plan) => plan.code === planCode).map((plan) => {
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
                {active && <p className="subscription-plan__status" role="status">
                  Đang hoạt động{expiry && ` đến ${formatExpiry(expiry)}`}
                </p>}
                <div className="subscription-plan__terms">
                  {plan.terms.map((term) => {
                    const option = `${plan.code}-${term.durationMonths}`
                    const pendingOrder = hasPendingOrder(plan.code)
                    return (
                      <div className="subscription-plan__term" key={term.durationMonths}>
                        <p className="subscription-plan__price">
                          <strong>
                            {term.priceVnd > 0
                              ? `${formatPrice(term.priceVnd)} ₫`
                              : 'Giá đang cập nhật'}
                          </strong>
                          <span> / {term.durationMonths} tháng</span>
                        </p>
                        {term.discountAmountVnd > 0 && (
                          <p className="subscription-plan__savings">
                            Tiết kiệm {formatPrice(term.discountAmountVnd)} ₫
                          </p>
                        )}
                        {!isAuthenticated ? (
                          <>
                            <Link
                              className="subscription-plan__button"
                              state={{ from: { pathname: planPath, search: `?plan=${plan.code}` } }}
                              to={plan.code === 'CREATOR' ? '/register/creator' : '/login'}
                            >
                              {plan.code === 'CREATOR'
                                ? 'Đăng ký Creator'
                                : 'Đăng nhập để đăng ký'}
                            </Link>
                            {plan.code === 'CREATOR' && (
                              <p className="subscription-plan__login">
                                Đã có tài khoản?{' '}
                                <Link
                                  state={{ from: { pathname: planPath, search: `?plan=${plan.code}` } }}
                                  to="/login"
                                >
                                  Đăng nhập
                                </Link>
                              </p>
                            )}
                          </>
                        ) : (
                          <button
                            className="subscription-plan__button"
                            disabled={
                              !term.purchaseEnabled
                              || checkoutOption !== null
                              || pendingOrder
                            }
                            onClick={() => void startCheckout(plan.code, term.durationMonths)}
                            type="button"
                          >
                            {checkoutOption === option
                              ? 'Đang chuyển đến VNPay...'
                              : pendingOrder
                                ? 'Đang chờ xác nhận giao dịch'
                              : !term.purchaseEnabled
                                ? 'Chưa mở đăng ký'
                                : active
                                  ? `Gia hạn thêm ${term.durationMonths} tháng`
                                  : `Đăng ký ${term.durationMonths} tháng`}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </section>
      )}
      {!loading && isAuthenticated && (
        <section aria-labelledby="payment-history-heading" className="payment-history">
          <div className="payment-history__heading">
            <h2 id="payment-history-heading">Lịch sử thanh toán</h2>
            <p>20 giao dịch gần nhất</p>
          </div>
          {paymentHistory.length === 0 ? (
            <p className="payment-history__empty">Bạn chưa có giao dịch thanh toán nào.</p>
          ) : (
            <ul className="payment-history__list">
              {paymentHistory.map((order) => (
                <li className="payment-history__order" key={order.txnRef}>
                  <div className="payment-history__details">
                    <strong>{getPlanName(order.planCode)} · {order.durationMonths} tháng</strong>
                    <span>{formatOrderDate(order.paidAt ?? order.createdAt)}</span>
                    <span className="payment-history__reference">
                      Mã giao dịch: {order.txnRef}
                    </span>
                    <Link
                      className="payment-history__action"
                      to={`/payment/result?status=${order.status === 'PENDING' ? 'pending' : order.status.toLowerCase()}&txnRef=${encodeURIComponent(order.txnRef)}`}
                    >
                      Xem chi tiết
                    </Link>
                    {order.status === 'PENDING' && (
                      <button
                        className="payment-history__action payment-history__action--button"
                        disabled={checkingTxnRef !== null}
                        onClick={() => void checkWithVnPay(order.txnRef)}
                        type="button"
                      >
                        {checkingTxnRef === order.txnRef
                          ? 'Đang hỏi VNPay...'
                          : 'Kiểm tra với VNPay'}
                      </button>
                    )}
                    {reconciliationNotice?.txnRef === order.txnRef && (
                      <span role="status">{reconciliationNotice.message}</span>
                    )}
                  </div>
                  <strong className="payment-history__amount">{formatPrice(order.amountVnd)} ₫</strong>
                  <span className={`payment-history__status payment-history__status--${order.status.toLowerCase()}`}>
                    {getOrderStatusLabel(order.status)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {hasPendingPayments && (
        <p className="subscription-page__note" role="status">
          Đơn PENDING chưa được backend xác nhận từ VNPay; đây không phải bước duyệt thủ công và
          không có thời gian chờ cố định. Đăng ký cùng gói đang khóa để tránh thanh toán trùng.
          Dùng “Xem chi tiết” để lấy mã giao dịch; đừng thanh toán lại trước khi đối chiếu.
        </p>
      )}
      <p className="subscription-page__note">
        Khi thanh toán thành công, kỳ hạn được kích hoạt hoặc cộng nối vào thời gian còn lại.
        Chỉ ghi nhận sau khi VNPay xác nhận.
      </p>
      {planCode === 'READER_AI' && (
        <p className="subscription-page__note">
          Muốn sáng tác truyện? <Link to="/creator/plans">Xem gói Creator riêng</Link>.
        </p>
      )}
    </main>
  )
}
