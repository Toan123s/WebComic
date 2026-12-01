import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ReaderLayout } from '../layouts/ReaderLayout'
import { WorkspaceLayout } from '../layouts/WorkspaceLayout'
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'
import { OAuthCallbackPage } from '../pages/auth/OAuthCallbackPage'
import { EmailVerificationPage } from '../pages/auth/EmailVerificationPage'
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
import { getRoleHomePath } from '../utils/authRoutes'

function RequireAuthenticated() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()
  return isAuthenticated ? <Outlet /> : <Navigate replace state={{ from: location }} to="/login" />
}

function RequireRoles({ roles }: { roles: string[] }) {
  const { session } = useAuth()
  const userRoles = session?.roles ?? []
  return roles.some((role) => userRoles.includes(role))
    ? <Outlet />
    : <Navigate replace to={getRoleHomePath(userRoles)} />
}

function RouteTable() {
  return (
    <Routes>
      <Route element={<ReaderLayout />}>
        <Route element={<HomePage />} index />
        <Route element={<SearchPage />} path="search" />
        <Route element={<SearchPage />} path="updates" />
        <Route element={<SubscriptionPage />} path="plans" />
        <Route element={<PaymentResultPage />} path="payment/result" />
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
      <Route element={<RequireAuthenticated />}>
        <Route element={<RequireRoles roles={['AUTHOR']} />}>
          <Route element={<WorkspaceLayout kind="creator" />} path="/studio">
            <Route element={<CreatorDashboardPage />} index />
            <Route element={<MyComicsPage />} path="comics" />
            <Route element={<CreatorChaptersPage />} path="chapters" />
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
            <Route element={<CreatorProfilePage />} path="profile" />
            <Route element={<CreatorAIChatPage />} path="ai" />
          </Route>
        </Route>
        <Route element={<WorkspaceLayout kind="admin" />} path="/admin">
          <Route element={<RequireRoles roles={['ADMIN']} />}>
            <Route element={<AdminDashboardPage />} index />
            <Route element={<UserManagementPage />} path="users" />
            <Route element={<CategoryManagementPage />} path="categories" />
            <Route element={<RoleManagementPage />} path="roles" />
            <Route element={<ModerationLogsPage />} path="logs" />
            <Route element={<AdminProfilePage />} path="profile" />
          </Route>
          <Route element={<RequireRoles roles={['ADMIN', 'MODERATOR']} />}>
            <Route element={<ComicManagementPage />} path="comics" />
            <Route element={<ReportManagementPage />} path="reports" />
            <Route element={<CommentModerationPage />} path="comments" />
          </Route>
        </Route>
      </Route>
      <Route element={<LoginPage />} path="/login" />
      <Route element={<RegisterPage />} path="/register" />
      <Route element={<OAuthCallbackPage />} path="/oauth/callback" />
      <Route element={<EmailVerificationPage />} path="/verify-email" />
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
