import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function AuthShowcase({
  children,
  mode,
  onClose,
}: {
  children: ReactNode
  mode: 'login' | 'register'
  onClose?: () => void
}) {
  return (
    <main className={`auth-dialog-page auth-dialog-page--${mode}`}>
      <div aria-hidden="true" className="auth-dialog-backdrop" />
      <section
        aria-label={mode === 'login' ? 'Đăng nhập ComicHub' : 'Đăng ký ComicHub'}
        aria-modal="true"
        className={`auth-dialog auth-dialog--${mode}`}
        role="dialog"
      >
        {onClose ? (
          <button aria-label="Đóng cửa sổ" className="auth-dialog-close" onClick={onClose} type="button">×</button>
        ) : (
          <Link aria-label="Đóng cửa sổ" className="auth-dialog-close" to="/">×</Link>
        )}
        {mode === 'login' && (
          <section aria-label="Mã QR" className="auth-login-qr-panel">
            <h2>Trải nghiệm ComicHub ngay!</h2>
            <div className="auth-login-qr-frame">
              <img alt="Mã QR do bạn cung cấp" src="/comichub-login-qr.png" />
            </div>
            <p>Quét mã QR để truy cập trên điện thoại.</p>
          </section>
        )}
        <section className="auth-form-column">
          {children}
          <footer className="auth-footer">
            © {new Date().getFullYear()} ComicHub Platform
            <span>·</span><Link to="/terms">Điều khoản sử dụng</Link><span>·</span><Link to="/privacy">Quyền riêng tư</Link>
        </footer>
        </section>
      </section>
    </main>
  )
}
