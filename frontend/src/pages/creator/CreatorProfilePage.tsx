import { useEffect, useState, type FormEvent } from 'react'
import { ErrorMessage } from '../../components/common/ErrorMessage'
import { Loading } from '../../components/common/Loading'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../services/api/apiClient'
import { userApi } from '../../services/api/userApi'
import type { UserProfile } from '../../types/auth'
import { CreatorNotice, CreatorPage, CreatorPanel } from './CreatorComponents'
import './CreatorStudio.css'

export function CreatorProfilePage() {
  const { session, updateDisplayName } = useAuth()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!session) return
    let active = true
    userApi.getById(session.userId)
      .then((data) => {
        if (!active) return
        setProfile(data)
        setDisplayName(data.displayName ?? '')
        setBio(data.bio ?? '')
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [session])

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!profile) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await userApi.update(profile.id, {
        username: profile.username,
        email: profile.email,
        displayName: displayName.trim() || null,
        avatarUrl: profile.avatarUrl,
        bio: bio.trim() || null,
      })
      setProfile(updated)
      setDisplayName(updated.displayName ?? '')
      setBio(updated.bio ?? '')
      updateDisplayName(updated.displayName)
      setNotice('Hồ sơ đã được cập nhật.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <CreatorPage
      description="Cập nhật thông tin tài khoản tác giả."
      eyebrow="Creator Studio"
      title="Hồ sơ tác giả"
    >
      {!session ? (
        <ErrorMessage message="Cần đăng nhập để xem hồ sơ." />
      ) : loading ? (
        <Loading label="Đang tải hồ sơ..." />
      ) : error && !profile ? (
        <ErrorMessage message={error} />
      ) : profile ? (
        <CreatorPanel
          description="Tên đăng nhập và email được giữ nguyên trong biểu mẫu này."
          heading="Thông tin cá nhân"
        >
          {error && <CreatorNotice tone="error">{error}</CreatorNotice>}
          {notice && <CreatorNotice tone="success">{notice}</CreatorNotice>}
          <form className="creator-form" onSubmit={(event) => void saveProfile(event)}>
            <div className="creator-form__grid">
              <label className="creator-field">
                <span>Tên đăng nhập</span>
                <input readOnly value={profile.username} />
              </label>
              <label className="creator-field">
                <span>Email</span>
                <input readOnly type="email" value={profile.email} />
              </label>
              <label className="creator-field creator-field--wide">
                <span>Tên hiển thị</span>
                <input
                  maxLength={100}
                  onChange={(event) => setDisplayName(event.target.value)}
                  value={displayName}
                />
              </label>
              <label className="creator-field creator-field--wide">
                <span>Giới thiệu</span>
                <textarea
                  maxLength={500}
                  onChange={(event) => setBio(event.target.value)}
                  value={bio}
                />
                <small>{bio.length}/500</small>
              </label>
            </div>
            <div className="creator-form__footer">
              <button className="creator-button creator-button--primary" disabled={saving} type="submit">
                {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
            </div>
          </form>
        </CreatorPanel>
      ) : (
        <ErrorMessage message="Không tải được hồ sơ tài khoản." />
      )}
    </CreatorPage>
  )
}
