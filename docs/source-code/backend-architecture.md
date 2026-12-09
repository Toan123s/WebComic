# Kiến trúc Backend & Quy trình Nghiệp vụ (`backend/src`)

Backend được xây dựng bằng **Spring Boot 4.1.1** (`com.comichub`) theo kiến trúc phân lớp chuẩn Spring MVC: **Controller -> Service -> Repository -> SQL Server**, kết hợp **MapStruct** cho mapping DTO và **Spring Security** cho JWT/OAuth2/RBAC.

---

## 1. Cấu trúc phân lớp (`backend/src/main/java/com/comichub/`)

| Package | Trách nhiệm | Ranh giới / Lưu ý |
|---|---|---|
| `config/` | Cấu hình `SecurityConfig`, `CorsConfig`, `OAuthClientConfig`, `PasswordConfig`, `S3Config`, `CommentModerationAsyncConfiguration` | `MapperConfig.java` và `UploadConfig.java` hiện là file rỗng |
| `security/` | `JwtService`, `JwtAuthenticationFilter`, `CustomUserDetailsService`, `OAuthLoginSuccessHandler`, `OAuthLoginFailureHandler` | Stateless JWT, nạp role từ DB mỗi request |
| `controller/` | 22 REST Controller nhận HTTP request, validate DTO, ủy quyền cho Service | `FileUploadController` và `ModerationController` là file khung |
| `dto/` | Record/class DTO chia theo domain (`admin`, `ai`, `auth`, `bookmark`, `category`, `chapter`, `comic`, `comment`, `follow`, `history`, `notification`, `payment`, `rating`, `report`, `role`, `user`) | Không lộ `passwordHash` hoặc secret |
| `entity/` | 27 JPA Entity ánh xạ 1-1 bảng SQL Server; dùng `String` cho các cột trạng thái | `ddl-auto=validate`, `@EnableJpaAuditing` |
| `mapper/` | MapStruct mappers (`CategoryMapper`, `ChapterMapper`, `ComicMapper`, `ComicRevisionMapper`, `CommentMapper`, `ReportMapper`, `UserMapper`) | `UserMapper` rewrite key `avatars/{id}/...` sang `/api/users/{id}/avatar` |
| `repository/` | Spring Data JPA repositories, native/JPQL queries, pessimistic locks (`@Lock(PESSIMISTIC_WRITE)`), projections cho analytics | Không chứa nghiệp vụ hay kiểm tra quyền |
| `service/` | Nghiệp vụ, kiểm tra ownership/trạng thái, `@Transactional`, tích hợp S3/Local, VNPay, Spring AI, SMTP Mail | `ModerationService.java` là file khung |
| `exception/` | `GlobalExceptionHandler` trả RFC 7807 `ProblemDetail`; custom exceptions (`ResourceNotFoundException`, `DuplicateResourceException`, `RefreshTokenRejectedException`, `RefreshTokenReuseException`) | Không trả stack trace cho client |

---

## 2. Bảo mật, Xác thực & Phân quyền (`config/SecurityConfig.java` & `security/`)

### Cơ chế xác thực JWT & Stateless Session
- [`SecurityConfig`](../../backend/src/main/java/com/comichub/config/SecurityConfig.java) bật `@EnableMethodSecurity`, tắt CSRF, đặt `SessionCreationPolicy.STATELESS`, dùng `BCryptPasswordEncoder` ([`PasswordConfig`](../../backend/src/main/java/com/comichub/config/PasswordConfig.java)) và chèn [`JwtAuthenticationFilter`](../../backend/src/main/java/com/comichub/security/JwtAuthenticationFilter.java) trước `UsernamePasswordAuthenticationFilter`.
- [`JwtService`](../../backend/src/main/java/com/comichub/security/JwtService.java): ký HMAC-SHA từ `app.jwt.secret` (Base64 >= 32 bytes), claims gồm `iss="comichub"`, `sub=username`, `token_use="access"`, thời hạn `app.jwt.expiration-ms` (mặc định 1 giờ).
- [`CustomUserDetailsService`](../../backend/src/main/java/com/comichub/security/CustomUserDetailsService.java):
  - Tìm `User` theo `username`, nếu không thấy thì tìm theo `email`.
  - Lấy danh sách role hợp lệ (`USER`, `AUTHOR`, `MODERATOR`, `ADMIN`) qua `SubscriptionAccessService.effectiveRoleNames(userId)` -> chuyển thành `ROLE_<NAME>`.
  - `isEnabled()` chỉ `true` khi `user.status` là `"ACTIVE"`.
