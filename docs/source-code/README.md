# ComicHub — Tài liệu Mã nguồn Hệ thống

Tài liệu này mô tả toàn diện mã nguồn hiện tại của dự án **ComicHub** trên cả ba lớp **Backend** (`backend/src`), **Frontend** (`frontend/src`) và **Database** (`database/`), dựa trên mã nguồn thực tế trong repository.

> **Lưu ý về tài liệu nhóm cũ:** Thư mục [`docs/team/`](../team/00-TEAM-PLAN.md) lưu giữ kế hoạch, quy tắc phối hợp và kiểm kê giai đoạn đầu. Bộ tài liệu trong `docs/source-code/` phản ánh trạng thái mã nguồn đã triển khai hiện tại.

---

## Mục lục tài liệu

| Tài liệu | Nội dung chính |
|---|---|
| [README.md](./README.md) | Tổng quan kiến trúc, tech stack, cấu trúc thư mục, cấu hình môi trường và danh sách file khung (stub) |
| [database.md](./database.md) | Schema SQL Server (27 bảng), sơ đồ ER, vai trò (`roles`), 10 file migration, seed và script import |
| [backend-architecture.md](./backend-architecture.md) | Kiến trúc phân lớp Spring Boot, Security/JWT/OAuth2, Exception handling, lưu trữ S3/Local, AI, VNPay và các luồng nghiệp vụ |
| [backend-api.md](./backend-api.md) | Danh mục đầy đủ REST API của 22 controller đang hoạt động, quyền truy cập RBAC/gói dịch vụ và DTO |
| [frontend.md](./frontend.md) | Kiến trúc React + TypeScript, `apiClient` (refresh token lock), bảng route & guard, layout, pages, components và types |

---

## 1. Tổng quan & Công nghệ sử dụng

| Thành phần | Công nghệ / Phiên bản (theo cấu hình repo) | Điểm khởi chạy / Cấu hình |
|---|---|---|
| **Backend** | Java 21, Spring Boot `4.1.1` (WebMVC, Data JPA, Security, OAuth2 Client, Mail, Validation), Spring AI `2.0.0` (`spring-ai-starter-model-google-genai`), `jjwt` `0.13.0`, MapStruct `1.6.3`, Lombok, AWS SDK S3 (`2.58.0`), Springdoc OpenAPI UI `3.1.1` | [`backend/pom.xml`](../../backend/pom.xml), [`BackendApplication.java`](../../backend/src/main/java/com/comichub/BackendApplication.java) |
| **Frontend** | React `19.2.8`, TypeScript `~6.0.2`, Vite `8.3.0`, React Router `7.18.4`, Axios `1.20.0` | [`frontend/package.json`](../../frontend/package.json), [`frontend/src/main.tsx`](../../frontend/src/main.tsx) |
| **Database** | Microsoft SQL Server (`mssql-jdbc`), JPA `ddl-auto=validate` | [`database/schema/Create_Tables.sql`](../../database/schema/Create_Tables.sql), [`Setup_ComicHub_Local.sql`](../../database/schema/Setup_ComicHub_Local.sql) |
| **Lưu trữ ảnh** | AWS S3 private bucket (presigned GET URL) hoặc thư mục local (`../uploads`) cho bìa và trang truyện; Avatar người dùng dùng S3 | [`ChapterImageStorageService.java`](../../backend/src/main/java/com/comichub/service/ChapterImageStorageService.java), [`UserAvatarService.java`](../../backend/src/main/java/com/comichub/service/UserAvatarService.java) |
| **AI & Thanh toán** | Google GenAI (Gemini, mặc định `gemini-3.8-flash`) qua Spring AI; VNPay (`HmacSHA512`, hỗ trợ Return/IPN/QueryDR) | [`ReaderAiService.java`](../../backend/src/main/java/com/comichub/service/ReaderAiService.java), [`VnPayGateway.java`](../../backend/src/main/java/com/comichub/service/VnPayGateway.java) |

---

## 2. Kiến trúc tổng thể

