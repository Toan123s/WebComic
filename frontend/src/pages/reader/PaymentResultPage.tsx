import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { authApi } from '../../services/api/authApi'
import { getApiErrorMessage, readSession, writeSession } from '../../services/api/apiClient'
import { subscriptionApi } from '../../services/api/subscriptionApi'
import type { PaymentOrderStatus } from '../../types/subscription'

export function PaymentResultPage() {
  const { isAuthenticated } = useAuth()
  const [searchParams] = useSearchParams()
  const initialStatus = searchParams.get('status') ?? 'pending'
  const txnRef = searchParams.get('txnRef')
  const [order, setOrder] = useState<PaymentOrderStatus | null>(null)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(Boolean(txnRef && isAuthenticated))

  useEffect(() => {
    let active = true
    const loadResult = async () => {
      if (!txnRef || !isAuthenticated) {
        return
      }
      try {
        const currentOrder = await subscriptionApi.getOrder(txnRef)
        if (!active) return
        setOrder(currentOrder)
        if (currentOrder.status === 'PAID') {
          const currentSession = readSession()
          if (currentSession) {
            const refreshed = await authApi.refresh(currentSession.refreshToken)
            if (active) writeSession(refreshed)
          }
        }
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setChecking(false)
      }
    }
    void loadResult()
    return () => { active = false }
  }, [isAuthenticated, txnRef])

  const status = order?.status === 'PAID'
    ? 'success'
    : order?.status === 'FAILED'
      ? 'failed'
      : initialStatus

  return (
    <main className="subscription-page payment-result">
      <section className="payment-result__card" aria-live="polite">
        <p className="subscription-page__eyebrow">KẾT QUẢ THANH TOÁN</p>
        <h1>
          {checking
            ? 'Đang xác nhận giao dịch...'
            : status === 'success'
              ? 'Thanh toán thành công'
              : status === 'failed'
                ? 'Giao dịch chưa hoàn tất'
                : 'Đang chờ xác nhận'}
        </h1>
        <p>
          {status === 'success'
            ? 'Gói của bạn đã được kích hoạt. Bạn có thể tiếp tục sử dụng ComicHub.'
            : status === 'failed'
              ? 'VNPay không xác nhận giao dịch thành công. Gói chưa được kích hoạt.'
              : 'Nếu vừa thanh toán, hệ thống sẽ cập nhật ngay sau khi VNPay xác nhận.'}
        </p>
        {order && <p className="payment-result__reference">
          Mã giao dịch: <strong>{order.txnRef}</strong>
        </p>}
        {error && <p className="subscription-page__error" role="alert">{error}</p>}
        <div className="payment-result__actions">
          {status === 'success' && order?.planCode === 'CREATOR' && (
            <Link className="subscription-plan__button" to="/studio">Mở Creator Studio</Link>
          )}
          <Link className="subscription-plan__button" to="/plans">Xem các gói</Link>
          <Link className="payment-result__back" to="/">Về trang đọc</Link>
        </div>
      </section>
    </main>
  )
}
