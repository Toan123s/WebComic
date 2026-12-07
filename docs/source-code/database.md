# Tài liệu Database (`database/`)

Database sử dụng **Microsoft SQL Server** với chế độ kiểm tra schema `spring.jpa.hibernate.ddl-auto=validate`. Mọi thay đổi bảng/cột đều được quản lý bằng SQL scripts trong thư mục [`database/`](../../database/).

---

## 1. Script khởi tạo Schema (`database/schema/`)

| File | Mục đích & Hành vi |
|---|---|
| [`Create_Tables.sql`](../../database/schema/Create_Tables.sql) | Script reset cho môi trường dev: thực thi trên `USE comichub;`, chạy `DROP TABLE IF EXISTS` cho 24 bảng (lưu ý: chưa liệt kê `account_action_tokens`, `social_accounts`, `oauth_login_codes` trong khối `DROP`), sau đó tạo đủ **27 bảng** và các index. *(Không chạy lại trên DB có dữ liệu thật).* |
| [`Setup_ComicHub_Local.sql`](../../database/schema/Setup_ComicHub_Local.sql) | Script cài đặt local không phá hủy dữ liệu: tự tạo database `[comichub]` nếu chưa tồn tại, tạo idempotent toàn bộ **27 bảng** + index giống `Create_Tables.sql`, và seed sẵn 4 role mặc định vào bảng `roles`. |

---

## 2. Sơ đồ quan hệ tổng thể (27 bảng)

```mermaid
erDiagram
    users ||--o{ user_roles : "has"
    roles ||--o{ user_roles : "assigned_to"
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ account_action_tokens : "owns"
    users ||--o{ social_accounts : "links"
    users ||--o{ oauth_login_codes : "issues"
    users ||--o{ subscriptions : "holds"
    users ||--o{ payment_orders : "pays"
    users ||--o{ reader_ai_conversations : "chats"
    reader_ai_conversations ||--o{ reader_ai_chat_messages : "contains"

    users ||--o{ comics : "authors"
    comics ||--o{ comic_revisions : "edits"
    comics ||--o{ comic_categories : "tagged"
    categories ||--o{ comic_categories : "groups"
    comics ||--o{ chapters : "has"
    chapters ||--o{ chapter_pages : "pages"
    chapters ||--o{ chapter_revisions : "revises"
    chapter_revisions ||--o{ chapter_revision_pages : "snapshot_pages"

    users ||--o{ comments : "writes"
    comics ||--o{ comments : "receives"
    chapters ||--o{ comments : "optional_target"
    users ||--o{ ratings : "rates"
    comics ||--o{ ratings : "rated_by"
    users ||--o{ bookmarks : "saves"
    comics ||--o{ bookmarks : "bookmarked_in"
    users ||--o{ follows : "follows"
    comics ||--o{ follows : "followed_comic"
    users ||--o{ notifications : "notified"
    chapters ||--o{ notifications : "triggers"
    users ||--o{ reading_history : "tracks"
    comics ||--o{ reading_history : "read_in"
    chapters ||--o{ reading_history : "last_chapter"

    users ||--o{ reports : "submits"
    comics ||--o{ moderation_logs : "audited_by"
    chapters ||--o{ moderation_logs : "optional_chapter"
```

---

## 3. Chi tiết 27 bảng theo nhóm nghiệp vụ

### Nhóm 1: Tài khoản, Xác thực, Thanh toán & Reader AI