```mermaid
flowchart LR
    Browser["Trình duyệt (React SPA)"] -->|"/api/* (JWT Bearer)"| API["Spring Boot REST API"]
    Browser -->|"OAuth2 Redirect"| OAuth["Google / Facebook OAuth2"]
    OAuth -->|"Callback /login/oauth2/code/*"| API
    Browser -->|"VNPay Redirect"| VNPay["VNPay Sandbox / Gateway"]
    VNPay -->|"Return URL & IPN"| API

    API -->|"JPA / Hibernate (validate)"| DB[("SQL Server (27 bảng)")]
    API -->|"S3 Presigned URL / Upload"| S3["AWS S3 Private Bucket"]
    API -->|"Mode local"| LocalFS["Thư mục uploads/local"]
    API -->|"Spring AI ChatClient"| Gemini["Google GenAI (Gemini)"]
    API -->|"SMTP (Spring Mail)"| Mail["Mail Server"]
    API -->|"QueryDR"| VNPay
```

### Luồng phát triển local
- Vite dev server ([`frontend/vite.config.ts`](../../frontend/vite.config.ts)) proxy mọi request `/api` tới `http://localhost:8080`.
- Khi chạy tách origin, frontend đọc `VITE_API_BASE_URL` (hoặc `VITE_API_URL`) trong [`apiClient.ts`](../../frontend/src/services/api/apiClient.ts), còn backend đọc `app.cors.allowed-origin-patterns` trong [`CorsConfig.java`](../../backend/src/main/java/com/comichub/config/CorsConfig.java).

---

## 3. Cấu trúc thư mục mã nguồn

```text
WebComic/
├── backend/
│   ├── pom.xml
│   ├── postman/                              # Postman collection & environment
│   └── src/
│       ├── main/java/com/comichub/
│       │   ├── BackendApplication.java       # @SpringBootApplication + @EnableJpaAuditing
│       │   ├── config/                       # Security, CORS, S3, OAuth2, Password, Async
│       │   ├── controller/                   # 22 REST controllers + 2 stub files
│       │   ├── dto/                          # Request/Response DTO theo domain (admin, ai, auth, ...)
│       │   ├── entity/                       # 27 JPA entities ánh xạ 1-1 với SQL Server
│       │   ├── exception/                    # GlobalExceptionHandler (ProblemDetail RFC 7807) & custom exceptions
│       │   ├── mapper/                       # MapStruct mappers
│       │   ├── repository/                   # Spring Data JPA repositories & projections
│       │   ├── security/                     # JwtService, JwtAuthenticationFilter, CustomUserDetailsService, OAuth handlers
│       │   ├── service/                      # Business logic, ownership, state transitions, AI, VNPay, storage
│       │   └── utils/                        # Stub files (CurrentUser, PageUtils)
│       ├── main/resources/
│       │   └── application.properties
│       └── test/java/com/comichub/           # 40 file unit & integration tests
│
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── main.tsx & App.tsx                # Khởi tạo React & AuthProvider
│       ├── index.css, App.css, theme.css     # Dark-mode theme tokens & layout styles
│       ├── context/                          # AuthContext & auth-context.ts
│       ├── hooks/                            # useAuth (+ 3 stub files)
│       ├── layouts/                          # ReaderLayout, WorkspaceLayout (+ 2 stub layouts)
│       ├── routes/                           # AppRoutes & inline guards (+ 2 stub guards)
│       ├── services/api/                     # apiClient (Axios + refresh lock) & 17 API modules
│       ├── components/                       # admin/, auth/, common/, reader/ (+ ui/ stubs)
│       ├── pages/                            # auth/, reader/, creator/, admin/
│       ├── types/                            # TypeScript interfaces khớp DTO backend
│       └── utils/                            # authRoutes.ts, media.ts
│
├── database/
│   ├── schema/                               # Create_Tables.sql, Setup_ComicHub_Local.sql
│   ├── migration/                            # 001..010 schema evolution scripts
│   ├── seed/                                 # Roles, demo users/comics/engagement & SeedAndyComics20.ps1
│   └── scripts/                              # Import-LocalComicsToServer.ps1
│
└── docs/
    ├── team/                                 # Tài liệu quy trình & kiểm kê ban đầu
    └── source-code/                          # Bộ tài liệu mã nguồn hiện tại
```

---

## 4. Cấu hình biến môi trường

Backend nạp `.env` qua `spring.config.import=optional:file:.env[.properties],optional:file:../.env[.properties]` trong [`application.properties`](../../backend/src/main/resources/application.properties). Tham khảo mẫu tại [`.env.example`](../../.env.example):

