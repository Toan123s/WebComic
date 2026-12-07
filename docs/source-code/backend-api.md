# Danh mục REST API Backend (`backend/src/.../controller/`)

Toàn bộ API được ánh xạ trong 22 REST Controller đang hoạt động tại [`backend/src/main/java/com/comichub/controller/`](../../backend/src/main/java/com/comichub/controller/). Các endpoint public được khai báo trong [`SecurityConfig.java`](../../backend/src/main/java/com/comichub/config/SecurityConfig.java); các endpoint còn lại yêu cầu JWT Bearer token và kiểm tra quyền bằng `@PreAuthorize` / tầng Service.

> **Ký hiệu quyền:**
> - `Public`: Không cần JWT (tài nguyên riêng tư vẫn bị Service ẩn/trả `404` hoặc `403` nếu không đủ quyền).
> - `Authenticated`: Đã đăng nhập với tài khoản `ACTIVE`.
> - `CREATOR_PLAN`: Yêu cầu `hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)`.

---

## 1. Xác thực & Tài khoản (`AuthController`, `UserController`, `RoleController`)

### `AuthController` (`/api/auth`)
| Method | Endpoint | Quyền | Request / Query | Response |
|---|---|---|---|---|
| `POST` | `/api/auth/login` | Public | `LoginRequest` (`usernameOrEmail`, `password`) | `200 LoginResponse` |
| `POST` | `/api/auth/refresh` | Public | `RefreshTokenRequest` (`refreshToken`) | `200 LoginResponse` |
| `POST` | `/api/auth/logout` | Authenticated | `LogoutRequest` (`refreshToken`) | `204 No Content` |
| `POST` | `/api/auth/change-password` | Authenticated | `ChangePasswordRequest` | `200 LoginResponse` |
| `POST` | `/api/auth/email/verify` | Public | `EmailTokenRequest` (`token`) | `204 No Content` |
| `POST` | `/api/auth/email/verification/resend` | Public | `EmailAddressRequest` (`email`) | `204 No Content` |
| `POST` | `/api/auth/password-reset/request` | Public | `EmailAddressRequest` (`email`) | `204 No Content` |
| `POST` | `/api/auth/password-reset/confirm` | Public | `ResetPasswordRequest` (`token`, `newPassword`) | `204 No Content` |
| `GET` | `/api/auth/oauth/providers` | Public | — | `200 List<String>` (`google`, `facebook`) |
| `POST` | `/api/auth/oauth/exchange` | Public | `OAuthCodeRequest` (`code`) | `200 LoginResponse` |

### `UserController` (`/api/users`)
| Method | Endpoint | Quyền | Request / Params | Response |
|---|---|---|---|---|
| `POST` | `/api/users` | Public | `UserCreateRequest` (`username`, `email`, `password`, `displayName`, `creatorSignup`) | `201 UserResponse` |
| `GET` | `/api/users` | `ADMIN` | — | `200 List<UserResponse>` |
| `GET` | `/api/users/{id}` | Self hoặc `ADMIN` | Path `id` | `200 UserResponse` |
| `PUT` | `/api/users/{id}` | Self hoặc `ADMIN` | `UserUpdateRequest` | `200 UserResponse` |
| `PATCH` | `/api/users/{id}/status` | `ADMIN` | `UserStatusUpdateRequest` (`ACTIVE` / `BANNED`) | `200 UserResponse` |
| `DELETE` | `/api/users/{id}` | `ADMIN` | Path `id` | `204 No Content` |
| `GET` | `/api/users/me` | Authenticated | — | `200 UserResponse` |
| `PUT` | `/api/users/me` | Authenticated | `UserUpdateRequest` | `200 UserResponse` |
| `POST` | `/api/users/me/avatar` | Authenticated | Multipart `file` | `200 UserResponse` |
| `DELETE` | `/api/users/me/avatar` | Authenticated | — | `204 No Content` |
| `GET` | `/api/users/{id}/avatar` | Public | Path `id` | `302 Found` (S3 presigned URL) |

### `RoleController` (`/api/admin`) — Class-level `ADMIN`
| Method | Endpoint | Quyền | Request | Response |
|---|---|---|---|---|
| `GET` | `/api/admin/roles` | `ADMIN` | — | `200 List<RoleResponse>` |
| `GET` | `/api/admin/users/{userId}/roles` | `ADMIN` | Path `userId` | `200 UserRolesResponse` |
| `PUT` | `/api/admin/users/{userId}/roles` | `ADMIN` | `UserRolesUpdateRequest` | `200 UserRolesResponse` |

---

