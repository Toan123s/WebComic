import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ReaderLayout } from '../layouts/ReaderLayout'
import { WorkspaceLayout } from '../layouts/WorkspaceLayout'
import { getApiErrorMessage } from '../services/api/apiClient'
import { subscriptionApi } from '../services/api/subscriptionApi'
import { AdminLoginPage } from '../pages/auth/AdminLoginPage'
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'
import { OAuthCallbackPage } from '../pages/auth/OAuthCallbackPage'
import { EmailVerificationPage } from '../pages/auth/EmailVerificationPage'
import { LegalPolicyPage } from '../pages/auth/LegalPolicyPage'
import { PasswordResetPage } from '../pages/auth/PasswordResetPage'
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage'
import { AdminProfilePage } from '../pages/admin/AdminProfilePage'
import { CategoryManagementPage } from '../pages/admin/CategoryManagementPage'
import { ComicManagementPage } from '../pages/admin/ComicManagementPage'
import { CommentModerationPage } from '../pages/admin/CommentModerationPage'
import { ModerationLogsPage } from '../pages/admin/ModerationLogsPage'
import { ReportManagementPage } from '../pages/admin/ReportManagementPage'
import { RoleManagementPage } from '../pages/admin/RoleManagementPage'
import { UserManagementPage } from '../pages/admin/UserManagementPage'
import { ChapterEditorPage } from '../pages/creator/ChapterEditorPage'
import { ChapterPagesPage } from '../pages/creator/ChapterPagesPage'
import { ChapterRevisionEditorPage } from '../pages/creator/ChapterRevisionEditorPage'
import { ChapterRevisionsPage } from '../pages/creator/ChapterRevisionsPage'
import { CreatorChaptersPage } from '../pages/creator/CreatorChaptersPage'
import { ComicEditorPage } from '../pages/creator/ComicEditorPage'
import { CreatorAIChatPage } from '../pages/creator/CreatorAIChatPage'
import { CreatorDashboardPage } from '../pages/creator/CreatorDashboardPage'
import { CreatorProfilePage } from '../pages/creator/CreatorProfilePage'
import { MyComicsPage } from '../pages/creator/MyComicsPage'
import { BookmarksPage } from '../pages/reader/BookmarksPage'
import { ComicDetailPage } from '../pages/reader/ComicDetailPage'
import { FollowingPage } from '../pages/reader/FollowingPage'
import { HomePage } from '../pages/reader/HomePage'
import { ReadChapterPage } from '../pages/reader/ReadChapterPage'
import { ReaderProfilePage } from '../pages/reader/ReaderProfilePage'
import { ReadingHistoryPage } from '../pages/reader/ReadingHistoryPage'
import { SearchPage } from '../pages/reader/SearchPage'
import { SubscriptionPage } from '../pages/reader/SubscriptionPage'
import { PaymentResultPage } from '../pages/reader/PaymentResultPage'
import { AniListCatalogPage } from '../pages/reader/AniListCatalogPage'
import { AniListDetailPage } from '../pages/reader/AniListDetailPage'
import { MangaDexReaderPage } from '../pages/reader/MangaDexReaderPage'
import { getRoleHomePath, hasWorkspaceRole } from '../utils/authRoutes'

function RequireReaderArea() {
  const { session } = useAuth()
  const roles = session?.roles ?? []
  return hasWorkspaceRole(roles)
    ? <Navigate replace to={getRoleHomePath(roles)} />
    : <Outlet />
}

function CreatorPlansRoute() {
  const { session } = useAuth()
  const roles = session?.roles ?? []
  if (roles.includes('ADMIN') || roles.includes('MODERATOR')) {
    return <Navigate replace to={getRoleHomePath(roles)} />
  }
  if (roles.includes('AUTHOR')) {
    return <Navigate replace to="/studio/plans" />
  }
  return <SubscriptionPage planCode="CREATOR" />
}

function RequireAuthenticated() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()
  const loginPath = location.pathname === '/admin' || location.pathname.startsWith('/admin/')
    ? '/admin/login'
    : '/login'
  return isAuthenticated
    ? <Outlet />
    : <Navigate replace state={{ from: location }} to={loginPath} />
}

function RequireActiveCreatorPlan() {
  const [active, setActive] = useState<boolean | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    subscriptionApi.getMine()
      .then((overview) => {
        if (current) setActive(overview.creatorAccessActive)
      })
      .catch((requestError: unknown) => {
        if (current) setError(getApiErrorMessage(requestError))
      })
    return () => { current = false }
  }, [])

  if (error) {
    return <main className="creator-page"><p role="alert">Không thể kiểm tra gói Creator: {error}</p></main>
  }
  if (active === null) {
    return <main className="creator-page"><p role="status">Đang kiểm tra quyền Creator...</p></main>
  }
  if (!active) {
    return (
      <main className="creator-page">
        <h1>Gói Creator chưa hoạt động</h1>
        <p>Bạn vẫn có thể xem Creator Studio và gia hạn, nhưng thao tác sáng tác đang tạm khóa.</p>
        <Link className="creator-button creator-button--primary" to="/studio/plans">Xem gói Creator</Link>
      </main>
    )
  }
  return <Outlet />
}

