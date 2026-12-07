# Tài liệu Frontend (`frontend/src`)

Frontend là ứng dụng SPA xây dựng bằng **React 19 + TypeScript + Vite 8 + React Router 7 + Axios**, phục vụ ba khu vực giao diện: **Reader**, **Creator Studio** (`/studio`) và **Admin / Moderation** (`/admin`).

---

## 1. Khởi tạo, Giao diện & Tiện ích lõi

| File | Vai trò |
|---|---|
| [`frontend/vite.config.ts`](../../frontend/vite.config.ts) | Proxy dev `/api` -> `http://localhost:8080` (`changeOrigin: true`). |
| [`frontend/src/main.tsx`](../../frontend/src/main.tsx) | Mount `<StrictMode><App /></StrictMode>` vào `#root`, nạp `index.css` và `theme.css`. |
| [`frontend/src/App.tsx`](../../frontend/src/App.tsx) | Bọc `<AppRoutes />` trong `<AuthProvider>` và nạp `App.css`. |
| [`index.css`](../../frontend/src/index.css), [`App.css`](../../frontend/src/App.css), [`theme.css`](../../frontend/src/theme.css) | Dark-mode tokens (`--canvas`, `--paper`, `--accent`, `--coral`), responsive breakpoints (`<= 820px`, `<= 600px`). |
| [`frontend/src/utils/authRoutes.ts`](../../frontend/src/utils/authRoutes.ts) | Chuẩn hóa role (`ROLE_` prefix, uppercase); `hasWorkspaceRole`, `getRoleHomePath` (`ADMIN` -> `/admin`, `MODERATOR` -> `/admin/comics`, `AUTHOR` -> `/studio`, khác -> `/`), `canAccessPath`, `getPostLoginPath`. |
| [`frontend/src/utils/media.ts`](../../frontend/src/utils/media.ts) | `resolveMediaUrl(path)` (giữ nguyên `http(s):`/`data:`/`blob:`, ghép phần còn lại với `apiClient.defaults.baseURL || window.location.origin`), `formatCount`, `formatDate` (`vi-VN`). |

---

## 2. Quản lý Phiên đăng nhập & HTTP Client

### `apiClient.ts` ([`frontend/src/services/api/apiClient.ts`](../../frontend/src/services/api/apiClient.ts))
- **Base URL**: đọc `VITE_API_BASE_URL || VITE_API_URL || ''`, bỏ dấu `/` cuối và hậu tố `/api`.
- **Lưu trữ phiên (`comichub.session`)**: `writeSession(session, rememberLogin)` lưu vào `localStorage` khi `rememberLogin = true`, ngược lại lưu vào `sessionStorage` và xóa kho kia. Phát custom event `comichub:auth-changed` và lắng nghe `storage` event để đồng bộ đa tab; kiểm tra cấu trúc bằng `isAuthSession`.
- **Request Interceptor**: tự động gắn `Authorization: Bearer <accessToken>` và lưu `_accessToken` lên config để phát hiện token đã được tab/request khác làm mới.
- **Response Interceptor & Khóa Refresh (`navigator.locks`)**:
  - Khi nhận HTTP `401` (ngoại trừ `/api/auth/login|refresh|logout` và request đã `_retry`), gọi `getRefreshPromise` dùng `navigator.locks.request('comichub:auth-refresh', ...)` (nếu trình duyệt hỗ trợ) kết hợp biến `refreshInFlight` để tránh nhiều request song song cùng xoay vòng một refresh token.
  - Gọi `POST /api/auth/refresh`, lưu session mới và gửi lại request ban đầu. Nếu refresh trả `401` và refresh token chưa đổi thì xóa session.
- **Thông điệp lỗi (`getApiErrorMessage`)**: ưu tiên lấy `detail`/`message`/`title` từ `ProblemDetail` của backend, hoặc ánh xạ mã lỗi `401`/`403`/`404`/`429`/`5xx` sang tiếng Việt.

