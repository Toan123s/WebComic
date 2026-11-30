import { useEffect, useState, type FormEvent } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminNotice, AdminPage } from '../../components/admin/AdminPrimitives'
import { formatAdminDate, getAdminActionError } from '../../components/admin/adminUtils'
import { useAuth } from '../../hooks/useAuth'
import { adminApi } from '../../services/api/adminApi'
import type { UserProfile } from '../../types/auth'
import './admin.css'

export function AdminProfilePage() {
  const { updateDisplayName } = useAuth()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [bio, setBio] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [saveError, setSaveError] = useState('')
  const [success, setSuccess] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setLoadError(null)
        }
        return adminApi.getCurrentProfile()
      })
      .then((result) => {
        if (!active) return
        setProfile(result)
        setDisplayName(result.displayName ?? '')
        setAvatarUrl(result.avatarUrl ?? '')
        setBio(result.bio ?? '')
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [attempt])

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!profile) return
    setSaving(true)
    setSaveError('')
    setSuccess('')
    try {
      const updated = await adminApi.updateCurrentProfile({
        username: profile.username,
        email: profile.email,
        displayName: displayName.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
        bio: bio.trim() || null,
      })
      setProfile(updated)
      updateDisplayName(updated.displayName)
      setDisplayName(updated.displayName ?? '')
      setAvatarUrl(updated.avatarUrl ?? '')
      setBio(updated.bio ?? '')
      setSuccess('Hồ sơ đã được cập nhật.')
    } catch (requestError) {
      setSaveError(getAdminActionError(requestError, 'Tài khoản hiện tại không được phép cập nhật hồ sơ.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminPage title="Hồ sơ quản trị" description="Thông tin cá nhân của tài khoản đang đăng nhập.">
      {loading && <AdminLoading label="Đang tải hồ sơ…" />}
      {!loading && loadError !== null && <AdminError error={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && loadError === null && !profile && (
        <AdminEmpty title="Không có hồ sơ tài khoản" description="Không thể tải thông tin của tài khoản đang đăng nhập." />
      )}
      {!loading && !loadError && profile && (
        <div className="admin-categories-layout">
          <section className="admin-panel">
            <div className="admin-section-heading">
              <div>
                <h2>{profile.displayName || profile.username}</h2>
                <p>@{profile.username} · Tham gia {formatAdminDate(profile.createdAt)}</p>
              </div>
            </div>
            <div className="admin-role-list">
              <div className="admin-role-option">
                <span className="admin-state-icon" aria-hidden="true">ID</span>
                <span><strong>Tài khoản #{profile.id}</strong><small>{profile.email}</small></span>
              </div>
              <div className="admin-role-option">
                <span className="admin-state-icon" aria-hidden="true">•</span>
                <span><strong>Trạng thái tài khoản</strong><small>{profile.status || 'Không có thông tin trạng thái'}</small></span>
              </div>
              <div className="admin-role-option">
                <span className="admin-state-icon" aria-hidden="true">↻</span>
                <span><strong>Đăng nhập gần nhất</strong><small>{formatAdminDate(profile.lastLoginAt)}</small></span>
              </div>
            </div>
            <AdminNotice>
              Đổi mật khẩu và tùy chỉnh thông báo hiện chưa khả dụng trong khu vực này.
            </AdminNotice>
          </section>
          <section className="admin-panel">
            <div className="admin-section-heading">
              <div><h2>Chỉnh sửa hồ sơ</h2><p>Tên đăng nhập và email không thể thay đổi tại đây.</p></div>
            </div>
            {saveError && <AdminNotice tone="error">{saveError}</AdminNotice>}
            {success && <AdminNotice tone="success">{success}</AdminNotice>}
            <form className="admin-grid" onSubmit={save}>
              <label className="admin-field">Tên hiển thị
                <input maxLength={100} onChange={(event) => setDisplayName(event.target.value)} value={displayName} />
              </label>
              <label className="admin-field">Ảnh đại diện URL
                <input maxLength={500} onChange={(event) => setAvatarUrl(event.target.value)} value={avatarUrl} />
              </label>
              <label className="admin-field">Giới thiệu
                <textarea maxLength={500} onChange={(event) => setBio(event.target.value)} rows={4} value={bio} />
              </label>
              <button className="admin-button is-primary" disabled={saving} type="submit">
                {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
              </button>
            </form>
          </section>
        </div>
      )}
    </AdminPage>
  )
}