function RequireRoles({ roles, loginPath }: { roles: string[]; loginPath?: string }) {
  const { session } = useAuth()
  const location = useLocation()
  const userRoles = session?.roles ?? []
  if (roles.some((role) => userRoles.includes(role))) return <Outlet />
  if (loginPath && !hasWorkspaceRole(userRoles)) {
    return <Navigate replace state={{ from: location }} to={loginPath} />
  }
  return <Navigate replace to={getRoleHomePath(userRoles)} />
}

function RouteTable() {
  return (
    <Routes>
      <Route element={<RequireReaderArea />}>
        <Route element={<ReaderLayout />}>
          <Route element={<HomePage />} index />
          <Route element={<AniListCatalogPage />} path="anilist" />
          <Route element={<AniListDetailPage />} path="anilist/:mediaId" />
          <Route element={<SearchPage />} path="search" />
          <Route element={<SearchPage />} path="updates" />
          <Route element={<SubscriptionPage planCode="READER_AI" />} path="plans" />
          <Route element={<ComicDetailPage />} path="comics/:comicId" />
          <Route element={<ReadChapterPage />} path="read/:chapterId" />
          <Route element={<FollowingPage />} path="reader/following" />
          <Route element={<RequireAuthenticated />}>
            <Route element={<BookmarksPage />} path="reader/bookmarks" />
            <Route element={<ReadingHistoryPage />} path="reader/history" />
            <Route element={<ReaderProfilePage />} path="reader/profile" />
          </Route>
          <Route element={<Navigate replace to="/" />} path="*" />
        </Route>
        <Route element={<MangaDexReaderPage />} path="mangadex/read/:chapterId" />
      </Route>
      <Route element={<CreatorPlansRoute />} path="/creator/plans" />
      <Route element={<PaymentResultPage />} path="/payment/result" />
      <Route element={<RequireAuthenticated />}>
        <Route element={<RequireRoles roles={['AUTHOR']} />}>
          <Route element={<WorkspaceLayout kind="creator" />} path="/studio">
            <Route element={<CreatorDashboardPage />} index />
            <Route element={<MyComicsPage />} path="comics" />
            <Route element={<CreatorChaptersPage />} path="chapters" />
            <Route element={<CreatorProfilePage />} path="profile" />
            <Route element={<SubscriptionPage planCode="CREATOR" />} path="plans" />
            <Route element={<RequireActiveCreatorPlan />}>
              <Route element={<ComicEditorPage />} path="comics/new" />
              <Route element={<ComicEditorPage />} path="comics/:comicId/edit" />
              <Route element={<ChapterEditorPage />} path="chapters/new" />
              <Route element={<ChapterEditorPage />} path="chapters/:chapterId/edit" />
              <Route element={<ChapterPagesPage />} path="chapters/:chapterId/pages" />
              <Route element={<ChapterRevisionsPage />} path="chapters/:chapterId/revisions" />
              <Route
                element={<ChapterRevisionEditorPage />}
                path="chapters/:chapterId/revisions/:revisionId"
              />
              <Route element={<CreatorAIChatPage />} path="ai" />
            </Route>
          </Route>
        </Route>
        <Route element={<WorkspaceLayout kind="admin" />} path="/admin">
          <Route element={<RequireRoles loginPath="/admin/login" roles={['ADMIN']} />}>
            <Route element={<AdminDashboardPage />} index />
            <Route element={<UserManagementPage />} path="users" />
            <Route element={<CategoryManagementPage />} path="categories" />
            <Route element={<RoleManagementPage />} path="roles" />
            <Route element={<ModerationLogsPage />} path="logs" />
            <Route element={<AdminProfilePage />} path="profile" />
          </Route>
          <Route element={<RequireRoles loginPath="/admin/login" roles={['ADMIN', 'MODERATOR']} />}>
            <Route element={<ComicManagementPage />} path="comics" />
            <Route element={<ReportManagementPage />} path="reports" />
            <Route element={<CommentModerationPage />} path="comments" />
          </Route>
        </Route>
      </Route>
      <Route element={<AdminLoginPage />} path="/admin/login" />
      <Route element={<LoginPage />} path="/login" />
      <Route element={<RegisterPage />} path="/register" />
      <Route element={<RegisterPage creatorSignup />} path="/register/creator" />
      <Route element={<OAuthCallbackPage />} path="/oauth/callback" />
      <Route element={<EmailVerificationPage />} path="/verify-email" />
      <Route element={<LegalPolicyPage />} path="/terms" />
      <Route element={<LegalPolicyPage />} path="/privacy" />
      <Route element={<PasswordResetPage />} path="/forgot-password" />
      <Route element={<PasswordResetPage />} path="/reset-password" />
    </Routes>
  )
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <RouteTable />
    </BrowserRouter>
  )
}
