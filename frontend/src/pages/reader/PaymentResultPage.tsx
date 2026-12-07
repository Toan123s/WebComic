import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import {
  getApiErrorMessage,
  refreshCurrentSession,
} from '../../services/api/apiClient'
import { subscriptionApi } from '../../services/api/subscriptionApi'
import type { PaymentOrderStatus } from '../../types/subscription'

function formatVnd(amountVnd: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amountVnd)} ₫`
}

export function PaymentResultPage() {
  const { isAuthenticated } = useAuth()
  const [searchParams] = useSearchParams()
  const initialStatus = searchParams.get('status') ?? 'pending'
  const txnRef = searchParams.get('txnRef')
  const [order, setOrder] = useState<PaymentOrderStatus | null>(null)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(Boolean(txnRef && isAuthenticated))
  const [checkingVnPay, setCheckingVnPay] = useState(false)
  const [reconciliationMessage, setReconciliationMessage] = useState('')
  const [confirmationTimedOut, setConfirmationTimedOut] = useState(false)

  useEffect(() => {
    let active = true
    const loadResult = async () => {
      if (!txnRef || !isAuthenticated) {
        return
      }
      try {
        const deadline = Date.now() + 60_000
        let reconciliationAttemptAt = 0
        let currentOrder: PaymentOrderStatus
        do {
          currentOrder = await subscriptionApi.getOrder(txnRef)
          if (!active) return
          setOrder(currentOrder)
          if (currentOrder.status !== 'PENDING') break

          if (Date.now() - reconciliationAttemptAt >= 8_000) {
            reconciliationAttemptAt = Date.now()
            try {
              const reconciliation = await subscriptionApi.checkVnPayStatus(txnRef)
              if (!active) return
              currentOrder = reconciliation.order
              setOrder(reconciliation.order)
              setReconciliationMessage(reconciliation.message)
              if (currentOrder.status === 'PAID' && currentOrder.planCode === 'CREATOR') {
                await refreshCurrentSession()
              }
              if (currentOrder.status !== 'PENDING') break
            } catch (reconciliationError) {
              if (active) setError(getApiErrorMessage(reconciliationError))
            }
          }
          if (Date.now() >= deadline) break
          await new Promise((resolve) => window.setTimeout(resolve, 2_000))
        } while (active)

        if (!active) return
        if (currentOrder.status === 'PENDING') {
          setConfirmationTimedOut(true)
        }
        if (currentOrder.status === 'PAID' && currentOrder.planCode === 'CREATOR') {
          await refreshCurrentSession()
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

  const checkWithVnPay = async () => {
    if (!txnRef) return
    setCheckingVnPay(true)
    setReconciliationMessage('')
    setError('')
    try {
      const result = await subscriptionApi.checkVnPayStatus(txnRef)
      setOrder(result.order)
      setReconciliationMessage(result.message)
      if (result.order.status === 'PAID' && result.order.planCode === 'CREATOR') {
        await refreshCurrentSession()
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setCheckingVnPay(false)
    }
  }

  const status = order?.status === 'PAID'
    ? 'success'
    : order?.status === 'FAILED'
      ? 'failed'
      : order?.status === 'PENDING' || checking || txnRef
        ? 'pending'
        : initialStatus
  const planName = order?.planCode === 'CREATOR' ? 'Creator' : 'ComicHub AI'
  const orderStatus = order?.status === 'PAID'
    ? 'Đã thanh toán'
    : order?.status === 'FAILED'
      ? 'Thất bại'
      : 'Đang chờ xử lý'

  return (
    <main className="subscription-page payment-result">
      <section className="payment-result__card" aria-live="polite">
        <p className="subscription-page__eyebrow">KẾT QUẢ THANH TOÁN</p>
        <h1>
          {!isAuthenticated && txnRef
            ? 'Cần đăng nhập để xác nhận thanh toán'
            : checking && status === 'pending'
            ? 'Đang cập nhật trạng thái từ VNPay...'
            : status === 'pending' && confirmationTimedOut
              ? 'Chưa nhận được xác nhận từ VNPay'
            : status === 'success'
              ? 'Thanh toán thành công'
              : status === 'amount_mismatch'
                ? 'Số tiền thanh toán chưa khớp'
              : status === 'failed'
                ? 'Giao dịch chưa hoàn tất'
              : status === 'invalid'
                ? 'Không xác minh được giao dịch'
                : 'Đang chờ xác nhận'}
        </h1>
        <p>
          {!isAuthenticated && txnRef
            ? 'Phiên đăng nhập đã kết thúc hoặc chưa được khôi phục. Vui lòng đăng nhập lại để xem đơn và đối chiếu VNPay; không thanh toán lại.'
            : checking && status === 'pending'
            ? 'Đang chờ VNPay xác nhận giao dịch. Hệ thống sẽ tự kích hoạt gói khi nhận được xác nhận hợp lệ; không cần duyệt thủ công và không thanh toán lại.'
            : status === 'pending' && confirmationTimedOut
              ? 'Đơn vẫn đang PENDING. Trang này đã tự đối chiếu VNPay trong 60 giây nhưng chưa nhận được xác nhận hợp lệ; không có thời gian chờ cố định. Đừng thanh toán lại. Cần đối chiếu callback/IPN với VNPay.'
            : status === 'success'
            ? 'Gói của bạn đã được kích hoạt. Bạn có thể tiếp tục sử dụng ComicHub.'
            : status === 'amount_mismatch'
              ? 'Số tiền hoặc loại tiền VNPay gửi về không khớp với đơn hàng. Gói chưa được kích hoạt; vui lòng không thanh toán lại.'
            : status === 'failed'
              ? 'VNPay không xác nhận giao dịch thành công. Gói chưa được kích hoạt.'
            : status === 'invalid'
              ? 'Phản hồi giao dịch không xác minh được hoặc không khớp với đơn hàng. Gói chưa được kích hoạt; vui lòng kiểm tra lịch sử và không thanh toán lại.'
              : 'Chưa nhận được xác nhận cuối cùng từ VNPay. Gói sẽ tự kích hoạt khi VNPay xác nhận; không cần duyệt thủ công. Nếu đơn vẫn đang chờ, kiểm tra lại lịch sử sau ít phút và đừng thanh toán lại.'}
        </p>
        {order && (
          <>
            <p className="payment-result__reference">
              Gói: <strong>{planName} · {order.durationMonths} tháng</strong>
              {' · '}
              Số tiền: <strong>{formatVnd(order.amountVnd)}</strong>
            </p>
            <p className="payment-result__reference">
              Trạng thái đơn: <strong>{orderStatus}</strong>
            </p>
            <p className="payment-result__reference">
              Mã giao dịch: <strong>{order.txnRef}</strong>
            </p>
          </>
        )}
        {error && <p className="subscription-page__error" role="alert">{error}</p>}
        {reconciliationMessage && <p role="status">{reconciliationMessage}</p>}
        <div className="payment-result__actions">
          {!isAuthenticated && txnRef && (
            <Link
              className="subscription-plan__button"
              state={{ from: window.location.pathname + window.location.search }}
              to="/login"
            >
              Đăng nhập để xem kết quả
            </Link>
          )}
          {order?.status === 'PENDING' && isAuthenticated && (
            <button
              className="subscription-plan__button"
              disabled={checkingVnPay}
              onClick={() => void checkWithVnPay()}
              type="button"
            >
              {checkingVnPay ? 'Đang hỏi VNPay...' : 'Kiểm tra với VNPay'}
            </button>
          )}
          {status === 'success' && order?.planCode === 'CREATOR' && (
            <Link className="subscription-plan__button" to="/studio">Mở Creator Studio</Link>
          )}
          {order && (
            <Link
              className="subscription-plan__button"
              to={order.planCode === 'CREATOR' ? '/creator/plans' : '/plans'}
            >
              {order.planCode === 'CREATOR' ? 'Gói Creator' : 'Gói Reader AI'}
            </Link>
          )}
        </div>
      </section>
    </main>
  )
}
