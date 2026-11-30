import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { useAuth } from '../../hooks/useAuth'
import { bookmarkApi } from '../../services/api/bookmarkApi'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { readingHistoryApi } from '../../services/api/readingHistoryApi'
import { userApi } from '../../services/api/userApi'
import type { UserProfile } from '../../types/auth'
import { formatDate, resolveMediaUrl } from '../../utils/media'

export function ReaderProfilePage() {
  const { session, changePassword, updateAvatarUrl, updateDisplayName } = useAuth()
  const avatarInput = useRef<HTMLInputElement>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [bio, setBio] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [libraryCounts, setLibraryCounts] = useState<{ bookmarks: number; history: number } | null>(null)
  const [libraryStatsError, setLibraryStatsError] = useState('')

  useEffect(() => {
    let active = true
    if (!session) return () => { active = false }
    userApi.getById(session.userId)
      .then((user) => {
        if (!active) return
        setProfile(user)
        setDisplayName(user.displayName ?? '')
        setAvatarUrl(user.avatarUrl ?? '')
        setBio(user.bio ?? '')
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [session])

  useEffect(() => {
    let active = true
    Promise.all([bookmarkApi.list(), readingHistoryApi.list()])
      .then(([bookmarks, history]) => {
        if (active) setLibraryCounts({ bookmarks: bookmarks.length, history: history.length })
      })
      .catch((requestError: unknown) => {
        if (active) setLibraryStatsError(getApiErrorMessage(requestError))
      })
    return () => { active = false }
  }, [])

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!profile) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const updated = await userApi.update(profile.id, {
        username: profile.username,
        email: profile.email,
        displayName,
        avatarUrl: null,
        bio,
      })
      setProfile(updated)
      updateDisplayName(updated.displayName)
      updateAvatarUrl(updated.avatarUrl)
      setSuccess('Thông tin hồ sơ đã được cập nhật.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const uploadAvatar = async () => {
    if (!avatarFile) return
    setUploadingAvatar(true)
    setError('')
    setSuccess('')
    try {
      const updated = await userApi.uploadAvatar(avatarFile)
      setProfile(updated)
      setAvatarUrl(updated.avatarUrl ?? '')
      updateAvatarUrl(updated.avatarUrl)
      setAvatarFile(null)
      if (avatarInput.current) avatarInput.current.value = ''
      setSuccess('Ảnh đại diện đã được cập nhật.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setUploadingAvatar(false)
    }
  }

  const removeAvatar = async () => {
    setUploadingAvatar(true)
    setError('')
    setSuccess('')
    try {
      await userApi.removeAvatar()
      setAvatarUrl('')
      setProfile((current) => current && { ...current, avatarUrl: null })
      updateAvatarUrl(null)
      setSuccess('Đã xóa ảnh đại diện.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setUploadingAvatar(false)
    }
  }

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPasswordError('')
    setPasswordSuccess('')
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu mới nhập lại chưa khớp.')
      return
    }
    setSavingPassword(true)
    try {
      await changePassword({ currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordSuccess('Đổi mật khẩu thành công. Refresh token của các phiên cũ đã bị thu hồi.')
    } catch (requestError) {
      setPasswordError(getApiErrorMessage(requestError))
    } finally {
      setSavingPassword(false)
    }
  }

  if (loading) return <main className="reader-content"><Loading label="Đang tải hồ sơ..." /></main>
  if (error && !profile) {
    return <main className="reader-content"><ErrorMessage message={error} onRetry={() => window.location.reload()} /></main>
  }
  if (!profile) return null

  return (
    <main className="reader-content profile-page">
      <div className="profile-header-card">
        <div className="profile-avatar">
          {avatarUrl && (
            <img
              alt=""
              onError={(event) => { event.currentTarget.hidden = true }}
              src={resolveMediaUrl(avatarUrl) ?? undefined}
            />
          )}
          <span>{(displayName || profile.username).slice(0, 1).toUpperCase()}</span>
        </div>
        <div className="profile-header-copy">
          <span className="eyebrow">TRANG CÁ NHÂN</span>
          <h1>{displayName || profile.username}</h1>
          <p>@{profile.username} <span>·</span> {profile.email}</p>
          <p>{bio || 'Chào mừng bạn đến với ComicHub.'}</p>
        </div>
        <div className="profile-header-stats">
          <div><strong>{libraryCounts?.bookmarks ?? '—'}</strong><span>Yêu thích</span></div>
          <div><strong>{libraryCounts?.history ?? '—'}</strong><span>Lịch sử đọc</span></div>
        </div>
        {libraryStatsError && <p className="profile-stats-error" role="status">{libraryStatsError}</p>}
      </div>

      <nav aria-label="Điều hướng hồ sơ" className="profile-tabs">
        <a aria-current="page" className="is-selected" href="#profile-info">Thông tin cá nhân</a>
        <Link to="/reader/bookmarks">Truyện yêu thích</Link>
        <Link to="/reader/following">Truyện theo dõi</Link>
        <Link to="/reader/history">Lịch sử đọc</Link>
      </nav>

      <div className="profile-grid">
        <section className="profile-card" id="profile-info">
          <div className="section-heading">
            <div><h2>Cập nhật hồ sơ</h2></div>
            <span className="chapter-count">Tham gia: {formatDate(profile.createdAt)}</span>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {success && <p className="form-success" role="status">{success}</p>}
          <form className="profile-form" onSubmit={save}>
            <label>
              Tên hiển thị
              <input maxLength={100} onChange={(event) => setDisplayName(event.target.value)} value={displayName} />
            </label>
            <div className="profile-avatar-upload">
              <label htmlFor="reader-avatar-file">Ảnh đại diện</label>
              <input
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingAvatar}
                id="reader-avatar-file"
                onChange={(event) => setAvatarFile(event.target.files?.[0] ?? null)}
                ref={avatarInput}
                type="file"
              />
              <small>JPEG, PNG hoặc WebP; tối đa 10 MB.</small>
              <div>
                <button
                  className="button button-secondary"
                  disabled={!avatarFile || uploadingAvatar}
                  onClick={() => void uploadAvatar()}
                  type="button"
                >
                  {uploadingAvatar ? 'Đang tải ảnh...' : 'Tải ảnh lên'}
                </button>
                {avatarUrl && (
                  <button
                    className="text-button"
                    disabled={uploadingAvatar}
                    onClick={() => void removeAvatar()}
                    type="button"
                  >
                    Xóa ảnh
                  </button>
                )}
              </div>
            </div>
            <label>
              Giới thiệu
              <textarea maxLength={500} onChange={(event) => setBio(event.target.value)} rows={4} value={bio} />
            </label>
            <div className="profile-readonly-fields">
              <span><small>Tên đăng nhập</small><strong>{profile.username}</strong></span>
              <span><small>Email</small><strong>{profile.email}</strong></span>
              <span><small>Tham gia</small><strong>{formatDate(profile.createdAt)}</strong></span>
            </div>
            <button className="button button-primary" disabled={saving} type="submit">
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </form>
        </section>

        <aside className="profile-side-panels">
          <section className="profile-card profile-password-card">
            <div className="section-heading"><div><h2>Đổi mật khẩu</h2></div></div>
            <p className="muted-copy">Nhập mật khẩu hiện tại để bảo vệ tài khoản của bạn.</p>
            {passwordError && <p className="form-error" role="alert">{passwordError}</p>}
            {passwordSuccess && <p className="form-success" role="status">{passwordSuccess}</p>}
            <form className="profile-form" onSubmit={(event) => void savePassword(event)}>
              <label>
                Mật khẩu hiện tại
                <input
                  autoComplete="current-password"
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                  type="password"
                  value={currentPassword}
                />
              </label>
              <label>
                Mật khẩu mới
                <input
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  type="password"
                  value={newPassword}
                />
              </label>
              <label>
                Nhập lại mật khẩu mới
                <input
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  type="password"
                  value={confirmPassword}
                />
              </label>
              <button className="button button-secondary button-full" disabled={savingPassword} type="submit">
                {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </button>
            </form>
          </section>
          <section className="profile-card profile-privacy-card">
            <div className="section-heading"><div><h2>Cài đặt &amp; quyền riêng tư</h2></div></div>
            <p className="muted-copy">Các tùy chọn thông báo và quyền riêng tư chưa có API lưu.</p>
            <label><span>Thông báo khi có chương mới</span><input aria-label="Thông báo khi có chương mới" disabled type="checkbox" /></label>
            <label><span>Nhận email sự kiện</span><input aria-label="Nhận email sự kiện" disabled type="checkbox" /></label>
            <label><span>Ẩn lịch sử đọc công khai</span><input aria-label="Ẩn lịch sử đọc công khai" disabled type="checkbox" /></label>
          </section>
        </aside>
      </div>
    </main>
  )
}