| Bảng | Khóa chính | Cột & Ràng buộc quan trọng | Index |
|---|---|---|---|
| `users` | `id` (`BIGINT IDENTITY`) | `username` (`NVARCHAR(50)`, UNIQUE), `email` (`NVARCHAR(100)`, UNIQUE), `password_hash`, `display_name`, `avatar_url`, `bio`, `status` (`ACTIVE`/`BANNED`/`INACTIVE`, default `ACTIVE`), `email_verified` (`BIT`, default `1`), `last_login_at`, `created_at`, `updated_at` | — |
| `roles` | `id` (`INT IDENTITY`) | `name` (`VARCHAR(30)`, UNIQUE), `description` (`NVARCHAR(200)`) | — |
| `user_roles` | `(user_id, role_id)` | FK `user_id` -> `users(id)` (`ON DELETE CASCADE`), FK `role_id` -> `roles(id)`, `assigned_at` | — |
| `refresh_tokens` | `id` (`BIGINT IDENTITY`) | FK `user_id` -> `users(id)` (`CASCADE`), `token` (`VARCHAR(255)`, UNIQUE — lưu SHA-256 hex), `expires_at`, `revoked` (default `0`) | `IX_refresh_tokens_user_id` |
| `account_action_tokens` | `id` (`BIGINT IDENTITY`) | FK `user_id` -> `users(id)` (`CASCADE`), `token_hash` (`CHAR(64)`, UNIQUE), `token_type` (`EMAIL_VERIFICATION`/`PASSWORD_RESET`), `expires_at`, `consumed_at` | `IX_account_action_tokens_user_type` |
| `social_accounts` | `id` (`BIGINT IDENTITY`) | FK `user_id` -> `users(id)` (`CASCADE`), `provider` (`GOOGLE`/`FACEBOOK`), `provider_user_id`; UNIQUE `(provider, provider_user_id)` và `(user_id, provider)` | — |
| `oauth_login_codes` | `id` (`BIGINT IDENTITY`) | FK `user_id` -> `users(id)` (`CASCADE`), `code_hash` (`CHAR(64)`, UNIQUE), `expires_at`, `consumed_at` | `IX_oauth_login_codes_expiry` |
| `subscriptions` | `id` (`BIGINT IDENTITY`) | FK `user_id` -> `users(id)` (`CASCADE`), `plan_code` (`READER_AI`/`CREATOR`), `status` (`ACTIVE`/`CANCELLED`/`EXPIRED`), `starts_at`, `expires_at`, `updated_at`; UNIQUE `(user_id, plan_code)` | `IX_subscriptions_access` |
| `payment_orders` | `id` (`BIGINT IDENTITY`) | FK `user_id` -> `users(id)` (`CASCADE`), `txn_ref` (`VARCHAR(64)`, UNIQUE), `plan_code` (`READER_AI`/`CREATOR`), `amount_vnd > 0`, `duration_months` (`READER_AI`: `1`/`6`; `CREATOR`: `1`), `status` (`PENDING`/`PAID`/`FAILED`), `gateway_transaction_no`, `response_code`, `transaction_status`, `expires_at`, `paid_at` | `IX_payment_orders_user_created` |
| `reader_ai_conversations` | `id` (`BIGINT IDENTITY`) | FK `user_id` -> `users(id)` (`CASCADE`), `title` (`NVARCHAR(120)`), `created_at`, `updated_at` | `IX_reader_ai_conversations_user_updated` |
| `reader_ai_chat_messages` | `id` (`BIGINT IDENTITY`) | FK `conversation_id` -> `reader_ai_conversations(id)` (`CASCADE`), `role` (`USER`/`ASSISTANT`), `content` (`NVARCHAR(MAX)`), `recommended_comic_ids` (`NVARCHAR(500)`), `created_at` | `IX_reader_ai_chat_messages_conversation` |

### Nhóm 2: Truyện, Thể loại, Chương & Revision