## 2. Truyện, Thể loại & Revision Truyện (`ComicController`, `CategoryController`, `ComicCategoryController`)

### `ComicController` (`/api/comics`)
| Method | Endpoint | Quyền | Request / Query | Response |
|---|---|---|---|---|
| `GET` | `/api/comics` | Public | — | `200 List<ComicSummaryResponse>` |
| `GET` | `/api/comics/search` | Public | `keyword`, `categoryId`, `publicationStatus`, `sortBy` (`publishedAt`), `page` (`0`), `size` (`20`) | `200 ComicPageResponse<ComicSummaryResponse>` |
| `GET` | `/api/comics/mine` | `AUTHOR` | — | `200 List<ComicSummaryResponse>` |
| `GET` | `/api/comics/{id}` | Public (`PUBLISHED`) hoặc Owner/`MODERATOR`/`ADMIN` | Path `id` | `200 ComicResponse` |
| `GET` | `/api/comics/{id}/cover/{fileName}` | Public | Path `id`, `fileName` | `302` (S3) hoặc `200` bytes (local) |
| `GET` | `/api/comics/{id}/recommendations` | Public | `page` (`0`), `size` (`6`) | `200 ComicPageResponse<ComicSummaryResponse>` |
| `GET` | `/api/comics/{id}/revisions` | Owner/`MODERATOR`/`ADMIN` | Path `id` | `200 List<ComicRevisionResponse>` |
| `POST` | `/api/comics` | `AUTHOR` + `CREATOR_PLAN` | `ComicCreateRequest` | `201 ComicResponse` |
| `PATCH` | `/api/comics/{id}` | Owner `AUTHOR` + `CREATOR_PLAN` | `ComicUpdateRequest` | `200 ComicEditResponse` |
| `POST` | `/api/comics/{id}/cover` | Owner `AUTHOR` + `CREATOR_PLAN` | Multipart `file`, optional part `request` (`ComicUpdateRequest`) | `200 ComicEditResponse` |
| `POST` | `/api/comics/{id}/submit` | Owner `AUTHOR` + `CREATOR_PLAN` | Path `id` | `200 ComicResponse` |
| `PATCH` | `/api/comics/{id}/publish` | `ADMIN` | Path `id` | `200 ComicResponse` |
| `DELETE` | `/api/comics/{id}` | `ADMIN` hoặc Owner `AUTHOR` + `CREATOR_PLAN` | Path `id` | `204 No Content` |

### `CategoryController` (`/api/categories`) & `ComicCategoryController`
| Method | Endpoint | Quyền | Request | Response |
|---|---|---|---|---|
| `GET` | `/api/categories` | Public | — | `200 List<CategoryResponse>` |
| `GET` | `/api/categories/{id}` | Public | Path `id` | `200 CategoryResponse` |
| `POST` | `/api/categories` | `ADMIN` | `CategoryCreateRequest` | `201 CategoryResponse` |
| `PATCH` | `/api/categories/{id}` | `ADMIN` | `CategoryUpdateRequest` | `200 CategoryResponse` |
| `DELETE` | `/api/categories/{id}` | `ADMIN` | Path `id` | `204 No Content` |
| `GET` | `/api/comics/{comicId}/categories` | Public (`PUBLISHED`) hoặc Owner/`MODERATOR`/`ADMIN` | Path `comicId` | `200 List<CategoryResponse>` |
| `PUT` | `/api/comics/{comicId}/categories` | Owner `AUTHOR` + `CREATOR_PLAN` | `ComicCategoryRequest` | `200 List<CategoryResponse>` |

---

## 3. Chương, Trang truyện & Revision Chương (`ChapterController`, `ChapterPageController`, `ChapterRevisionController`)

### `ChapterController`
| Method | Endpoint | Quyền | Request | Response |
|---|---|---|---|---|
| `GET` | `/api/comics/{comicId}/chapters` | Public (chỉ `PUBLISHED`) hoặc Owner/`MODERATOR`/`ADMIN` | Path `comicId` | `200 List<ChapterResponse>` |
| `GET` | `/api/chapters/{id}` | Public (`PUBLISHED`) hoặc Owner/`MODERATOR`/`ADMIN` | Path `id` | `200 ChapterResponse` |
| `POST` | `/api/comics/{comicId}/chapters` | Owner `AUTHOR` + `CREATOR_PLAN` | `ChapterCreateRequest` | `201 ChapterResponse` |
| `PATCH` | `/api/chapters/{id}` | Owner `AUTHOR` + `CREATOR_PLAN` | `ChapterUpdateRequest` | `200 ChapterResponse` |
| `POST` | `/api/chapters/{id}/submit` | Owner `AUTHOR` + `CREATOR_PLAN` | Path `id` | `200 ChapterResponse` |
| `POST` | `/api/chapters/{id}/publish` | `ADMIN` | Path `id` | `200 ChapterResponse` |
| `DELETE` | `/api/chapters/{id}` | `ADMIN` hoặc Owner `AUTHOR` + `CREATOR_PLAN` | Path `id` | `204 No Content` |

