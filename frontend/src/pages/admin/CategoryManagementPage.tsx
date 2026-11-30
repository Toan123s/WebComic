import { useEffect, useState, type FormEvent } from 'react'
import { AdminEmpty, AdminError, AdminLoading, AdminNotice, AdminPage } from '../../components/admin/AdminPrimitives'
import { getAdminActionError } from '../../components/admin/adminUtils'
import { adminApi } from '../../services/api/adminApi'
import type { Category } from '../../types/comic'
import './admin.css'

export function CategoryManagementPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setLoadError(null)
        }
        return adminApi.getCategories()
      })
      .then((result) => {
        if (active) setCategories(result)
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(requestError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [attempt])

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setDescription('')
    setActionError('')
    setSuccess('')
  }

  const edit = (category: Category) => {
    setEditingId(category.id)
    setName(category.name)
    setDescription(category.description ?? '')
    setActionError('')
    setSuccess('')
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setActionError('')
    setSuccess('')
    setBusy(true)
    try {
      const payload = { name: name.trim(), description: description.trim() }
      const saved = editingId === null
        ? await adminApi.createCategory(payload)
        : await adminApi.updateCategory(editingId, payload)
      setCategories((current) => editingId === null
        ? [...current, saved].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
        : current.map((category) => category.id === saved.id ? saved : category))
      setSuccess(editingId === null ? 'Thể loại đã được tạo.' : 'Thể loại đã được cập nhật.')
      setEditingId(null)
      setName('')
      setDescription('')
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền quản lý thể loại.'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (category: Category) => {
    if (!window.confirm(`Bạn có chắc muốn xóa thể loại “${category.name}”?`)) return
    setActionError('')
    setSuccess('')
    setBusy(true)
    try {
      await adminApi.deleteCategory(category.id)
      setCategories((current) => current.filter((item) => item.id !== category.id))
      if (editingId === category.id) resetForm()
      setSuccess('Thể loại đã được xóa.')
    } catch (requestError) {
      setActionError(getAdminActionError(requestError, 'Tài khoản hiện tại không có quyền quản lý thể loại.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AdminPage title="Quản lý thể loại" description="Tổ chức và cập nhật các danh mục truyện trên ComicHub.">
      {loading && <AdminLoading label="Đang tải thể loại…" />}
      {!loading && loadError !== null && <AdminError error={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
      {!loading && !loadError && (
        <div className="admin-categories-layout">
          <section className="admin-panel">
            <div className="admin-section-heading">
              <div><h2>{editingId === null ? 'Thêm thể loại' : 'Cập nhật thể loại'}</h2><p>Tên tối đa 50 ký tự, mô tả tối đa 300 ký tự.</p></div>
            </div>
            {actionError && <AdminNotice tone="error">{actionError}</AdminNotice>}
            {success && <AdminNotice tone="success">{success}</AdminNotice>}
            <form className="admin-grid" onSubmit={save}>
              <label className="admin-field">Tên thể loại
                <input maxLength={50} onChange={(event) => setName(event.target.value)} required value={name} />
              </label>
              <label className="admin-field">Mô tả
                <textarea maxLength={300} onChange={(event) => setDescription(event.target.value)} rows={4} value={description} />
              </label>
              <div className="admin-actions">
                <button className="admin-button is-primary" disabled={busy || !name.trim()} type="submit">
                  {busy ? 'Đang lưu…' : editingId === null ? 'Tạo thể loại' : 'Lưu thay đổi'}
                </button>
                {editingId !== null && <button className="admin-button" disabled={busy} onClick={resetForm} type="button">Hủy sửa</button>}
              </div>
            </form>
          </section>
          <section className="admin-panel">
            <div className="admin-section-heading">
              <div><h2>Danh mục hiện có</h2><p>{categories.length} thể loại</p></div>
            </div>
            {categories.length === 0
              ? <AdminEmpty title="Chưa có thể loại" description="Danh mục hiện chưa có dữ liệu. Có thể tạo thể loại bằng biểu mẫu bên cạnh." />
              : categories.map((category) => (
                <article className="admin-category-row" key={category.id}>
                  <div>
                    <strong>{category.name}</strong>
                    <small>{category.description || 'Chưa có mô tả'} · /{category.slug}</small>
                  </div>
                  <div className="admin-actions">
                    <button className="admin-button" disabled={busy} onClick={() => edit(category)} type="button">Sửa</button>
                    <button className="admin-button is-danger" disabled={busy} onClick={() => void remove(category)} type="button">Xóa</button>
                  </div>
                </article>
              ))}
          </section>
        </div>
      )}
    </AdminPage>
  )
}
