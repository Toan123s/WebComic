import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminNotice, AdminPage, AdminStatus } from '../../components/admin/AdminPrimitives'
import { formatAdminDate, getAdminActionError } from '../../components/admin/adminUtils'
import { useAuth } from '../../hooks/useAuth'
import { adminApi } from '../../services/api/adminApi'
import { readSession } from '../../services/api/apiClient'
import type { UserProfile } from '../../types/auth'
import './admin.css'

export function UserManagementPage() {
  const { updateDisplayName } = useAuth()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null)
  const [editUsername, setEditUsername] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editDisplayName, setEditDisplayName] = useState('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [editBio, setEditBio] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)
  const currentUserId = readSession()?.userId

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setLoadError(null)
        }
        return adminApi.getUsers()
      })
      .then((result) => {
        if (active) setUsers(result)
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [attempt])

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return users
    return users.filter((user) => [
      user.username,
      user.email,
      user.displayName ?? '',
      String(user.id),
    ].some((value) => value.toLocaleLowerCase().includes(query)))
  }, [users, search])

  const removeUser = async (user: UserProfile) => {
    if (user.id === currentUserId) return
    if (!window.confirm(`Bạn có chắc muốn xóa tài khoản @${user.username}? Thao tác này không thể hoàn tác.`)) return
    setActionError('')
    setBusyId(user.id)
    try {
      await adminApi.deleteUser(user.id)
      setUsers((current) => current.filter((item) => item.id !== user.id))
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền xóa người dùng.'))
    } finally {
      setBusyId(null)
    }
  }

  const changeUserStatus = async (user: UserProfile) => {
    const nextStatus = user.status === 'ACTIVE' ? 'BANNED' : 'ACTIVE'
    const action = nextStatus === 'BANNED' ? 'khóa' : 'mở khóa'
    if (!window.confirm(`Bạn có chắc muốn ${action} tài khoản @${user.username}?`)) return
    setActionError('')
    setSuccess('')
    setBusyId(user.id)
    try {
      const updated = await adminApi.updateUserStatus(user.id, nextStatus)
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
      setSuccess(`Tài khoản @${updated.username} đã được ${action}.`)
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền đổi trạng thái người dùng.'))
    } finally {
      setBusyId(null)
    }
  }

  const startEditing = (user: UserProfile) => {
    setEditingUser(user)
    setEditUsername(user.username)
    setEditEmail(user.email)
    setEditDisplayName(user.displayName ?? '')
    setEditAvatarUrl(user.avatarUrl ?? '')
    setEditBio(user.bio ?? '')
    setActionError('')
    setSuccess('')
  }

  const saveUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingUser) return
    setActionError('')
    setSuccess('')
    setSaving(true)
    try {
      const updated = await adminApi.updateUser(editingUser.id, {
        username: editUsername.trim(),
        email: editEmail.trim(),
        displayName: editDisplayName.trim() || null,
        avatarUrl: editAvatarUrl.trim() || null,
        bio: editBio.trim() || null,
      })
      setUsers((current) => current.map((user) => user.id === updated.id ? updated : user))
      setEditingUser(updated)
      if (updated.id === currentUserId) updateDisplayName(updated.displayName)
      setSuccess(`Hồ sơ @${updated.username} đã được cập nhật.`)
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền cập nhật hồ sơ người dùng.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminPage
      title="Quản lý người dùng"
      description="Tra cứu tài khoản, xem thông tin và cập nhật hồ sơ người dùng trong hệ thống."
      actions={
        <button className="admin-button" onClick={() => setAttempt((value) => value + 1)} type="button">Làm mới danh sách</button>
      }
    >
      {loading && <AdminLoading label="Đang tải người dùng…" />}
      {!loading && loadError !== null && <AdminError error={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && !loadError && (
        <section className="admin-panel">
          <div className="admin-section-heading">
            <div><h2>Tài khoản</h2><p>{filteredUsers.length} kết quả · {users.length} tổng số</p></div>
          </div>
          <input
            aria-label="Tìm tài khoản"
            className="admin-table-search"
            onChange={(event) => setSearch(event.target.value)}
            value={search}
          />
          {actionError && <AdminNotice tone="error">{actionError}</AdminNotice>}
          {success && <AdminNotice tone="success">{success}</AdminNotice>}
          {editingUser && (
            <form className="admin-panel" onSubmit={saveUser} style={{ marginTop: 16 }}>
              <div className="admin-section-heading">
                <div><h2>Sửa hồ sơ · @{editingUser.username}</h2><p>Chỉnh sửa thông tin cá nhân của tài khoản này.</p></div>
                <button className="admin-button" disabled={saving} onClick={() => setEditingUser(null)} type="button">Đóng</button>
              </div>
              <div className="admin-form-grid">
                <label className="admin-field">Tên đăng nhập
                  <input autoComplete="off" maxLength={50} minLength={3} onChange={(event) => setEditUsername(event.target.value)} required value={editUsername} />
                </label>
                <label className="admin-field">Email
                  <input autoComplete="off" onChange={(event) => setEditEmail(event.target.value)} required type="email" value={editEmail} />
                </label>
                <label className="admin-field">Tên hiển thị
                  <input maxLength={100} onChange={(event) => setEditDisplayName(event.target.value)} value={editDisplayName} />
                </label>
                <label className="admin-field">URL ảnh đại diện
                  <input maxLength={500} onChange={(event) => setEditAvatarUrl(event.target.value)} value={editAvatarUrl} />
                </label>
                <label className="admin-field is-wide">Giới thiệu
                  <textarea maxLength={500} onChange={(event) => setEditBio(event.target.value)} rows={3} value={editBio} />
                </label>
              </div>
              <div className="admin-actions" style={{ marginTop: 14 }}>
                <button className="admin-button is-primary" disabled={saving || !editUsername.trim() || !editEmail.trim()} type="submit">
                  {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
                </button>
              </div>
            </form>
          )}
          {users.length === 0
            ? <AdminEmpty title="Chưa có người dùng" description="Danh sách tài khoản hiện chưa có dữ liệu." />
            : filteredUsers.length === 0
              ? <AdminEmpty title="Không tìm thấy tài khoản" description="Thử tìm theo tên đăng nhập, email, tên hiển thị hoặc ID." />
              : <div className="admin-table-wrap" style={{ marginTop: 16 }}>
                <table className="admin-table">
                  <thead><tr><th>Tài khoản</th><th>Trạng thái</th><th>Tham gia</th><th>Đăng nhập gần nhất</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    {filteredUsers.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <strong>{user.displayName || user.username}</strong>
                          <span className="admin-subline">@{user.username} · #{user.id}</span>
                          <span className="admin-subline">{user.email}</span>
                        </td>
                        <td><AdminStatus value={user.status || 'UNKNOWN'} /></td>
                        <td>{formatAdminDate(user.createdAt)}</td>
                        <td>{formatAdminDate(user.lastLoginAt)}</td>
                        <td>
                          <div className="admin-actions">
                            <button className="admin-button" disabled={saving} onClick={() => startEditing(user)} type="button">Sửa hồ sơ</button>
                            {user.status === 'ACTIVE' || user.status === 'BANNED' ? (
                              <button
                                className={`admin-button ${user.status === 'ACTIVE' ? 'is-danger' : 'is-success'}`}
                                disabled={busyId !== null || (user.id === currentUserId && user.status === 'ACTIVE')}
                                onClick={() => void changeUserStatus(user)}
                                title={user.id === currentUserId && user.status === 'ACTIVE'
                                  ? 'Không thể khóa tài khoản đang đăng nhập.'
                                  : undefined}
                                type="button"
                              >
                                {busyId === user.id ? 'Đang cập nhật…' : user.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                              </button>
                            ) : <span className="admin-muted">Không hỗ trợ đổi trạng thái</span>}
                            <button
                              className="admin-button is-danger"
                              disabled={busyId !== null || user.id === currentUserId}
                              onClick={() => void removeUser(user)}
                              title={user.id === currentUserId ? 'Không thể xóa tài khoản đang đăng nhập.' : undefined}
                              type="button"
                            >
                              {busyId === user.id ? 'Đang xử lý…' : user.id === currentUserId ? 'Tài khoản hiện tại' : 'Xóa'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>}
          <AdminNotice>
            Tài khoản đang hoạt động có thể bị khóa và tài khoản bị khóa có thể được mở lại. Không thể tự khóa tài khoản đang đăng nhập hoặc khóa quản trị viên cuối cùng đang hoạt động. Xóa tài khoản là thao tác không thể hoàn tác.
          </AdminNotice>
        </section>
      )}
    </AdminPage>
  )
}
