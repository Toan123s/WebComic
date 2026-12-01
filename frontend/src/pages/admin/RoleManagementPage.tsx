import { useEffect, useState, type FormEvent } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminNotice, AdminPage } from '../../components/admin/AdminPrimitives'
import { getAdminActionError } from '../../components/admin/adminUtils'
import { adminApi } from '../../services/api/adminApi'
import type { AdminRole, AdminUserRoles } from '../../types/admin'
import './admin.css'

export function RoleManagementPage() {
  const [roles, setRoles] = useState<AdminRole[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const [userId, setUserId] = useState('')
  const [userRoles, setUserRoles] = useState<AdminUserRoles | null>(null)
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const [lookupLoading, setLookupLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lookupError, setLookupError] = useState<unknown>(null)
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setLoadError(null)
        }
        return adminApi.getRoles()
      })
      .then((data) => { if (active) setRoles(data) })
      .catch((requestError: unknown) => { if (active) setLoadError(requestError) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [attempt])

  const lookup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsedId = Number(userId)
    if (!Number.isInteger(parsedId) || parsedId < 1) {
      setActionError('Nhập ID người dùng là số nguyên dương.')
      return
    }
    setActionError('')
    setSuccess('')
    setLookupError(null)
    setLookupLoading(true)
    try {
      const current = await adminApi.getUserRoles(parsedId)
      setUserRoles(current)
      setSelectedRoles(current.roles)
    } catch (requestError) {
      setUserRoles(null)
      setSelectedRoles([])
      setLookupError(requestError)
    } finally {
      setLookupLoading(false)
    }
  }

  const save = async () => {
    if (!userRoles) return
    if (selectedRoles.length === 0) {
      setActionError('Chọn ít nhất một vai trò.')
      return
    }
    setActionError('')
    setSuccess('')
    setSaving(true)
    try {
      const updated = await adminApi.updateUserRoles(userRoles.userId, selectedRoles)
      setUserRoles(updated)
      setSelectedRoles(updated.roles)
      setSuccess(`Vai trò của @${updated.username} đã được cập nhật.`)
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền thay đổi vai trò.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminPage title="Vai trò và phân quyền" description="Tra cứu tài khoản, xem các quyền hiện có và cập nhật vai trò được cấp.">
      {loading && <AdminLoading label="Đang tải danh sách vai trò…" />}
      {!loading && loadError !== null && <AdminError error={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && !loadError && (
        <>
          <section className="admin-panel">
            <div className="admin-section-heading">
              <div><h2>Các vai trò trong hệ thống</h2><p>Chọn vai trò phù hợp với nhiệm vụ của từng tài khoản.</p></div>
            </div>
            {roles.length === 0
              ? <AdminEmpty title="Chưa có vai trò" description="Hiện chưa có vai trò nào để gán cho tài khoản." />
              : <div className="admin-grid admin-role-list">
                {roles.map((role) => (
                  <article className="admin-role-option" key={role.id}>
                    <span className="admin-status">{role.name}</span>
                    <span><strong>{role.name}</strong><small>{role.description || 'Chưa có mô tả cho vai trò này.'}</small></span>
                  </article>
                ))}
              </div>}
          </section>
          <section className="admin-panel" style={{ marginTop: 18 }}>
            <div className="admin-section-heading">
              <div><h2>Phân quyền tài khoản</h2><p>Nhập ID tài khoản để xem và cập nhật các vai trò hiện được gán.</p></div>
            </div>
            <form className="admin-toolbar" onSubmit={lookup}>
              <label>ID người dùng<input inputMode="numeric" onChange={(event) => setUserId(event.target.value)} value={userId} /></label>
              <button className="admin-button is-primary" disabled={lookupLoading} type="submit">
                {lookupLoading ? 'Đang tra cứu…' : 'Tra cứu'}
              </button>
            </form>
            {actionError && <AdminNotice tone="error">{actionError}</AdminNotice>}
            {success && <AdminNotice tone="success">{success}</AdminNotice>}
            {lookupError !== null && <AdminError error={lookupError} />}
            {userRoles && (
              <div>
                <p className="admin-muted">Tài khoản: <strong>@{userRoles.username}</strong> · #{userRoles.userId}</p>
                {roles.length === 0
                  ? <AdminNotice>Danh sách vai trò đang trống; chưa thể gửi cập nhật.</AdminNotice>
                  : <div className="admin-role-list">
                    {roles.map((role) => (
                      <label className="admin-role-option" key={role.id}>
                        <input
                          checked={selectedRoles.includes(role.name)}
                          disabled={saving}
                          onChange={(event) => setSelectedRoles((current) => event.target.checked
                            ? [...current, role.name]
                            : current.filter((name) => name !== role.name))}
                          type="checkbox"
                        />
                        <span><strong>{role.name}</strong><small>{role.description || 'Không có mô tả.'}</small></span>
                      </label>
                    ))}
                    <div className="admin-actions">
                      <button className="admin-button is-primary" disabled={saving || selectedRoles.length === 0} onClick={() => void save()} type="button">
                        {saving ? 'Đang cập nhật…' : 'Lưu vai trò'}
                      </button>
                    </div>
                  </div>}
              </div>
            )}
          </section>
          <AdminNotice>
            Để tránh mất quyền quản trị, hệ thống không cho gỡ vai trò ADMIN của quản trị viên cuối cùng đang hoạt động. Trạng thái tài khoản được quản lý tại mục Người dùng.
          </AdminNotice>
        </>
      )}
    </AdminPage>
  )
}