### `ChapterPageController`
| Method | Endpoint | Quyền | Request | Response |
|---|---|---|---|---|
| `GET` | `/api/chapters/{chapterId}/pages` | Public nếu chapter truy cập được | Path `chapterId` | `200 List<ChapterPageResponse>` |
| `POST` | `/api/chapters/{chapterId}/pages` | Owner `AUTHOR` + `CREATOR_PLAN` | Multipart `@NotEmpty files` | `201 List<ChapterPageResponse>` |
| `PUT` | `/api/chapters/{chapterId}/pages/order` | Owner `AUTHOR` + `CREATOR_PLAN` | `PageOrderRequest` (`pageIds`) | `200 List<ChapterPageResponse>` |
| `DELETE` | `/api/chapter-pages/{pageId}` | Owner `AUTHOR` + `CREATOR_PLAN` | Path `pageId` | `204 No Content` |
| `GET` | `/api/chapter-pages/{pageId}/image` | Public nếu chapter truy cập được | Path `pageId` | `302` (S3) hoặc `200` bytes (local) |

### `ChapterRevisionController`
| Method | Endpoint | Quyền | Request | Response |
|---|---|---|---|---|
| `POST` | `/api/chapters/{chapterId}/revisions` | Owner `AUTHOR` + `CREATOR_PLAN` | Optional `ChapterRevisionCreateRequest` | `201 ChapterRevisionResponse` |
| `GET` | `/api/chapters/{chapterId}/revisions` | Owner `AUTHOR` / `MODERATOR` / `ADMIN` | Path `chapterId` | `200 List<ChapterRevisionResponse>` |
| `PATCH` | `/api/chapter-revisions/{revisionId}` | Owner `AUTHOR` + `CREATOR_PLAN` | `ChapterRevisionUpdateRequest` | `200 ChapterRevisionResponse` |
| `POST` | `/api/chapter-revisions/{revisionId}/pages` | Owner `AUTHOR` + `CREATOR_PLAN` | Multipart `@NotEmpty files` | `201 List<ChapterPageResponse>` |
| `PUT` | `/api/chapter-revisions/{revisionId}/pages/order` | Owner `AUTHOR` + `CREATOR_PLAN` | `PageOrderRequest` | `200 List<ChapterPageResponse>` |
| `DELETE` | `/api/chapter-revision-pages/{pageId}` | Owner `AUTHOR` + `CREATOR_PLAN` | Path `pageId` | `204 No Content` |
| `DELETE` | `/api/chapter-revisions/{revisionId}` | Owner `AUTHOR` + `CREATOR_PLAN` | Path `revisionId` | `204 No Content` |
| `POST` | `/api/chapter-revisions/{revisionId}/submit` | Owner `AUTHOR` + `CREATOR_PLAN` | Path `revisionId` | `200 ChapterRevisionResponse` |
| `GET` | `/api/chapter-revision-pages/{pageId}/image` | Owner `AUTHOR` / `MODERATOR` / `ADMIN` | Path `pageId` | `302` (S3) hoặc `200` bytes (local) |

---

## 4. Kiểm duyệt Nội dung & Báo cáo (`ComicModerationController`, `ReportController`)