### `AuthContext` & `useAuth`
- [`AuthContext.tsx`](../../frontend/src/context/AuthContext.tsx), [`auth-context.ts`](../../frontend/src/context/auth-context.ts), [`useAuth.ts`](../../frontend/src/hooks/useAuth.ts): cung cấp `session`, `isAuthenticated`, `login`, `changePassword`, `register`, `logout` (gọi `/api/auth/logout` rồi luôn dọn session ở `finally`), `updateDisplayName`, `updateAvatarUrl`.

---

## 3. Hệ thống Route & Route Guards ([`AppRoutes.tsx`](../../frontend/src/routes/AppRoutes.tsx))

### Các Guard đang hoạt động
- `RequireReaderArea`: nếu tài khoản thuộc nhóm workspace (`ADMIN`, `MODERATOR`, `AUTHOR`), tự động điều hướng về `getRoleHomePath(roles)`.
- `CreatorPlansRoute`: `/creator/plans` chuyển `ADMIN`/`MODERATOR` về workspace của họ, chuyển `AUTHOR` sang `/studio/plans`, và hiển thị `SubscriptionPage` (`planCode="CREATOR"`) cho reader/guest.
- `RequireAuthenticated`: chưa đăng nhập sẽ redirect sang `/login` kèm `state={{ from: location }}`.
- `RequireRoles({ roles })`: kiểm tra `session.roles` có chứa ít nhất 1 role yêu cầu, nếu không redirect về `getRoleHomePath`.
- `RequireActiveCreatorPlan`: gọi `subscriptionApi.getMine()`; nếu `!overview.creatorAccessActive` sẽ hiển thị màn hình thông báo tạm khóa thao tác sáng tác và liên kết tới `/studio/plans`.

### Bảng Route đầy đủ

| Nhóm | Path | Guard | Component / Page |
|---|---|---|---|
| **Reader** | `/` | `RequireReaderArea` + `ReaderLayout` | `HomePage` |
| | `/search`, `/updates` | `RequireReaderArea` + `ReaderLayout` | `SearchPage` |
| | `/plans` | `RequireReaderArea` + `ReaderLayout` | `SubscriptionPage` (`READER_AI`) |
| | `/comics/:comicId` | `RequireReaderArea` + `ReaderLayout` | `ComicDetailPage` |
| | `/read/:chapterId` | `RequireReaderArea` + `ReaderLayout` | `ReadChapterPage` |
| | `/reader/following` | `RequireReaderArea` + `ReaderLayout` | `FollowingPage` |
| | `/reader/bookmarks` | `+ RequireAuthenticated` | `BookmarksPage` |
| | `/reader/history` | `+ RequireAuthenticated` | `ReadingHistoryPage` |
| | `/reader/profile` | `+ RequireAuthenticated` | `ReaderProfilePage` |
| | `*` (trong reader) | — | Redirect về `/` |
| **Thanh toán** | `/creator/plans` | `CreatorPlansRoute` | `SubscriptionPage` (`CREATOR`) hoặc redirect |
| | `/payment/result` | — | `PaymentResultPage` |
| **Creator Studio** | `/studio` | `RequireAuthenticated` + `AUTHOR` + `WorkspaceLayout` | `CreatorDashboardPage` |
| | `/studio/comics` | `AUTHOR` | `MyComicsPage` |
| | `/studio/chapters` | `AUTHOR` | `CreatorChaptersPage` |
| | `/studio/profile` | `AUTHOR` | `CreatorProfilePage` |
| | `/studio/plans` | `AUTHOR` | `SubscriptionPage` (`CREATOR`) |
| | `/studio/comics/new`, `/studio/comics/:comicId/edit` | `+ RequireActiveCreatorPlan` | `ComicEditorPage` |
| | `/studio/chapters/new`, `/studio/chapters/:chapterId/edit` | `+ RequireActiveCreatorPlan` | `ChapterEditorPage` |
| | `/studio/chapters/:chapterId/pages` | `+ RequireActiveCreatorPlan` | `ChapterPagesPage` |
| | `/studio/chapters/:chapterId/revisions` | `+ RequireActiveCreatorPlan` | `ChapterRevisionsPage` |
| | `/studio/chapters/:chapterId/revisions/:revisionId` | `+ RequireActiveCreatorPlan` | `ChapterRevisionEditorPage` |
| | `/studio/ai` | `+ RequireActiveCreatorPlan` | `CreatorAIChatPage` |
| **Admin / Mod** | `/admin` | `RequireAuthenticated` + `ADMIN` + `WorkspaceLayout` | `AdminDashboardPage` |
| | `/admin/users` | `ADMIN` | `UserManagementPage` |
| | `/admin/categories` | `ADMIN` | `CategoryManagementPage` |
| | `/admin/roles` | `ADMIN` | `RoleManagementPage` |
| | `/admin/logs` | `ADMIN` | `ModerationLogsPage` |
| | `/admin/profile` | `ADMIN` | `AdminProfilePage` |
| | `/admin/comics` | `ADMIN` hoặc `MODERATOR` | `ComicManagementPage` |
| | `/admin/reports` | `ADMIN` hoặc `MODERATOR` | `ReportManagementPage` |
| | `/admin/comments` | `ADMIN` hoặc `MODERATOR` | `CommentModerationPage` |
| **Auth & Pháp lý** | `/login` | Public | `LoginPage` |
| | `/register`, `/register/creator` | Public | `RegisterPage` (`creatorSignup`) |
| | `/oauth/callback` | Public | `OAuthCallbackPage` |
| | `/verify-email` | Public | `EmailVerificationPage` |
| | `/forgot-password`, `/reset-password` | Public | `PasswordResetPage` |
| | `/terms`, `/privacy` | Public | `LegalPolicyPage` |