| Nhóm cấu hình | Biến môi trường chính | Mặc định / Ghi chú |
|---|---|---|
| **Database** | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` | `localhost:1433`, `ddl-auto=validate`, `open-in-view=false` |
| **JWT** | `JWT_SECRET`, `JWT_EXPIRATION_MS`, `JWT_REFRESH_EXPIRATION_MS` | `JWT_SECRET` là Base64 tối thiểu 32 bytes; access `3600000` (1h), refresh `604800000` (7 ngày) |
| **CORS & Frontend** | `CORS_ALLOWED_ORIGIN_PATTERNS`, `FRONTEND_URL` | CORS mặc định `http://localhost:[*],http://127.0.0.1:[*]`; `FRONTEND_URL=http://localhost:5173` |
| **Upload & Storage** | `CHAPTER_IMAGE_STORAGE_MODE`, `CHAPTER_IMAGE_STORAGE_DIR`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_S3_PRESIGNED_URL_EXPIRATION_SECONDS`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | `mode` nhận `s3` (mặc định) hoặc `local` (`../uploads`); multipart tối đa `10MB`/file, `50MB`/request |
| **Spring Mail** | `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM`, `EMAIL_VERIFICATION_EXPIRY_MINUTES`, `PASSWORD_RESET_EXPIRY_MINUTES` | Port `587`; verification `1440` phút (24h), reset `30` phút |
| **OAuth2** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | Chỉ đăng ký provider khi cả client-id và client-secret không rỗng |
| **VNPay & Gói** | `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_PAYMENT_URL`, `VNPAY_RETURN_URL`, `VNPAY_QUERY_URL`, `VNPAY_SERVER_IP_ADDR`, `VNPAY_READER_AI_PRICE_VND`, `VNPAY_READER_AI_SIX_MONTH_PRICE_VND`, `VNPAY_CREATOR_PRICE_VND` | Giá mặc định `0` (khóa checkout cho tới khi cấu hình giá > 0 và đủ thông tin merchant) |
| **AI (Gemini)** | `AI_ENABLED`, `SPRING_AI_MODEL_CHAT`, `GOOGLE_AI_API_KEY`, `GOOGLE_AI_MODEL`, `COMMENT_MODERATION_AI_ENABLED`, `COMIC_MODERATION_AI_ENABLED` | `AI_ENABLED=false`, `SPRING_AI_MODEL_CHAT=none`, model mặc định `gemini-3.8-flash` |

---

## 5. Các file khung (Placeholder / Stub) còn trong repo

Một số file được tạo sẵn từ khung ban đầu nhưng hiện không chứa logic thực thi (chức năng tương ứng đã nằm ở module khác):

- **Backend**:
  - `config/MapperConfig.java`, `config/UploadConfig.java` (file rỗng 0 byte)
  - `controller/FileUploadController.java`, `controller/ModerationController.java` (chỉ có comment khung; upload nằm ở `UserController`/`ComicController`/`ChapterPageController`/`ChapterRevisionController`, moderation nằm ở `ComicModerationController`)
  - `service/ModerationService.java` (chỉ có comment khung)
  - `utils/CurrentUser.java`, `utils/PageUtils.java` (chỉ có comment khung)
- **Frontend**:
  - `routes/ProtectedRoute.tsx`, `routes/RoleRoute.tsx` (guard thực tế nằm inline trong [`AppRoutes.tsx`](../../frontend/src/routes/AppRoutes.tsx))
  - `layouts/AdminLayout.tsx`, `layouts/CreatorLayout.tsx` (đã hợp nhất vào [`WorkspaceLayout.tsx`](../../frontend/src/layouts/WorkspaceLayout.tsx))
  - `hooks/useComics.ts`, `hooks/useDebounce.ts`, `hooks/usePagination.ts`
  - `services/api/uploadApi.ts`
  - `components/common/ConfirmDialog.tsx`, `components/ui/Avatar.tsx`, `components/ui/Button.tsx`, `components/ui/Input.tsx`, `components/ui/Modal.tsx`
  - `pages/auth/ForgotPasswordPage.tsx` (route `/forgot-password` dùng [`PasswordResetPage.tsx`](../../frontend/src/pages/auth/PasswordResetPage.tsx))
  - `types/api.ts`, `types/category.ts`, `types/comment.ts`, `types/rating.ts`, `types/report.ts`, `types/user.ts` (types thực tế đặt trong `comic.ts`, `social.ts`, `auth.ts`, `admin.ts`)