### `ComicModerationController` (`/api/moderation`) — Class-level `MODERATOR` hoặc `ADMIN`
| Nhóm | Method | Endpoint | Quyền bổ sung / Body | Response |
|---|---|---|---|---|
| **Truyện** | `GET` | `/api/moderation/comics/pending` | — | `List<ComicResponse>` |
| | `GET` | `/api/moderation/comics/approved` | `@PreAuthorize("hasRole('ADMIN')")` | `List<ComicResponse>` |
| | `POST` | `/api/moderation/comics/{id}/approve` | Không tự duyệt bài mình | `ComicResponse` |
| | `POST` | `/api/moderation/comics/{id}/reject` | Optional `ModerationDecisionRequest` (service buộc lý do) | `ComicResponse` |
| **Revision truyện** | `GET` | `/api/moderation/comic-revisions/pending` | — | `List<ComicRevisionResponse>` |
| | `POST` | `/api/moderation/comic-revisions/{revisionId}/approve` | Không tự duyệt | `ComicRevisionResponse` |
| | `POST` | `/api/moderation/comic-revisions/{revisionId}/reject` | Optional `ModerationDecisionRequest` | `ComicRevisionResponse` |
| **Chương** | `GET` | `/api/moderation/chapters/pending` | — | `List<ChapterResponse>` |
| | `GET` | `/api/moderation/chapters/approved` | `@PreAuthorize("hasRole('ADMIN')")` | `List<ChapterResponse>` |
| | `POST` | `/api/moderation/chapters/{chapterId}/approve` | Không tự duyệt | `ChapterResponse` |
| | `POST` | `/api/moderation/chapters/{chapterId}/reject` | Optional `ModerationDecisionRequest` | `ChapterResponse` |
| **Revision chương** | `GET` | `/api/moderation/chapter-revisions/pending` | — | `List<ChapterRevisionResponse>` |
| | `POST` | `/api/moderation/chapter-revisions/{revisionId}/approve` | Không tự duyệt | `ChapterRevisionResponse` |
| | `POST` | `/api/moderation/chapter-revisions/{revisionId}/reject` | Optional `ModerationDecisionRequest` | `ChapterRevisionResponse` |
| **Bình luận** | `GET` | `/api/moderation/comments/pending` | — | `List<CommentResponse>` |
| | `POST` | `/api/moderation/comments/{commentId}/approve` | Không tự duyệt | `CommentResponse` |
| | `POST` | `/api/moderation/comments/{commentId}/reject` | Required `@Valid ModerationDecisionRequest` | `CommentResponse` |
| | `POST` | `/api/moderation/comments/{commentId}/hide` | Required `@Valid ModerationDecisionRequest` | `CommentResponse` |

### `ReportController`
| Method | Endpoint | Quyền | Request / Query | Response |
|---|---|---|---|---|
| `POST` | `/api/reports` | `USER` hoặc `AUTHOR` | `ReportCreateRequest` | `201 ReportResponse` |
| `GET` | `/api/admin/reports` | `MODERATOR` hoặc `ADMIN` | `status`, `targetType`, `page` (`0`), `size` (`20`) | `200 ReportPageResponse` |
| `PATCH` | `/api/admin/reports/{reportId}` | `MODERATOR` hoặc `ADMIN` | `ReportUpdateRequest` (`status`, `resolutionNote`) | `200 ReportResponse` |

---

## 5. Tương tác Người đọc (`CommentController`, `BookmarkController`, `RatingController`, `ReadingHistoryController`, `FollowController`, `NotificationController`)

| Controller | Method | Endpoint | Quyền | Request / Query | Response |
|---|---|---|---|---|---|
| `CommentController` | `GET` | `/api/comics/{comicId}/comments` | Public (tác giả comment thấy thêm bài của mình) | Query optional `chapterId` | `200 List<CommentResponse>` |
| | `POST` | `/api/comics/{comicId}/comments` | `USER` hoặc `AUTHOR` | `CommentCreateRequest` | `201 CommentResponse` |
| | `PATCH` | `/api/comments/{commentId}` | Owner (`USER`/`AUTHOR`) | `CommentUpdateRequest` | `200 CommentResponse` |
| | `DELETE` | `/api/comments/{commentId}` | Owner (`USER`/`AUTHOR`) | — | `204 No Content` |
| `BookmarkController` | `GET` | `/api/bookmarks` | `USER` hoặc `AUTHOR` | — | `200 List<BookmarkResponse>` |
| | `POST` | `/api/bookmarks` | `USER` hoặc `AUTHOR` | `BookmarkRequest` (`comicId`) | `201 BookmarkResponse` |
| | `DELETE` | `/api/bookmarks/{id}` | Owner (`USER`/`AUTHOR`) | — | `204 No Content` |
| `RatingController` | `GET` | `/api/comics/{comicId}/rating` | `USER` hoặc `AUTHOR` | Path `comicId` | `200 RatingResponse` |
| | `PUT` | `/api/comics/{comicId}/rating` | `USER` hoặc `AUTHOR` (không tự rate truyện mình) | `RatingRequest` (`score` 1–5, `review` <= 300) | `200 RatingResponse` |
| `ReadingHistoryController` | `GET` | `/api/reading-history` | `USER` hoặc `AUTHOR` | — | `200 List<ReadingHistoryResponse>` |
| | `PUT` | `/api/reading-history/progress` | `USER` hoặc `AUTHOR` | `ReadingHistoryProgressRequest` | `200 ReadingHistoryResponse` |
| | `DELETE` | `/api/reading-history/{id}` | Owner (`USER`/`AUTHOR`) | — | `204 No Content` |
| `FollowController` | `GET` | `/api/follows` | `USER` hoặc `AUTHOR` | `targetType`, `page` (`0`), `size` (`20`) | `200 FollowPageResponse` |
| | `POST` | `/api/follows` | `USER` hoặc `AUTHOR` | `FollowRequest` | `201 FollowResponse` |
| | `PATCH` | `/api/follows/{followId}` | Owner (`USER`/`AUTHOR`) | `FollowNotificationRequest` | `200 FollowResponse` |
| | `DELETE` | `/api/follows/{followId}` | Owner (`USER`/`AUTHOR`) | — | `204 No Content` |
| `NotificationController` | `GET` | `/api/notifications` | `USER` hoặc `AUTHOR` | `page` (`0`), `size` (`20`) | `200 NotificationPageResponse` |
| | `GET` | `/api/notifications/unread-count` | `USER` hoặc `AUTHOR` | — | `200 NotificationUnreadCountResponse` |
| | `PATCH` | `/api/notifications/{notificationId}/read` | Owner (`USER`/`AUTHOR`) | — | `200 NotificationResponse` |
| | `PATCH` | `/api/notifications/read-all` | `USER` hoặc `AUTHOR` | — | `204 No Content` |