---

## 4. Layout & Components chính

### Layouts (`frontend/src/layouts/`)
- [`ReaderLayout.tsx`](../../frontend/src/layouts/ReaderLayout.tsx): thanh điều hướng (tự ẩn khi `pathname.startsWith('/read/')`), menu thư viện (`bookmarks`, `following`, `history`), tìm kiếm, liên kết gói thành viên, `<NotificationMenu />`, `<SubscriptionNotice />`, và hộp thoại đăng nhập/đăng ký inline (`AuthShowcase`).
- [`WorkspaceLayout.tsx`](../../frontend/src/layouts/WorkspaceLayout.tsx): shell sidebar + topbar dùng chung cho Creator Studio (`kind="creator"`) và Admin/Mod (`kind="admin"`). Với `admin`, ẩn các mục quản trị khỏi `MODERATOR`. Với `creator`, gọi `subscriptionApi.getMine()` và hiện banner cảnh báo nếu gói `CREATOR` chưa kích hoạt/hết hạn.

### Components (`frontend/src/components/`)
- **`common/`**: `EmptyState`, `ErrorMessage`, `Loading`, `Pagination` (0-indexed), `SearchBar`.
- **`auth/`**: `SocialLoginButtons` (tự tải provider khả dụng từ `/api/auth/oauth/providers`).
- **`reader/`**:
  - `AuthShowcase`: modal đăng nhập/đăng ký kèm ảnh `/comichub-login-qr.png` và liên kết `/terms`, `/privacy`.
  - `ComicCard`, `CoverImage`: thẻ truyện và ảnh bìa lazy-load với fallback chữ cái đầu.
  - `ComicSocialPanel`: bình luận (polling mỗi 5s khi còn bình luận `PENDING` chờ AI), theo dõi truyện, đánh giá 1–5 sao + review, báo cáo vi phạm (ở trang đọc chapter chỉ hiện bình luận của chapter).
  - `NotificationMenu`: polling unread count mỗi 60s, popover danh sách thông báo và đánh dấu đã đọc.
  - `ReaderAiChat`: giao diện chat đa hội thoại dùng cho cả Reader (`mode="reader"`) và Studio (`mode="creator"`), xử lý `402` bằng CTA nâng cấp gói, hiển thị thẻ truyện gợi ý.
  - `SubscriptionNotice`: banner nhắc gia hạn khi `readerAiStatus === 'EXPIRED'`.