| Bảng | Khóa chính | Cột & Ràng buộc quan trọng | Index |
|---|---|---|---|
| `comics` | `id` (`BIGINT IDENTITY`) | FK `author_id` -> `users(id)`, FK `reviewed_by` -> `users(id)`, `title` (`NVARCHAR(200)`), `slug` (`VARCHAR(220)`, UNIQUE), `description` (`NVARCHAR(MAX)`), `cover_url`, `moderation_status` (`DRAFT`/`PENDING`/`APPROVED`/`REJECTED`/`PUBLISHED`, default `DRAFT`), `publication_status` (`ONGOING`/`COMPLETED`/`HIATUS`, default `ONGOING`), `reject_reason`, `submitted_at`, `reviewed_at`, `published_at`, `view_count`, `rating_avg` (`DECIMAL(3,2)`), `rating_count`, `is_deleted` (default `0`) | `IX_comics_author_id`, `IX_comics_status_published` |
| `comic_revisions` | `id` (`BIGINT IDENTITY`) | FK `comic_id` -> `comics(id)` (`CASCADE`), FK `submitted_by`, FK `reviewed_by`, `title`, `description`, `cover_url`, `publication_status` (`ONGOING`/`COMPLETED`/`HIATUS`), `status` (`PENDING`/`APPROVED`/`REJECTED`, default `PENDING`), `reject_reason`, `submitted_at`, `reviewed_at` | Filtered UNIQUE `UX_comic_revisions_pending_comic` `(comic_id) WHERE status = 'PENDING'` |
| `categories` | `id` (`INT IDENTITY`) | `name` (`NVARCHAR(50)`, UNIQUE), `slug` (`VARCHAR(60)`, UNIQUE), `description` (`NVARCHAR(300)`), `created_at` | — |
| `comic_categories` | `(comic_id, category_id)` | FK `comic_id` -> `comics(id)` (`CASCADE`), FK `category_id` -> `categories(id)` (`CASCADE`) | `IX_comic_categories_category` |
| `chapters` | `id` (`BIGINT IDENTITY`) | FK `comic_id` -> `comics(id)` (`CASCADE`), FK `reviewed_by`, `chapter_number` (`DECIMAL(6,1)`), UNIQUE `(comic_id, chapter_number)`, `title`, `status` (`DRAFT`/`PENDING`/`APPROVED`/`REJECTED`/`PUBLISHED`, default `DRAFT`), `reject_reason`, `page_count`, `view_count`, `published_at`, `is_deleted` (default `0`) | `IX_chapters_comic_id` |
| `chapter_pages` | `id` (`BIGINT IDENTITY`) | FK `chapter_id` -> `chapters(id)` (`CASCADE`), `page_number`, UNIQUE `(chapter_id, page_number)`, `image_url` (`NVARCHAR(500)` — lưu storage key), `width`, `height`, `file_size`, `created_at` | — |
| `chapter_revisions` | `id` (`BIGINT IDENTITY`) | FK `chapter_id` -> `chapters(id)` (`CASCADE`), FK `submitted_by`, FK `reviewed_by`, `chapter_number` (`DECIMAL(6,1)`), `title`, `status` (`DRAFT`/`PENDING`/`APPROVED`/`REJECTED`, default `DRAFT`), `reject_reason`, `submitted_at`, `reviewed_at` | Filtered UNIQUE `UX_chapter_revisions_active_chapter` `(chapter_id) WHERE status IN ('DRAFT', 'PENDING')` |
| `chapter_revision_pages` | `id` (`BIGINT IDENTITY`) | FK `revision_id` -> `chapter_revisions(id)` (`CASCADE`), `page_number`, UNIQUE `(revision_id, page_number)`, `image_url`, `width`, `height`, `file_size`, `uploaded_for_revision` (`BIT`, default `0`) | — |

### Nhóm 3: Tương tác người đọc