- Tùy chỉnh lỗi bảo mật: chưa đăng nhập trả HTTP `401` (`AuthenticationEntryPoint`), thiếu quyền trả HTTP `403` (`AccessDeniedHandler`).

### Quyền hiệu lực `AUTHOR` & Gói dịch vụ (`SubscriptionAccessService`)
- `effectiveRoleNames(userId)` nạp các role đã gán trong `user_roles`.
- Riêng các thao tác **sáng tác/ghi** của tác giả (tạo/sửa/xóa truyện, upload bìa, tạo/sửa/xóa chapter, pages, revisions, gắn categories) được bảo vệ thêm ở `@PreAuthorize` bằng biểu thức `@subscriptionAccessService.hasActiveCreatorPlan(authentication.name)` — tức là phải vừa có `ROLE_AUTHOR` vừa có bản ghi `subscriptions` (`plan_code = 'CREATOR'`, `status = 'ACTIVE'`, `expires_at > now`).
- Khi gói `CREATOR` hết hạn, tác giả vẫn có thể gọi `GET /api/comics/mine` (`@PreAuthorize("hasRole('AUTHOR')")`) và xem Creator Studio ở chế độ chỉ đọc.

### Chuẩn hóa xử lý lỗi (`GlobalExceptionHandler`)
[`GlobalExceptionHandler`](../../backend/src/main/java/com/comichub/exception/GlobalExceptionHandler.java) chuyển exception thành `ProblemDetail` (RFC 7807):

| Exception | HTTP Status |
|---|---|
| `ResourceNotFoundException` | `404 Not Found` |
| `DuplicateResourceException`, `DataIntegrityViolationException` | `409 Conflict` |
| `IllegalArgumentException`, `MethodArgumentNotValidException` | `400 Bad Request` |
| `AccessDeniedException` | `403 Forbidden` |
| `AuthenticationException` (bao gồm `RefreshTokenRejectedException` / `RefreshTokenReuseException`) | `401 Unauthorized` |

---

## 3. Luồng Xác thực: Refresh Token Rotation, Email Verification & OAuth2

### Refresh Token Rotation & Phát hiện dùng lại (`AuthService` & `RefreshTokenService`)
- `POST /api/auth/login` xác thực qua `AuthenticationManager`, cập nhật `lastLoginAt`, phát hành JWT access token và refresh token opaque (32 byte ngẫu nhiên Base64URL) được băm SHA-256 trước khi lưu bảng `refresh_tokens`.
- `POST /api/auth/refresh` khóa bi quan (`findByTokenForUpdate`) bản ghi token:
  - Nếu `revoked == true` (dấu hiệu token đã xoay vòng bị dùng lại): thu hồi **toàn bộ** refresh token còn hoạt động của user đó và ném `RefreshTokenReuseException` (`noRollbackFor = RefreshTokenRejectedException.class`).
  - Nếu hết hạn hoặc user không còn `ACTIVE`: thu hồi toàn bộ token của user và trả `401`.
  - Hợp lệ: đánh dấu token cũ `revoked = true` và phát hành cặp token mới.
- `POST /api/auth/change-password`: kiểm tra mật khẩu hiện tại, từ chối trùng mật khẩu cũ, thu hồi toàn bộ refresh token cũ, gửi email cảnh báo đổi mật khẩu và phát hành cặp token mới.