- **`admin/`**: `AdminPrimitives.tsx` (`AdminPage`, `AdminLoading`, `AdminError`, `AdminEmpty`, `AdminNotice`, `AdminMetric`, `AdminStatus`) và `adminUtils.ts`.

---

## 5. Danh mục Pages theo khu vực (`frontend/src/pages/`)

### Auth (`pages/auth/`)
- `LoginPage`: hỗ trợ chế độ trang riêng hoặc modal, lưu `rememberLogin`, điều hướng sau login qua `getPostLoginPath`.
- `RegisterPage`: chế độ Reader tự sinh `username` dạng `reader_<uuid>`, chế độ `creatorSignup` cho phép nhập `username` và `displayName` rồi chuyển về `/login`.
- `OAuthCallbackPage`: đọc `code`/`verificationRequired`/`error` trên URL, dọn query params, đổi code lấy JWT qua `exchangeOAuthCode`, lưu vào `localStorage`.
- `EmailVerificationPage`: tự xác thực `?token=...` khi mount hoặc cho phép gửi lại email xác minh.
- `PasswordResetPage`: gửi yêu cầu reset email khi không có `?token`, hoặc đặt mật khẩu mới khi có `?token`.
- `LegalPolicyPage`: hiển thị Điều khoản sử dụng (`/terms`) hoặc Chính sách bảo mật (`/privacy`).

### Reader (`pages/reader/`)
- `HomePage`: hero banner, danh sách "Truyện mới cập nhật" (`sortBy: 'publishedAt'`) và "Truyện phổ biến theo thể loại" (`sortBy: 'ratingAvg'`) hỗ trợ infinite scroll, sidebar tích hợp `<ReaderAiChat />` và lịch sử "Đọc tiếp".
- `SearchPage`: dùng chung cho `/search` và `/updates`, đồng bộ bộ lọc `keyword`, `categoryId`, `publicationStatus` với URL query, infinite scroll + tải thêm, chuyển chế độ lưới/danh sách trên `/updates`.
- `ComicDetailPage`: chi tiết truyện, đọc từ đầu/chương mới nhất, bookmark, chia sẻ, danh sách chapter `PUBLISHED`, gợi ý liên quan và `<ComicSocialPanel />`.
- `ReadChapterPage`: đọc trang ảnh theo cuộn dọc, hỗ trợ `?page=N`, dùng `IntersectionObserver` theo dõi trang đang xem và debounce 700ms lưu tuần tự tiến độ đọc (`readingHistoryApi.saveProgress`), chuyển chương trước/sau và bình luận theo chapter.
- `BookmarksPage`, `ReadingHistoryPage`, `FollowingPage`: quản lý danh sách đã lưu, tiến độ đọc và danh sách theo dõi (kèm bật/tắt thông báo).
- `ReaderProfilePage`: cập nhật `displayName`/`bio`, upload/xóa avatar, đổi mật khẩu.
- `SubscriptionPage` & `PaymentResultPage`: hiển thị bảng giá `READER_AI` (1/6 tháng) và `CREATOR` (1 tháng), lịch sử đơn hàng, polling đơn `PENDING`, khởi tạo checkout VNPay, và đối soát `checkVnPayStatus` + `refreshCurrentSession()` khi kích hoạt `CREATOR`.

### Creator Studio (`pages/creator/`)
- `CreatorDashboardPage`: thống kê tổng số truyện/chương/đã xuất bản/chờ duyệt và lối tắt thao tác.
- `MyComicsPage` & `ComicEditorPage`: quản lý danh sách truyện, tạo/sửa truyện (`DRAFT`/`REJECTED` sửa trực tiếp & gắn thể loại; `PUBLISHED` tạo `ComicRevision` và xem lịch sử revision).
- `CreatorChaptersPage` & `ChapterEditorPage`: tổng hợp và lọc chapter của các truyện đang sở hữu, tạo/sửa chapter `DRAFT`/`REJECTED`, gửi duyệt khi có trang.
- `ChapterPagesPage`: hàng đợi file local kiểm tra JPEG/PNG/WebP và sắp xếp trước khi upload, sắp xếp lại/xóa trang đã lưu.
- `ChapterRevisionsPage` & `ChapterRevisionEditorPage`: tạo, chỉnh sửa, sắp xếp/thêm/xóa trang snapshot và gửi duyệt revision cho chapter đã `PUBLISHED`.
- `CreatorProfilePage` & `CreatorAIChatPage`: cập nhật hồ sơ tác giả và sử dụng `<ReaderAiChat mode="creator" />`.