| Bảng | Khóa chính | Cột & Ràng buộc quan trọng | Index |
|---|---|---|---|
| `comments` | `id` (`BIGINT IDENTITY`) | FK `user_id`, FK `comic_id` (`CASCADE`), FK `chapter_id`, FK `parent_id` (self-FK), FK `hidden_by`, `content` (`NVARCHAR(1000)`), `status` (`PENDING`/`VISIBLE`/`REJECTED`/`HIDDEN`/`DELETED`, default `PENDING`), `hidden_reason` (`NVARCHAR(300)`) | `IX_comments_comic_created`, `IX_comments_chapter_id`, `IX_comments_parent_id`, `IX_comments_user_id` |
| `ratings` | `id` (`BIGINT IDENTITY`) | FK `user_id` (`CASCADE`), FK `comic_id` (`CASCADE`), `score` (`TINYINT`, `1..5`), `review` (`NVARCHAR(300)`), UNIQUE `(user_id, comic_id)` | `IX_ratings_comic_id` |
| `bookmarks` | `id` (`BIGINT IDENTITY`) | FK `user_id` (`CASCADE`), FK `comic_id` (`CASCADE`), UNIQUE `(user_id, comic_id)`, `created_at` | `IX_bookmarks_user_id` |
| `follows` | `id` (`BIGINT IDENTITY`) | FK `user_id` (`CASCADE`), `target_type` (`COMIC`/`CREATOR`), FK `comic_id` (`CASCADE`), FK `creator_id` -> `users(id)`, `notify_enabled` (default `1`); `CK_follows_target` buộc đúng 1 trong 2 cột target khác NULL | Filtered UNIQUE `UX_follows_user_comic`, `UX_follows_user_creator`; `IX_follows_comic_id`, `IX_follows_creator_id` |
| `notifications` | `id` (`BIGINT IDENTITY`) | FK `user_id` (`CASCADE`), FK `chapter_id` (`CASCADE`), `type` (`NEW_CHAPTER`), `created_at`, `read_at`; UNIQUE `(user_id, chapter_id)` | `IX_notifications_user_read_created` |
| `reading_history` | `id` (`BIGINT IDENTITY`) | FK `user_id` (`CASCADE`), FK `comic_id` (`CASCADE`), FK `chapter_id`, `last_page_number` (default `1`), `read_at`; UNIQUE `(user_id, comic_id)` | `IX_reading_history_user_at` |

### Nhóm 4: Báo cáo & Nhật ký kiểm duyệt

| Bảng | Khóa chính | Cột & Ràng buộc quan trọng | Index |
|---|---|---|---|
| `reports` | `id` (`BIGINT IDENTITY`) | FK `reporter_id`, FK `handled_by`, `target_type` (`COMIC`/`CHAPTER`/`COMMENT`), `target_id`, `reason` (`SPAM`/`INAPPROPRIATE`/`COPYRIGHT`/`OTHER`), `description` (`NVARCHAR(500)`), `status` (`OPEN`/`IN_PROGRESS`/`RESOLVED`/`REJECTED`, default `OPEN`), `handled_at`, `resolution_note` (`NVARCHAR(500)`) | `IX_reports_status`, `IX_reports_target` |
| `moderation_logs` | `id` (`BIGINT IDENTITY`) | FK `comic_id` (`CASCADE`), FK `chapter_id`, FK `moderator_id`, `action` (`APPROVE`/`REJECT`/`PUBLISH`), `note` (`NVARCHAR(500)`), `created_at` | `IX_moderation_logs_comic` |

---

## 4. Vai trò mặc định (`database/seed/Roles.sql`)

| Role | Mô tả | Ghi chú |
|---|---|---|
| `USER` | Người dùng thường: comment, rating, bookmark, follow, report | Role mặc định khi đăng ký |
| `AUTHOR` | Tác giả: tạo và quản lý truyện/chapter của mình | Các thao tác ghi/sửa ở Studio còn kiểm tra thêm gói `CREATOR` còn hạn |
| `MODERATOR` | Kiểm duyệt truyện, revision, bình luận và xử lý report | Không có quyền publish hoặc quản trị user/role |
| `ADMIN` | Quản trị toàn hệ thống, publish truyện/chapter, analytics | Hệ thống chặn gỡ/khóa/xóa `ADMIN` cuối cùng đang hoạt động |

*Lưu ý:* `Guest` là trạng thái chưa đăng nhập, không có bản ghi trong bảng `roles`.

---

## 5. Lịch sử Migration (`database/migration/`)

Tất cả 10 migration viết theo dạng idempotent (kiểm tra `IF OBJECT_ID` / `IF COL_LENGTH`) để nâng cấp các DB tạo trước đó, và đã được hợp nhất vào `Create_Tables.sql` và `Setup_ComicHub_Local.sql`:

| File | Thay đổi chính |
|---|---|
| `001_Create_Comic_Revisions.sql` | Tạo bảng `comic_revisions` và filtered unique index `UX_comic_revisions_pending_comic`. |
| `002_Allow_Moderation_Publish_Action.sql` | Cập nhật `CK_moderation_logs_action` cho phép giá trị `'PUBLISH'`. |
| `003_Create_Chapter_Revisions.sql` | Tạo bảng `chapter_revisions`, `chapter_revision_pages` và `UX_chapter_revisions_active_chapter`. |
| `004_allow_comment_moderation_status` | *(Không có đuôi `.sql`)* Cập nhật `CK_comments_status` (`PENDING`, `VISIBLE`, `REJECTED`, `HIDDEN`, `DELETED`) và default `'PENDING'`. |
| `005_report_moderation_workflow.sql` | Chuyển bản ghi `DISMISSED` cũ sang `REJECTED`, cập nhật `CK_reports_status` (`OPEN`, `IN_PROGRESS`, `RESOLVED`, `REJECTED`). |
| `006_follow_and_in_app_notifications.sql` | Mở rộng `follows` hỗ trợ `target_type` (`COMIC`/`CREATOR`), `creator_id`, filtered unique indexes; tạo bảng `notifications`. |
| `007_account_auth_social_email.sql` | Thêm `users.email_verified` (default `1`); tạo `account_action_tokens`, `social_accounts`, `oauth_login_codes`. |
| `008_subscription_payments.sql` | Tạo bảng `subscriptions` và `payment_orders`. |
| `009_payment_order_duration.sql` | Thêm `payment_orders.duration_months` (default `1`) và `CK_payment_orders_duration_months` (`READER_AI`: 1 hoặc 6; `CREATOR`: 1). |
| `010_reader_ai_chat_history.sql` | Tạo bảng `reader_ai_conversations` và `reader_ai_chat_messages`. |

---

## 6. Seed dữ liệu & Script tiện ích

### Thư mục `database/seed/`
- [`Roles.sql`](../../database/seed/Roles.sql): Seed 4 role cơ bản.
- [`ReaderDemoUsers.sql`](../../database/seed/ReaderDemoUsers.sql): Tạo 3 tài khoản dev (`demo_author`, `demo_reader`, `demo_moderator`).
- [`ReaderDemo.sql`](../../database/seed/ReaderDemo.sql): Seed 3 thể loại, 2 truyện đã xuất bản kèm chapter, revision bị từ chối, bình luận, đánh giá, bookmark, follow, notification, lịch sử đọc, report và moderation log.
- [`AndyComics20.sql`](../../database/seed/AndyComics20.sql) & [`SeedAndyComics20.ps1`](../../database/seed/SeedAndyComics20.ps1): Seed truyện *Andy Comics #20 (June 1948)* (1 chapter, 52 trang ảnh local dưới `uploads/local/chapters/...` và bìa dưới `uploads/local/covers/...`) cho tác giả `studio.demo`.
- [`ReaderEngagementDemo.sql`](../../database/seed/ReaderEngagementDemo.sql): Tạo 12 reader mẫu (`sample_reader_01`..`12`) kèm comment, rating, reading history cho truyện *Andy Comics #20*.
- [`CreatorAccountsDemo.sql`](../../database/seed/CreatorAccountsDemo.sql): Tạo 6 tài khoản creator mẫu (`creator_sample_01`..`06`) có role `USER` + `AUTHOR` và gói `CREATOR` `ACTIVE` 365 ngày.

### Thư mục `database/scripts/`
- [`Import-LocalComicsToServer.ps1`](../../database/scripts/Import-LocalComicsToServer.ps1): Script PowerShell đọc các truyện lưu ảnh kiểu `local/` từ SQL Server cục bộ và `uploads/local/...`, đăng nhập tài khoản tác giả lên backend đích qua `/api/auth/login`, kiểm tra gói `CREATOR` qua `/api/subscriptions/me`, tạo truyện/gắn thể loại/upload bìa/tạo chapter/upload trang theo lô <= 45 MB (có lưu state resume tại `uploads/.comic-import-state.json`), rồi gọi `POST /api/comics/{id}/submit` để đưa vào hàng đợi duyệt. Mặc định chạy ở chế độ dry-run nếu không truyền `-Execute`.