### Xác minh Email & Đặt lại Mật khẩu (`AccountActionService` & `AccountMailService`)
- Token hành động tài khoản là 32 byte ngẫu nhiên, lưu dạng SHA-256 hex (`CHAR(64)`) trong `account_action_tokens` với `token_type` là `EMAIL_VERIFICATION` (mặc định 1440 phút) hoặc `PASSWORD_RESET` (mặc định 30 phút). Trước khi phát hành token mới cùng loại cho user, các token chưa tiêu thụ cũ bị đóng.
- [`AccountMailService`](../../backend/src/main/java/com/comichub/service/AccountMailService.java) gửi email qua SMTP tới `${app.frontend-url}/verify-email?token=...` và `/reset-password?token=...`. Nếu thiếu `spring.mail.host` hoặc `JavaMailSender`, ném `503 Service Unavailable`.

### Đăng nhập OAuth2 Google / Facebook (`OAuthClientConfig`, `SocialAccountService`, `OAuthLoginSuccessHandler`)
- [`OAuthClientConfig`](../../backend/src/main/java/com/comichub/config/OAuthClientConfig.java) chỉ đăng ký provider `google`/`facebook` nếu có cấu hình `client-id` và `client-secret`.
- [`SocialAccountService`](../../backend/src/main/java/com/comichub/service/SocialAccountService.java):
  - Google yêu cầu `email_verified = true`.
  - Facebook không tự gộp vào tài khoản mật khẩu trùng email đã tồn tại (`409 Conflict`) để chống chiếm quyền tài khoản qua email chưa xác thực; tài khoản Facebook mới tạo được đánh dấu `emailVerified = false` và gửi email xác minh.
  - Tài khoản sẵn sàng sẽ được [`OAuthLoginCodeService`](../../backend/src/main/java/com/comichub/service/OAuthLoginCodeService.java) cấp mã đổi một lần (hạn 2 phút, lưu SHA-256) và redirect về `${app.frontend-url}/oauth/callback?code=...`. Frontend gọi `POST /api/auth/oauth/exchange` để nhận JWT (không lộ JWT trên URL).

---

## 4. Quy trình Kiểm duyệt Truyện, Chương & Revision

### Vòng đời Truyện (`ComicService`) & Kiểm duyệt AI (`ComicModerationService`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: "AUTHOR tạo truyện"
    DRAFT --> PENDING: "submitForReview (AI chưa chắc chắn / tắt)"
    DRAFT --> APPROVED: "submitForReview (AI APPROVE, NONE, >= 0.90)"
    DRAFT --> REJECTED: "submitForReview (AI REJECT, >= 0.90)"
    PENDING --> APPROVED: "MODERATOR/ADMIN approve"
    PENDING --> REJECTED: "MODERATOR/ADMIN reject (+ note)"
    REJECTED --> PENDING: "AUTHOR sửa & submit lại"
    REJECTED --> APPROVED: "submit lại & AI >= 0.90"
    APPROVED --> PUBLISHED: "ADMIN publish (+ ModerationLog)"