---

## 6. Thanh toán VNPay, Reader AI & Quản trị (`PaymentController`, `ReaderAiController`, `AdminDashboardController`, `AdminAnalyticsController`, `AdminModerationLogController`)

### `PaymentController` (`/api`)
| Method | Endpoint | Quyền | Request / Params | Response |
|---|---|---|---|---|
| `GET` | `/api/subscriptions/plans` | Public | — | `200 List<SubscriptionPlanResponse>` |
| `GET` | `/api/subscriptions/me` | Authenticated | — | `200 SubscriptionOverviewResponse` |
| `POST` | `/api/payments/vnpay/checkout` | Authenticated | `VnPayCheckoutRequest` (`planCode`, `durationMonths`) | `200 VnPayCheckoutResponse` |
| `GET` | `/api/payments/orders` | Authenticated | — | `200 List<PaymentOrderStatusResponse>` (tối đa 20 đơn gần nhất) |
| `GET` | `/api/payments/orders/{txnRef}` | Owner | Path `txnRef` | `200 PaymentOrderStatusResponse` |
| `POST` | `/api/payments/orders/{txnRef}/check` | Owner | Path `txnRef` | `200 PaymentReconciliationResponse` |
| `GET` | `/api/payments/vnpay/return` | Public | VNPay query params | `303 See Other` -> `${app.frontend-url}/payment/result?...` |
| `GET` | `/api/payments/vnpay/ipn` | Public | VNPay query params | `200 VnPayIpnResponse` |

### `ReaderAiController` (`/api/reader/ai`)
| Method | Endpoint | Quyền | Request | Response |
|---|---|---|---|---|
| `GET` | `/api/reader/ai/conversations` | Authenticated | — | `200 List<ReaderAiConversationResponse>` |
| `POST` | `/api/reader/ai/conversations` | Authenticated | — | `201 ReaderAiConversationResponse` |
| `GET` | `/api/reader/ai/conversations/{conversationId}/messages` | Owner | Path `conversationId` | `200 List<ReaderAiConversationMessageResponse>` |
| `DELETE` | `/api/reader/ai/conversations/{conversationId}` | Owner | Path `conversationId` | `204 No Content` |
| `POST` | `/api/reader/ai/chat` | Authenticated + gói `READER_AI` hoặc `CREATOR` còn hạn (else `402`) | `ReaderAiChatRequest` (`message`, `history`, `conversationId`) | `200 ReaderAiChatResponse` |

### Admin Controllers (`ADMIN` only)
| Controller | Method | Endpoint | Query | Response |
|---|---|---|---|---|
| `AdminDashboardController` | `GET` | `/api/admin/dashboard` | — | `200 DashboardSummaryResponse` |
| `AdminAnalyticsController` | `GET` | `/api/admin/analytics` | `period` (`TODAY`/`LAST_7_DAYS`/`LAST_30_DAYS`), `page` (`>= 0`), `size` (`1..50`, mặc định `10`), `query` (`<= 100`) | `200 AdminAnalyticsResponse` |
| `AdminModerationLogController` | `GET` | `/api/admin/moderation-logs` | `comicId`, `chapterId`, `moderatorId`, `action` (`APPROVE`/`REJECT`/`PUBLISH`), `page` (`0`), `size` (`20`) | `200 ModerationLogPageResponse` |