### Admin & Moderation (`pages/admin/`)
- `AdminDashboardPage` & `AdminAnalyticsPanel`: biểu đồ SVG doanh thu và đăng ký user theo kỳ (`TODAY`, `LAST_7_DAYS`, `LAST_30_DAYS`), phân bổ doanh thu theo gói, bảng thống kê thanh toán từng user và các chỉ số hàng đợi kiểm duyệt.
- `ComicManagementPage`: 6 hàng đợi (`comics`, `approved-comics`, `comic-revisions`, `chapters`, `approved-chapters`, `chapter-revisions`); chỉ `ADMIN` mới thấy hàng đợi `approved-*` và nút publish.
- `CommentModerationPage`: duyệt hoặc từ chối (kèm lý do) bình luận `PENDING`.
- `ReportManagementPage`: lọc theo trạng thái/loại đối tượng, xử lý report theo luồng `OPEN` -> `IN_PROGRESS` -> `RESOLVED`/`REJECTED`.
- `UserManagementPage`, `CategoryManagementPage`, `RoleManagementPage`, `ModerationLogsPage`, `AdminProfilePage`: quản lý người dùng (`ACTIVE`/`BANNED`, chặn tự khóa mình), CRUD thể loại, gán role, tra cứu log kiểm duyệt và hồ sơ admin.

---

## 6. Tầng API Services & TypeScript Types

### 17 API Modules (`frontend/src/services/api/`)
- **Xác thực & Tài khoản**: `authApi.ts`, `userApi.ts`
- **Truyện & Chương**: `comicApi.ts`, `categoryApi.ts`, `chapterApi.ts`
- **Đọc & Tương tác**: `bookmarkApi.ts`, `readingHistoryApi.ts`, `commentApi.ts`, `followApi.ts`, `notificationApi.ts`, `ratingApi.ts`, `reportApi.ts`
- **AI & Thanh toán**: `readerAiApi.ts`, `subscriptionApi.ts`
- **Studio & Quản trị**: `creatorApi.ts`, `adminApi.ts`
- **Lõi HTTP**: `apiClient.ts` *(file `uploadApi.ts` là stub rỗng)*

### TypeScript Types (`frontend/src/types/`)
- `auth.ts`: `AuthSession`, `UserProfile`, `LoginRequest`, `ChangePasswordRequest`, `RegisterRequest`.
- `comic.ts`: `PublicationStatus`, `ComicSummary`, `Comic`, `ComicRevision`, `ComicPage<T>`, `Category`.
- `chapter.ts`: `Chapter`, `ChapterPage`, `ChapterRevision`.
- `reader.ts`: `Bookmark`, `ReadingHistory`.
- `social.ts`: `Comment`, `Follow`, `FollowPage`, `Rating`, `ReportTargetType`, `ReportReason`, `Report`, `Notification`, `NotificationPage`.
- `reader-ai.ts`: `ReaderAiMessage`, `ReaderAiChatResponse`, `ReaderAiConversation`, `ReaderAiConversationMessage`.
- `subscription.ts`: `SubscriptionPlanTerm`, `SubscriptionPlan`, `SubscriptionOverview`, `PaymentOrderStatus`, `PaymentReconciliationResult`.
- `admin.ts`: `AdminDashboardSummary`, `AdminAnalyticsPeriod`, `AdminAnalyticsSummary`, `AdminUserAnalyticsRow`, `AdminPage<T>`, `AdminReport`, `AdminModerationLog`, `AdminRole`, `AdminUserRoles`, `AdminComment`, `AdminComicRevision`, `AdminChapter`, `AdminChapterRevision`, cùng các alias `AdminUser`, `AdminCategory`, `AdminComic`.