```

- **Chỉnh sửa truyện đã xuất bản (`ComicRevision`)**:
  - Truyện `DRAFT` hoặc `REJECTED`: `PATCH /api/comics/{id}`, `POST /cover`, `PUT /categories` cập nhật trực tiếp lên `comics` / `comic_categories`.
  - Truyện `PENDING`: không được sửa.
  - Truyện `PUBLISHED`: chặn sửa `categories` (`409`); sửa metadata hoặc cover sẽ tạo/cập nhật vào bảng `comic_revisions` ở trạng thái `PENDING` (chỉ tối đa 1 revision `PENDING` cho mỗi comic, ép buộc bởi filtered unique index `UX_comic_revisions_pending_comic`). Bản `PUBLISHED` vẫn giữ nguyên cho đến khi `MODERATOR`/`ADMIN` (khác chủ sở hữu và khác người gửi) duyệt áp dụng sang `comics`.

### Vòng đời Chương & Revision Chương (`ChapterService`, `ChapterPageService`, `ChapterRevisionService`)
- Tạo chương (`POST /api/comics/{comicId}/chapters`) bắt đầu ở `DRAFT`, số chương `DECIMAL(6,1)` duy nhất trong một comic.
- Chỉ `DRAFT`/`REJECTED` được sửa metadata, upload nhiều trang ảnh (backend đánh số trang nối tiếp), sắp xếp lại thứ tự trang (`renumberPages` dịch tạm số trang để không vi phạm `UQ_chapter_pages_chap_page`) hoặc xóa trang.
- Gửi duyệt (`submit`) yêu cầu comic cha đang `PUBLISHED` và `pageCount > 0` -> chuyển `PENDING`.
- `MODERATOR`/`ADMIN` (không tự duyệt bài của mình) duyệt -> `APPROVED` hoặc từ chối -> `REJECTED` (bắt buộc note).
- Chỉ `ADMIN` được `publish` (`APPROVED` -> `PUBLISHED`), đồng thời ghi `ModerationLog` (`PUBLISH`) và gọi `NotificationService.createForPublishedChapter(...)`.
- Xóa chương: `DRAFT`/`REJECTED` bị xóa cứng (kèm file ảnh sau commit); `PUBLISHED` bị ẩn mềm (`isDeleted = true`, giữ file); `PENDING`/`APPROVED` không cho xóa.
- **Sửa chương đã xuất bản (`ChapterRevisionService`)**:
  - `POST /api/chapters/{chapterId}/revisions` tạo bản nháp `DRAFT` sao chép metadata + snapshot trang (`uploadedForRevision = false`) vào `chapter_revisions` và `chapter_revision_pages` (tối đa 1 revision đang `DRAFT` hoặc `PENDING` mỗi chapter).
  - Sau khi sửa/upload/sắp xếp trên bản nháp và `submit`, nếu được `MODERATOR`/`ADMIN` duyệt (`approve`), backend thay thế toàn bộ `ChapterPage` và cập nhật `Chapter` trong **một transaction**, đánh dấu revision `APPROVED` và xóa những object ảnh cũ không còn được tham chiếu sau khi transaction commit.

---

## 5. Lưu trữ ảnh (`FileStorageService`, `ChapterImageStorageService`, `S3StorageService`, `UserAvatarService`)

- **Kiểm tra tệp (`FileStorageService`)**: kiểm tra file không rỗng, dung lượng `<= 10MB`, đọc magic bytes chấp nhận PNG/JPEG/WebP, đo kích thước ảnh qua `ImageIO` (giới hạn `width * height <= 100,000,000`).
- **Ảnh bìa & trang chương (`ChapterImageStorageService`)**: điều khiển bởi `app.chapter-image-storage.mode`:
  - `s3` (mặc định): upload lên private S3 bucket qua `S3StorageService` với key `comics/{comicId}/cover/{uuid}.{ext}` hoặc `chapters/{comicId}/{chapterId}/{uuid}.{ext}`; khi đọc trả `302 Found` tới presigned GET URL (hạn mặc định 900s) kèm header `Cache-Control: no-store` và `Referrer-Policy: no-referrer`.
  - `local`: lưu xuống đĩa tại `app.chapter-image-storage.local-directory` (`../uploads`) với prefix `local/`, kiểm tra chống path-traversal (`ensureInsideLocalDirectory`), khi đọc trả inline bytes `200 OK`.
- **Ảnh đại diện (`UserAvatarService`)**: luôn upload trực tiếp qua `S3StorageService` tại `avatars/{userId}/{uuid}.{ext}` và phục vụ qua redirect presigned URL tại `GET /api/users/{id}/avatar`.
- **An toàn giao dịch file**: mọi file mới upload được đăng ký `TransactionSynchronization` để tự động xóa nếu transaction DB rollback; file cũ chỉ bị xóa trong `afterCommit()` sau khi DB cập nhật thành công.

---

## 6. Kiểm duyệt Bình luận Bất đồng bộ & Reader AI

### Kiểm duyệt Bình luận (`CommentService`, `CommentModerationEventListener`, `CommentModerationService`)

```mermaid
sequenceDiagram
    participant U as "Reader (USER/AUTHOR)"
    participant CS as "CommentService"
    participant DB as "SQL Server"
    participant EL as "CommentModerationEventListener (@Async)"
    participant AI as "Gemini (CommentModerationService)"

    U->>CS: "POST /api/comics/{id}/comments"
    CS->>DB: "Lưu Comment (status = PENDING)"
    CS-->>U: "201 Created (PENDING)"
    Note over DB,EL: "AFTER_COMMIT (commentModerationExecutor)"
    EL->>AI: "assess(content)"
    AI-->>EL: "decision, category, confidence"
    EL->>CS: "applyAiAssessment(commentId, content, assessment)"
    alt "APPROVE & NONE & confidence >= 0.85"
        CS->>DB: "status -> VISIBLE"
    else "AI flags a violation with confidence > 0.70"
        CS->>DB: "status -> REJECTED + hiddenReason"
    else "REVIEW / lỗi AI / confidence thấp"
        CS->>DB: "status -> REJECTED + reason that AI could not verify safety"
    end
