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
  const isCreatorPlan = planCode === 'CREATOR'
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
    <main className={`subscription-page${isCreatorPlan ? ' subscription-page--creator' : ''}`}>
      {isCreatorPlan && (
        <section className="creator-hero">
          <div className="creator-hero__copy">
            <p className="creator-hero__eyebrow">
              <span aria-hidden="true">✦</span> COMICHUB · CREATOR STUDIO
            </p>
            <h1>Viết nên thế giới <span>của riêng bạn.</span></h1>
            <p className="creator-hero__lead">
              Quản lý truyện, cập nhật chương và phát triển ý tưởng với bộ công cụ dành riêng cho tác giả.
            </p>
            <div className="creator-hero__actions">
              <a className="creator-hero__primary" href="#creator-plan">
                Khám phá gói Creator <span aria-hidden="true">→</span>
              </a>
              <a className="creator-hero__secondary" href="#creator-journey">
                Cách bắt đầu <span aria-hidden="true">⌄</span>
              </a>
            </div>
            <div className="creator-hero__tags" aria-label="Công cụ dành cho tác giả">
              <span>Quản lý tác phẩm</span>
              <span>Chương truyện</span>
              <span>Creator AI</span>
            </div>
          </div>
          <div aria-hidden="true" className="creator-hero__art">
            <div className="creator-art__orbit" />
            <span className="creator-art__spark creator-art__spark--top">✦</span>
            <span className="creator-art__spark creator-art__spark--side">✧</span>
            <div className="creator-art__page creator-art__page--back">
              <span>CHAPTER 01</span>
            </div>
            <svg className="creator-art__cover" viewBox="0 0 218 300">
              <defs>
                <linearGradient id="creator-cover-bg" x1="0" y1="0" x2="1" y2="1">
                  <stop stopColor="#22274a" />
                  <stop offset=".58" stopColor="#32305b" />
                  <stop offset="1" stopColor="#087c72" />
                </linearGradient>
                <linearGradient id="creator-cover-scene" x1="0" y1="0" x2="1" y2="1">
                  <stop stopColor="#526b9a" />
                  <stop offset=".58" stopColor="#242844" />
                  <stop offset="1" stopColor="#db9564" />
                </linearGradient>
                <linearGradient id="creator-cover-hill" x1="0" y1="0" x2="1" y2="1">
                  <stop stopColor="#75c697" />
                  <stop offset="1" stopColor="#21495b" />
                </linearGradient>
              </defs>
              <rect width="218" height="300" rx="14" fill="url(#creator-cover-bg)" />
              <rect x=".5" y=".5" width="217" height="299" rx="13.5" fill="none" stroke="#ffffff" strokeOpacity=".24" />
              <text x="15" y="27" fill="#ffffff" fillOpacity=".76" fontSize="7" fontWeight="700" letterSpacing="1">
                COMICHUB ORIGINAL
              </text>
              <text x="202" y="27" textAnchor="end" fill="#ffffff" fillOpacity=".76" fontSize="7" fontWeight="700">
                01
              </text>
              <rect x="15" y="49" width="188" height="112" rx="9" fill="url(#creator-cover-scene)" />
              <circle cx="174" cy="72" r="15" fill="#f6d58a" />
              <path d="M92 159c28-46 60-57 111-45v47H92Z" fill="url(#creator-cover-hill)" />
              <path d="M15 124c34-25 64-11 93 37H15v-37Z" fill="#88749f" />
              <path d="M109 157h8l5-25-3-13h-9l-3 13 2 25Z" fill="#171d32" />
              <ellipse cx="113" cy="158" rx="14" ry="4" fill="#171d32" />
              <text x="15" y="207" fill="#fff6dd" fontSize="25" fontWeight="800" letterSpacing="-1.2">
                THẾ GIỚI
              </text>
              <text x="15" y="234" fill="#fff6dd" fontSize="25" fontWeight="800" letterSpacing="-1.2">
                CỦA BẠN
              </text>
              <text x="15" y="282" fill="#ffffff" fillOpacity=".66" fontSize="7" fontWeight="700" letterSpacing="1.5">
                START WITH A STORY
              </text>
            </svg>
            <div className="creator-art__badge">
              <span aria-hidden="true">✦</span> CREATOR STUDIO
            </div>
          </div>
        </section>
      )}

      <section
        className={isCreatorPlan ? 'creator-offer' : undefined}
        id={isCreatorPlan ? 'creator-plan' : undefined}
      >
        <header className="subscription-page__header">
          <p className="subscription-page__eyebrow">
            {isCreatorPlan ? 'CREATOR STUDIO MEMBERSHIP' : 'READER MEMBERSHIP'}
          </p>
          {isCreatorPlan
            ? <h2>Chọn gói Creator</h2>
            : <h1>Gói dành cho độc giả</h1>}
          <p>
            {isCreatorPlan
              ? 'Mở quyền sáng tác, quản lý tác phẩm và sử dụng công cụ Creator AI.'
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
      </section>

      {isCreatorPlan && (
        <>
          <section aria-labelledby="creator-benefits-heading" className="creator-benefits">
            <div className="creator-section-heading">
              <p>KHÔNG GIAN CỦA BẠN · CÔNG CỤ CỦA BẠN</p>
              <h2 id="creator-benefits-heading">Tập trung vào điều bạn muốn kể</h2>
              <span>Những công cụ cần thiết cho từng bước làm truyện, tập trung trong Creator Studio.</span>
            </div>
            <div className="creator-benefits__grid">
              <article className="creator-benefit">
                <span className="creator-benefit__number">01</span>
                <h3>Quản lý tác phẩm</h3>
                <p>Tạo truyện, cập nhật thông tin và sắp xếp thư viện sáng tác của bạn.</p>
              </article>
              <article className="creator-benefit">
                <span className="creator-benefit__number">02</span>
                <h3>Điều phối chương</h3>
                <p>Soạn thảo và quản lý các chương để hành trình ra mắt truyện liền mạch hơn.</p>
              </article>
              <article className="creator-benefit">
                <span className="creator-benefit__number">03</span>
                <h3>Trợ lực từ Creator AI</h3>
                <p>Rà soát mô tả hoặc chương và tìm thêm tác phẩm tham khảo ngay trong Studio.</p>
              </article>
            </div>
          </section>

          <section aria-labelledby="creator-journey-heading" className="creator-journey" id="creator-journey">
            <div className="creator-section-heading">
              <p>BA BƯỚC ĐỂ BẮT ĐẦU</p>
              <h2 id="creator-journey-heading">Từ tài khoản đến trang truyện đầu tiên</h2>
            </div>
            <div className="creator-journey__steps">
              <article>
                <span>01</span>
                <div>
                  <h3>Đăng ký tác giả</h3>
                  <p>Tạo tài khoản dành cho người sáng tác trên ComicHub.</p>
                </div>
              </article>
              <article>
                <span>02</span>
                <div>
                  <h3>Kích hoạt gói Creator</h3>
                  <p>Chọn kỳ hạn phù hợp để mở các công cụ sáng tác.</p>
                </div>
              </article>
              <article>
                <span>03</span>
                <div>
                  <h3>Bắt đầu trong Studio</h3>
                  <p>Tạo tác phẩm, quản lý chương và phát triển câu chuyện của bạn.</p>
                </div>
              </article>
            </div>
          </section>
        </>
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