```

- Khi cập nhật bình luận (`PATCH /api/comments/{id}`), trạng thái quay lại `PENDING` và kích hoạt lại luồng kiểm duyệt AI bất đồng bộ.
- `applyAiAssessment` kiểm tra lại bình luận vẫn ở `PENDING` và `content` không thay đổi trong lúc chờ AI tránh race condition.
- Comment có đánh giá vi phạm rõ ràng với confidence **trên 0.70** được tự động chuyển `REJECTED`. Không có hàng đợi thủ công: trường hợp AI chưa đủ chắc, trả `REVIEW` hoặc gặp lỗi cũng bị từ chối với lý do chưa thể xác minh an toàn. Việc từ chối chỉ áp dụng cho comment, không khóa tài khoản.

### Trợ lý Reader AI (`ReaderAiService` & `ReaderAiConversationService`)
- Endpoint `POST /api/reader/ai/chat` kiểm tra `SubscriptionAccessService.canUseReaderAi(username)` (gói `READER_AI` hoặc `CREATOR` còn hạn); nếu hết hạn/chưa mua trả `402 Payment Required`.
- [`ReaderAiConversationService`](../../backend/src/main/java/com/comichub/service/ReaderAiConversationService.java) lưu hội thoại theo từng user (`reader_ai_conversations`, `reader_ai_chat_messages`), nạp tối đa 8 tin nhắn gần nhất làm ngữ cảnh gửi AI; nếu gọi AI lỗi, tin nhắn user vừa lưu (và hội thoại mới tạo tự động nếu có) sẽ rollback.
- [`ReaderAiService`](../../backend/src/main/java/com/comichub/service/ReaderAiService.java):
  - Tối ưu chi phí: các câu chào ngắn (`hi`, `xin chao`, ...) trả lời ngay không gọi LLM; câu hỏi trùng tên thể loại truy vấn trực tiếp catalog `PUBLISHED` theo thể loại đó.
  - Ngược lại gửi tối đa 20 truyện `PUBLISHED` (sắp xếp theo `ratingAvg`, `publishedAt`, `id`) kèm lịch sử cho Spring AI `ChatClient`, đối chiếu `recommendedComicIds` với catalog thật và giới hạn tối đa 3 truyện gợi ý.

---

## 7. Thanh toán VNPay & Gói Thành viên (`PaymentService`, `VnPayGateway`)

- **Hai gói dịch vụ**:
  - `READER_AI` (kỳ hạn `1` hoặc `6` tháng): mở quyền dùng ComicHub AI.
  - `CREATOR` (kỳ hạn `1` tháng): mở quyền Creator Studio + AI, đồng thời tự động gán role `AUTHOR` trong `user_roles` khi thanh toán thành công.
- **Quy trình thanh toán & đối soát**:
  1. `startCheckout`: lấy giá từ cấu hình backend (không nhận giá từ client), tạo `PaymentOrder` trạng thái `PENDING` (hạn 15 phút) và URL VNPay `2.1.0` ký `HmacSHA512` (múi giờ `Asia/Ho_Chi_Minh`, `vnp_Amount = amountVnd * 100`).
  2. Callback trình duyệt (`/api/payments/vnpay/return`) và server-to-server IPN (`/api/payments/vnpay/ipn`) cùng đi qua `processVnPayCallback`: xác minh chữ ký bằng `MessageDigest.isEqual`, kiểm tra `vnp_TmnCode`, khóa bi quan `PaymentOrder` theo `txnRef`, kiểm tra khớp số tiền & `VND`, chuyển `PAID` (nếu `vnp_ResponseCode == "00"` và `vnp_TransactionStatus == "00"`) hoặc `FAILED`. Xử lý idempotent nếu đơn đã kết thúc trước đó.
  3. Đối soát chủ động (`POST /api/payments/orders/{txnRef}/check`): gọi VNPay `querydr` API, xác minh chữ ký phản hồi dạng pipe-delimited (`|`), đúng `txnRef`, `vnp_ResponseCode == "00"`, `vnp_TransactionStatus == "00"` và khớp số tiền mới kích hoạt gói.
  4. `activateSubscription`: khóa bi quan `(user_id, plan_code)` trên `subscriptions`; nếu gói còn hạn sẽ cộng dồn tháng từ `expiresAt` cũ, nếu đã hết hạn/chưa có sẽ tính từ `now`.

---

## 8. Tương tác người đọc, Thông báo & Phân tích Quản trị

- **Follow & Notification (`FollowService`, `NotificationService`)**:
  - Hỗ trợ follow `COMIC` (`PUBLISHED`) hoặc `CREATOR` (`ACTIVE` có role `AUTHOR`, cấm tự follow). Mỗi follow có cờ `notifyEnabled` (mặc định `true`).
  - Khi `ADMIN` publish một chapter mới, `NotificationService.createForPublishedChapter` gộp danh sách follower của comic và follower của tác giả (có `notifyEnabled = true`, loại trừ chính tác giả) để tạo thông báo `NEW_CHAPTER`.
- **Rating (`RatingService`)**: mỗi user 1 rating cho 1 truyện `PUBLISHED` (khóa bi quan `Comic` khi upsert, cấm tác giả tự chấm truyện mình), tính lại `ratingAvg` và `ratingCount`.
- **Reading History (`ReadingHistoryService`)**: lưu một bản ghi tiến độ gần nhất (`chapter_id`, `last_page_number`) cho mỗi cặp `(user_id, comic_id)`, xác thực chapter `PUBLISHED` và trang tồn tại.
- **Report (`ReportService`)**: báo cáo `COMIC`/`CHAPTER`/`COMMENT` đang public -> trạng thái `OPEN` -> `IN_PROGRESS` -> `RESOLVED`/`REJECTED` (bắt buộc `resolutionNote` khi kết thúc; cấm moderator tự xử lý report do mình tạo).
- **Dashboard & Analytics (`AdminDashboardService`, `AdminAnalyticsService`, `ModerationLogService`)**: đếm hàng đợi kiểm duyệt, tổng hợp doanh thu đơn `PAID`, tăng trưởng đăng ký user theo kỳ (`TODAY`, `LAST_7_DAYS`, `LAST_30_DAYS`), số thuê bao active theo gói và thống kê chi tiêu từng user có phân trang & tìm kiếm.
