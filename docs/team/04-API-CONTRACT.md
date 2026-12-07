# 04 — API Contract

## 1. Trạng thái endpoint
Các endpoint dưới đây là tham khảo/đề xuất, **không khẳng định đã triển khai hoặc đã chốt**. Kiểm tra controller hiện có trước khi thêm. Gắn trạng thái:
- `EXISTS`: có trong code, vẫn cần test.
- `AGREED`: contract đã chốt nhưng chưa triển khai.
- `IMPLEMENTED`: đã có code; cần xác minh tích hợp và test với môi trường thật.
- `PROPOSED`: cần review.
- `DEFERRED`: để giai đoạn sau.

## 2. Quy tắc chung
- Base path đề xuất `/api`.
- Chốt method, path, request, response, status code, authentication, role và ownership trước tích hợp.
- Lấy user hiện tại từ principal; không nhận user identity từ body khi không cần.
- Field/ID phải khớp DTO, Entity và SQL Server.
- Nếu code hiện có khác đề xuất, không tự phá tương thích; cập nhật contract sau khi thống nhất.
- RBAC chỉ dùng role `USER`, `AUTHOR`, `MODERATOR`, `ADMIN` từ database; mọi route không được liệt kê public đều yêu cầu đăng nhập. Ma trận mapping route thực tế: [06-RBAC-MATRIX.md](./06-RBAC-MATRIX.md).

Frontend Reader gọi các API đã triển khai trong tài liệu này. Khi chạy Vite local, `/api` được proxy tới `http://localhost:8080`; khi frontend và backend khác origin, cấu hình `VITE_API_BASE_URL` cho frontend và `app.cors.allowed-origin-patterns` cho backend. CORS chỉ cho phép các origin được cấu hình và không bật credential cookies; access token gửi qua header `Authorization`.

## 3. Auth
| Method | Endpoint | Mục đích/trạng thái |
|---|---|---|
| POST | `/api/auth/login` | IMPLEMENTED — public; đăng nhập và cấp access + refresh token |
| POST | `/api/users` | IMPLEMENTED — public registration; server luôn gán role `USER`, không nhận role từ client |
| POST | `/api/auth/refresh` | IMPLEMENTED — public; nhận refresh token hiện tại, rotate và cấp cặp token mới |
| POST | `/api/auth/logout` | IMPLEMENTED — cần access token; thu hồi refresh token của đúng user/phiên hiện tại |
| POST | `/api/auth/change-password` | IMPLEMENTED — cần đăng nhập; xác minh mật khẩu hiện tại, đổi mật khẩu và rotate token; thu hồi các refresh session cũ |
| POST | `/api/auth/email/verify` | IMPLEMENTED — xác minh email bằng token một lần |
| POST | `/api/auth/email/verification/resend` | IMPLEMENTED — gửi lại link xác minh, không tiết lộ email có tài khoản hay không |
| POST | `/api/auth/password-reset/request` | IMPLEMENTED — gửi link reset qua Spring Mail; response không tiết lộ email có tài khoản hay không |
| POST | `/api/auth/password-reset/confirm` | IMPLEMENTED — reset token hết hạn sau 30 phút; thu hồi refresh token cũ và gửi email thông báo |
| GET | `/api/auth/oauth/providers` | IMPLEMENTED — trả danh sách Google/Facebook đã cấu hình |
| POST | `/api/auth/oauth/exchange` | IMPLEMENTED — đổi mã OAuth dùng một lần, hạn 2 phút, lấy JWT; JWT không đặt trong URL |

Login request gồm `usernameOrEmail` và `password`. Refresh/logout request gồm `refreshToken`. Đổi mật khẩu nhận `currentPassword` và `newPassword` (8–72 ký tự), trả cặp token mới; mật khẩu hiện tại sai hoặc mật khẩu mới trùng mật khẩu cũ bị từ chối. Tài khoản đăng ký bằng mật khẩu phải xác minh email trước khi login. Login, refresh, đổi mật khẩu và OAuth code exchange trả `accessToken`, `refreshToken`, `tokenType` (`Bearer`), `expiresIn` và `refreshExpiresIn` (milliseconds), cùng `userId`, `username`, `displayName`, `avatarUrl` và `roles` (tên vai trò dạng chữ hoa, ví dụ `USER`, `AUTHOR`, `MODERATOR`, `ADMIN`). Frontend dùng vai trò để điều hướng và hiển thị khu vực phù hợp; backend vẫn là nơi thực thi quyền truy cập.

Social login dùng Spring Security OAuth2 Client. Google chỉ chấp nhận email có `email_verified=true`; Facebook yêu cầu quyền email và tài khoản mới phải xác minh email qua Spring Mail. Không tự động liên kết Facebook vào tài khoản mật khẩu có email trùng; người dùng cần đăng nhập tài khoản hiện hữu trước (luồng liên kết tài khoản riêng chưa được cung cấp). OAuth cần OAuth client ID/secret của ứng dụng riêng, không dùng Gemini API key.

Email đăng ký, xác minh, reset mật khẩu và thông báo bảo mật được gửi bằng Spring Mail/SMTP. Token email chỉ lưu SHA-256 hash trong DB, dùng một lần; token xác minh hết hạn sau 24 giờ, token reset sau 30 phút. Cần cấu hình SMTP trước khi bật đăng ký email/social Facebook hoặc reset mật khẩu.

Callback URL cần đăng ký ở Google/Facebook: `http://localhost:8080/login/oauth2/code/google` và `http://localhost:8080/login/oauth2/code/facebook`. Cấu hình `FRONTEND_URL` phải là origin frontend đang chạy (ví dụ `http://localhost:5174`). Không commit SMTP password, OAuth client secret hoặc `.env`.

Refresh token là chuỗi opaque ngẫu nhiên; DB chỉ lưu SHA-256 hex digest trong cột `refresh_tokens.token`. Chỉ dùng token một lần: refresh thành công thu hồi token cũ và trả token mới. Nếu token đã rotate bị dùng lại, backend thu hồi mọi refresh token còn hoạt động của tài khoản và trả `401`. Refresh token không tồn tại/hết hạn/tài khoản không ACTIVE cũng trả `401`. Logout trả `204` và chỉ thu hồi token nếu token thuộc user của access token gửi kèm; access token hiện tại vẫn hợp lệ tối đa tới `expiresIn`.

Schema hiện có đã đủ cột/unique constraint cho digest; không cần migration. `JWT_SECRET` phải là chuỗi Base64 giải mã thành tối thiểu 32 bytes ngẫu nhiên; đặt `JWT_EXPIRATION_MS` và `JWT_REFRESH_EXPIRATION_MS` theo milliseconds. Không bật TRACE security logging ở môi trường thường.

## Reader AI
| Method | Endpoint | Mục đích/trạng thái |
|---|---|---|
| GET | `/api/reader/ai/conversations` | Lấy danh sách hội thoại của tài khoản hiện tại |
| POST | `/api/reader/ai/conversations` | Tạo hội thoại mới |
| GET | `/api/reader/ai/conversations/{id}/messages` | Lấy tin nhắn của hội thoại thuộc tài khoản hiện tại |
| DELETE | `/api/reader/ai/conversations/{id}` | Xóa hội thoại và toàn bộ tin nhắn của nó |
| POST | `/api/reader/ai/chat` | Cần đăng nhập và gói READER_AI hoặc CREATOR đang hoạt động; chưa có gói hoạt động trả `402`; gợi ý tối đa 3 truyện từ catalog PUBLISHED |

Chat request gồm `message` (1–500 ký tự), `history` (tối đa 8 tin nhắn; server lấy ngữ cảnh đã lưu và không tin history do client gửi) và `conversationId` (null để tự tạo hội thoại hoặc ID thuộc user hiện tại). Response gồm `conversationId`, `reply` và `recommendations`; recommendation ID được kiểm tra với catalog trước khi trả cho frontend. Hội thoại được lưu theo tài khoản đến khi chính chủ xóa; lịch sử gần nhất tối đa 8 tin được dùng làm context cho lượt AI kế tiếp. Hội thoại của tài khoản khác trả `404`. Nếu AI chưa cấu hình, endpoint trả `503`; nếu nhà cung cấp AI từ chối yêu cầu/lỗi xác thực, backend trả `502` để phân biệt với lỗi access token. Cần chạy `database/migration/010_reader_ai_chat_history.sql` trước khi khởi động backend với `ddl-auto=validate`.

Các lời chào ngắn thông dụng như `hi` và `xin chào` được phản hồi trực tiếp, không gọi model. Tin nhắn cần tư vấn/gợi ý truyện vẫn dùng catalog và Gemini. Tích hợp bằng Spring AI 2.0.0 + Gemini. Cấu hình riêng ở backend: `AI_ENABLED=true`, `SPRING_AI_MODEL_CHAT=google-genai`, `GOOGLE_AI_API_KEY` và tùy chọn `GOOGLE_AI_MODEL` (mặc định `gemini-3.8-flash`). Không đặt API key trong frontend hoặc commit file `.env`.

## Creator AI review
| Method | Endpoint | Mục đích/trạng thái |
|---|---|---|
| POST | `/api/creator/ai/chat` | Cần role `AUTHOR` và gói `CREATOR` đang hoạt động; chỉ review truyện do tài khoản hiện tại sở hữu |

Request gồm `message` (1–500 ký tự), `comicId`, `chapterId` (tùy chọn; bỏ qua để review mô tả truyện) và `conversationId` (null để tạo hội thoại hoặc ID thuộc user hiện tại). Nếu chọn chapter, lượt đầu gửi tối đa 8 trang được lấy mẫu rải đều trong chapter, giới hạn tổng payload ảnh 20 MB; các lượt tiếp theo chỉ gửi lịch sử review để giảm độ trễ. Chapter chưa có trang trả `400`, nội dung quá lớn trả `413`. Mô tả/chapter được gửi tới nhà cung cấp AI backend đã cấu hình để phân tích. Không nhận nội dung truyện tùy ý hoặc ID chapter không thuộc truyện của tác giả. Hội thoại dùng chung bảng lưu lịch sử hiện có; không cần migration mới.

AI chỉ có thể tra cứu truyện đã xuất bản trong ComicHub; không mở link hoặc đọc tác phẩm bên ngoài. Cấu hình retry giới hạn số lần thử lại ở mức 2 với backoff ngắn để tránh chờ lâu khi provider lỗi; lỗi provider hoặc response không hợp lệ trả `502`.

## AI comic moderation

Khi AUTHOR gửi truyện duyệt, Spring AI chỉ đánh giá tên và mô tả; không gửi ảnh bìa hoặc trang truyện. Quyết định APPROVE/REJECT chỉ tự động khi confidence từ `0.90` và thuộc nhóm rõ ràng; kết quả không chắc chắn, lỗi model hoặc thiếu cấu hình giữ truyện ở `PENDING`. AI duyệt sẽ chuyển sang `APPROVED` nhưng không tự xuất bản; ADMIN kiểm tra hàng đợi đã duyệt và thực hiện publish. Chapter vẫn có hàng đợi duyệt riêng. Bật bằng `COMIC_MODERATION_AI_ENABLED=true` cùng cấu hình Google GenAI.

## Subscription và VNPay
| Method | Endpoint | Mục đích/trạng thái |
|---|---|---|
| GET | `/api/subscriptions/plans` | IMPLEMENTED — public; liệt kê gói, giá tháng và các kỳ hạn với giá/ưu đãi/`purchaseEnabled` |
| GET | `/api/subscriptions/me` | IMPLEMENTED — cần đăng nhập; trạng thái và hạn gói của chính user |
| POST | `/api/payments/vnpay/checkout` | IMPLEMENTED — cần đăng nhập; body `{ "planCode": "READER_AI" \| "CREATOR", "durationMonths": 1 \| 6 }` (6 tháng chỉ áp dụng cho `READER_AI`), server tự lấy giá và trả `txnRef`, `paymentUrl` |
| GET | `/api/payments/vnpay/return` | IMPLEMENTED — callback trình duyệt VNPay; xác thực và xử lý callback trước khi chuyển về `/payment/result`; đơn `PENDING` có thể đối soát bằng QueryDR hoặc được IPN cập nhật |
| GET | `/api/payments/vnpay/ipn` | IMPLEMENTED — IPN server-to-server; xác thực chữ ký, merchant, amount, tiền tệ, order và xử lý idempotent; tự kích hoạt gói khi thanh toán hợp lệ, không cần duyệt thủ công |
| GET | `/api/payments/orders` | IMPLEMENTED — cần đăng nhập; lịch sử tối đa 20 giao dịch gần nhất của chính user |
| GET | `/api/payments/orders/{txnRef}` | IMPLEMENTED — cần đăng nhập; chỉ chủ giao dịch xem trạng thái |
| POST | `/api/payments/orders/{txnRef}/check` | IMPLEMENTED — cần đăng nhập; chỉ chủ đơn được QueryDR với VNPay; chỉ phản hồi có chữ ký hợp lệ, đúng đơn và số tiền mới kích hoạt; lỗi/đang xử lý giữ `PENDING` |

Hai gói là `READER_AI` và `CREATOR`; Creator bao gồm quyền AI. Đọc truyện vẫn miễn phí. Reader AI có kỳ hạn 1 tháng và 6 tháng; cấu hình hiện tại là 10.000đ/tháng hoặc 50.000đ/6 tháng (tiết kiệm 10.000đ so với mua 6 tháng lẻ). Creator hiện bán theo tháng. Khi thanh toán hợp lệ, số tháng đã mua được cộng nối từ ngày hết hạn hiện tại (hoặc từ hiện tại nếu đã hết hạn); callback lặp lại không cộng kỳ hạn lần nữa và vẫn trả đúng trạng thái cuối của đơn. Hết hạn Creator giữ nguyên truyện đã xuất bản nhưng backend bỏ quyền `AUTHOR`; role trả về lúc login/refresh/OAuth exchange cũng phản ánh quyền hiệu lực. Giá mặc định `0`, nên checkout bị khóa cho tới khi giá và thông tin merchant VNPay được cấu hình. Không nhận giá từ client. Checkout dùng sandbox nếu `VNPAY_PAYMENT_URL` không đổi.

Thêm `.env` backend: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_PAYMENT_URL`, `VNPAY_RETURN_URL`, `VNPAY_QUERY_URL`, `VNPAY_SERVER_IP_ADDR`, `VNPAY_READER_AI_PRICE_VND`, `VNPAY_READER_AI_SIX_MONTH_PRICE_VND`, `VNPAY_CREATOR_PRICE_VND`. QueryDR mặc định trỏ sandbox; khi triển khai phải đặt endpoint đúng môi trường và IP public của backend được VNPay đăng ký. Với database mới, chạy migration `008_subscription_payments.sql` rồi `009_payment_order_duration.sql`; với database đã chạy 008, chỉ chạy 009 trước khi khởi động backend mới. Migration giữ các đơn cũ ở kỳ hạn 1 tháng. IPN cần backend có URL HTTPS công khai; callback localhost chỉ phù hợp kiểm thử trình duyệt, không xác minh được IPN từ VNPay.

## 4. User
| Method | Endpoint | Mục đích/trạng thái |
|---|---|---|
| GET | `/api/users` | IMPLEMENTED — chỉ ADMIN |
| GET | `/api/users/{id}` | IMPLEMENTED — chính chủ hoặc ADMIN |
| PUT | `/api/users/{id}` | IMPLEMENTED — chính chủ hoặc ADMIN; DTO không có role/status/password |
| PATCH | `/api/users/{id}/status` | IMPLEMENTED — chỉ ADMIN; body `{ "status": "BANNED" }` để khóa hoặc `{ "status": "ACTIVE" }` để mở khóa; không thể tự khóa hoặc khóa ADMIN cuối cùng đang hoạt động |
| DELETE | `/api/users/{id}` | IMPLEMENTED — chỉ ADMIN |
| GET | `/api/users/me` | IMPLEMENTED — xem hồ sơ của tài khoản đang đăng nhập |
| PUT | `/api/users/me` | IMPLEMENTED — cập nhật hồ sơ của chính tài khoản đang đăng nhập; DTO không cho đổi role/status/password |
| POST | `/api/users/me/avatar` | IMPLEMENTED — đăng ảnh đại diện JPEG/PNG/WebP lên S3 private; giới hạn theo multipart max-file-size |
| DELETE | `/api/users/me/avatar` | IMPLEMENTED — xóa ảnh đại diện hiện tại |
| GET | `/api/users/{id}/avatar` | IMPLEMENTED — trả redirect đến presigned URL của ảnh đại diện |

Role assignment và đổi trạng thái tài khoản đã có qua API quản trị. Không có route CRUD riêng dưới `/api/admin/users`; quản lý người dùng dùng các endpoint `/api/users` được giới hạn quyền ADMIN.

## 5. Comic và Category
| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/api/comics` | IMPLEMENTED — danh sách Comic public hiện tại |
| GET | `/api/comics/search` | IMPLEMENTED — tìm theo keyword/category/publicationStatus, phân trang; sortBy hỗ trợ publishedAt, ratingAvg, viewCount (mặc định publishedAt) |
| GET | `/api/comics/{id}` | IMPLEMENTED — public nếu PUBLISHED; tài nguyên riêng chỉ owner/MODERATOR/ADMIN |
| GET | `/api/comics/{id}/recommendations` | IMPLEMENTED — truyện public khác truyện hiện tại, phân trang (page/size; mặc định size=6), mới nhất trước |
| POST | `/api/comics` | IMPLEMENTED — AUTHOR; server gán owner và trạng thái DRAFT |
| PATCH | `/api/comics/{id}` | IMPLEMENTED — AUTHOR sở hữu comic; published tạo revision |
| POST | `/api/comics/{id}/cover` | AUTHOR sở hữu comic tải ảnh bìa multipart `file`; truyện đã xuất bản tạo revision, không đổi ảnh public trước khi duyệt |
| GET | `/api/comics/{id}/cover/{fileName}` | Ảnh bìa S3 private; URL ổn định chuyển hướng tới presigned URL |
| GET | `/api/comics/{id}/revisions` | Lịch sử revision; giới hạn theo owner/MODERATOR/ADMIN |
| DELETE | `/api/comics/{id}` | IMPLEMENTED — AUTHOR sở hữu hoặc ADMIN; xóa mềm |
| POST | `/api/comics/{id}/submit` | IMPLEMENTED — owner AUTHOR gửi DRAFT/REJECTED; AI confidence cao có thể chuyển APPROVED/REJECTED, còn lại PENDING |
| PATCH | `/api/comics/{id}/publish` | IMPLEMENTED — chỉ ADMIN; chỉ chuyển APPROVED sang PUBLISHED |
| GET | `/api/moderation/comics/pending` | IMPLEMENTED — MODERATOR/ADMIN xem kết quả cần người kiểm tra |
| GET | `/api/moderation/comics/approved` | IMPLEMENTED — chỉ ADMIN xem truyện đã duyệt, đang chờ publish |
| GET | `/api/moderation/comic-revisions/pending` | IMPLEMENTED — MODERATOR/ADMIN |
| POST | `/api/moderation/comic-revisions/{revisionId}/approve` | IMPLEMENTED — MODERATOR/ADMIN; không tự duyệt |
| POST | `/api/moderation/comic-revisions/{revisionId}/reject` | IMPLEMENTED — MODERATOR/ADMIN; yêu cầu lý do, không tự từ chối |
| GET | `/api/categories` | IMPLEMENTED — danh sách category public |
| GET | `/api/categories/{id}` | IMPLEMENTED — chi tiết category |
| POST | `/api/categories` | IMPLEMENTED — tạo category, ADMIN |
| PATCH | `/api/categories/{id}` | IMPLEMENTED — sửa category, ADMIN |
| DELETE | `/api/categories/{id}` | IMPLEMENTED — xóa nếu chưa gắn với Comic, ADMIN |
| GET | `/api/comics/{comicId}/categories` | IMPLEMENTED — category của Comic; private Comic chỉ owner/MODERATOR/ADMIN |
| PUT | `/api/comics/{comicId}/categories` | IMPLEMENTED — thay toàn bộ category IDs, AUTHOR sở hữu Comic ở DRAFT/REJECTED |

Tìm kiếm nhận `keyword` (tối đa 100 ký tự), `categoryId`, `publicationStatus` (`ONGOING`, `COMPLETED`, `HIATUS`), `page` (bắt đầu từ 0) và `size` (1–100, mặc định 20). Response gồm `content`, `page`, `size`, `totalElements`, `totalPages`. Xóa category đang được gắn trả `409`; category IDs lặp khi gắn vào Comic bị từ chối.

Revision của truyện đã công khai lưu trong bảng `comic_revisions`. Khi cập nhật database đã có, chạy lần lượt migration chưa áp dụng: `database/migration/001_Create_Comic_Revisions.sql`, `database/migration/002_Allow_Moderation_Publish_Action.sql`, `database/migration/003_Create_Chapter_Revisions.sql`, `database/migration/004_allow_comment_moderation_status`, `database/migration/005_report_moderation_workflow.sql`, `database/migration/006_follow_and_in_app_notifications.sql`, `database/migration/007_account_auth_social_email.sql`. Migration 006 chuyển follow sang hỗ trợ COMIC/CREATOR và tạo bảng notification; follow hiện có được giữ lại dưới loại COMIC. Migration 007 mặc định email tài khoản hiện hữu đã xác minh để không khóa user cũ; tài khoản đăng ký mới phải xác minh email. Giới hạn review 300 ký tự được khai báo trong schema mới và validation API. Không chạy lại `Create_Tables.sql` trên database có dữ liệu vì script đó xóa và tạo lại toàn bộ schema.

## 6. Chapter và pages
| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/api/comics/{comicId}/chapters` | IMPLEMENTED — public chỉ thấy chapter đã xuất bản; owner/MODERATOR/ADMIN xem được trạng thái quản lý |
| GET | `/api/chapters/{chapterId}` | IMPLEMENTED — chi tiết chapter, ẩn chapter chưa public khỏi người không có quyền |
| POST | `/api/comics/{comicId}/chapters` | IMPLEMENTED — AUTHOR sở hữu comic tạo chapter `DRAFT`; số chapter duy nhất trong comic |
| PATCH | `/api/chapters/{chapterId}` | IMPLEMENTED — chỉ AUTHOR sở hữu comic sửa chapter `DRAFT/REJECTED` |
| POST | `/api/chapters/{chapterId}/submit` | IMPLEMENTED — gửi duyệt khi comic `PUBLISHED` và chapter có ít nhất một trang |
| DELETE | `/api/chapters/{chapterId}` | IMPLEMENTED — DRAFT/REJECTED xóa hẳn metadata và file; PUBLISHED ẩn mềm; không xóa PENDING |
| POST | `/api/chapters/{chapterId}/revisions` | AUTHOR sở hữu chapter PUBLISHED tạo revision DRAFT từ snapshot metadata/trang hiện tại |
| GET | `/api/chapters/{chapterId}/revisions` | Owner/MODERATOR/ADMIN xem lịch sử revision và snapshot pages |
| PATCH | `/api/chapter-revisions/{revisionId}` | Owner AUTHOR cập nhật số/tên chapter khi revision còn DRAFT |
| POST | `/api/chapter-revisions/{revisionId}/pages` | Owner AUTHOR upload thêm ảnh vào revision DRAFT; multipart field `files` |
| PUT | `/api/chapter-revisions/{revisionId}/pages/order` | Owner AUTHOR lưu lại thứ tự toàn bộ trang của revision DRAFT; body `{ "pageIds": [12, 14, 13] }` |
| DELETE | `/api/chapter-revision-pages/{pageId}` | Owner AUTHOR xóa trang khỏi revision DRAFT và đánh lại thứ tự |
| DELETE | `/api/chapter-revisions/{revisionId}` | Owner AUTHOR xóa revision DRAFT |
| POST | `/api/chapter-revisions/{revisionId}/submit` | Owner AUTHOR gửi revision có ít nhất một trang sang PENDING |
| GET | `/api/chapter-revision-pages/{pageId}/image` | Owner/MODERATOR/ADMIN xem ảnh thuộc snapshot revision |
| GET | `/api/chapters/{chapterId}/pages` | IMPLEMENTED — danh sách trang theo `page_number` |
| POST | `/api/chapters/{chapterId}/pages` | IMPLEMENTED — multipart field `files`, upload nhiều ảnh theo thứ tự gửi; page number tự nối tiếp |
| PUT | `/api/chapters/{chapterId}/pages/order` | Owner AUTHOR lưu lại thứ tự toàn bộ trang của chapter DRAFT/REJECTED; body `{ "pageIds": [12, 14, 13] }` |
| DELETE | `/api/chapter-pages/{pageId}` | IMPLEMENTED — xóa trang khỏi chapter DRAFT/REJECTED, đánh lại số trang liên tiếp |
| GET | `/api/chapter-pages/{pageId}/image` | IMPLEMENTED — phục vụ ảnh; kiểm tra chapter public hoặc quyền owner/MODERATOR/ADMIN |
| GET | `/api/moderation/chapters/pending` | IMPLEMENTED — danh sách chapter chờ duyệt, MODERATOR/ADMIN |
| GET | `/api/moderation/chapters/approved` | IMPLEMENTED — danh sách chapter đã duyệt, chờ publish; chỉ ADMIN |
| POST | `/api/moderation/chapters/{chapterId}/approve` | IMPLEMENTED — duyệt chapter thành `APPROVED`, MODERATOR/ADMIN; không tự duyệt |
| POST | `/api/moderation/chapters/{chapterId}/reject` | IMPLEMENTED — từ chối chapter, bắt buộc có `note`, MODERATOR/ADMIN; không tự từ chối |
| POST | `/api/chapters/{chapterId}/publish` | IMPLEMENTED — chỉ ADMIN; chỉ chapter `APPROVED` của comic `PUBLISHED` được chuyển sang `PUBLISHED`; thao tác từ hàng đợi chapter đã duyệt |
| GET | `/api/moderation/chapter-revisions/pending` | MODERATOR/ADMIN xem chapter revisions đang chờ |
| POST | `/api/moderation/chapter-revisions/{revisionId}/approve` | MODERATOR/ADMIN áp dụng snapshot; bản public cũ được thay trong transaction sau khi duyệt |
| POST | `/api/moderation/chapter-revisions/{revisionId}/reject` | MODERATOR/ADMIN từ chối kèm note; giữ bản public cũ |

Upload chỉ nhận JPEG/PNG/WebP; giới hạn mỗi ảnh và tổng request theo cấu hình multipart hiện tại (10 MB/ảnh, 50 MB/request mặc định). Ảnh trang, ảnh bìa và ảnh đại diện được kiểm tra rồi upload vào S3 bucket private; DB lưu S3 Object Key cùng metadata, không lưu binary hoặc presigned URL. API ảnh trả redirect HTTP 302 tới presigned GET URL (mặc định hết hạn sau 15 phút). Frontend tiếp tục dùng API image endpoint và không cần credentials AWS. Cấu hình `AWS_REGION` phải khớp region bucket; `AWS_S3_BUCKET` là tên bucket. Local có thể dùng `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`; khi chạy trên AWS ưu tiên IAM Role/default credential chain. IAM chỉ cấp quyền cần thiết trên ba prefix `chapters/*`, `covers/*` và `avatars/*`; không bật public access và không commit credentials. Chapter đã `PUBLISHED` được sửa thông qua chapter revision snapshot riêng; thứ tự pages trong bản nháp được lưu rõ ràng, bản cũ vẫn public cho tới khi revision được duyệt. Bảng moderation logs ghi `APPROVE`, `REJECT`, `PUBLISH`; database cũ cần áp dụng migration `002` để cho phép action `PUBLISH`.

## 7. Comment, bookmark, follow, history, rating
| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/api/comics/{comicId}/comments` | IMPLEMENTED — public chỉ thấy comment VISIBLE; người viết thấy comment của mình chưa bị xóa; MODERATOR/ADMIN thấy toàn bộ trạng thái. `chapterId` lọc theo chapter |
| POST | `/api/comics/{comicId}/comments` | IMPLEMENTED — USER/AUTHOR tạo comment PENDING và nhận phản hồi ngay; AI kiểm duyệt bất đồng bộ sau commit; comment/reply chỉ trên comic/chapter đã public |
| PATCH | `/api/comments/{commentId}` | IMPLEMENTED — USER/AUTHOR chỉ sửa comment của mình; nội dung sửa được đưa về PENDING và AI kiểm duyệt bất đồng bộ; comment HIDDEN/DELETED không sửa được |
| DELETE | `/api/comments/{commentId}` | IMPLEMENTED — USER/AUTHOR chỉ xóa comment của mình bằng trạng thái DELETED |
| GET | `/api/moderation/comments/pending` | IMPLEMENTED — MODERATOR/ADMIN xem hàng đợi comment PENDING |
| POST | `/api/moderation/comments/{commentId}/approve` | IMPLEMENTED — MODERATOR/ADMIN chuyển PENDING thành VISIBLE; không tự duyệt comment của mình |
| POST | `/api/moderation/comments/{commentId}/reject` | IMPLEMENTED — MODERATOR/ADMIN chuyển PENDING thành REJECTED, bắt buộc ghi lý do |
| POST | `/api/moderation/comments/{commentId}/hide` | IMPLEMENTED — MODERATOR/ADMIN ẩn comment VISIBLE, bắt buộc ghi lý do |
| GET | `/api/bookmarks` | Danh sách bookmark của user hiện tại |
| POST | `/api/bookmarks` | Thêm bookmark (`{ "comicId": 123 }`) cho truyện đã PUBLISHED; trùng trả 409 |
| DELETE | `/api/bookmarks/{id}` | Bỏ bookmark của user hiện tại; thành công trả 204 |
| GET | `/api/follows` | IMPLEMENTED — danh sách follow của user hiện tại, phân trang; lọc `targetType=COMIC/CREATOR` |
| POST | `/api/follows` | IMPLEMENTED — theo dõi Comic đã public hoặc creator ACTIVE có role AUTHOR; body `{ "targetType": "COMIC", "targetId": 123, "notifyEnabled": true }`; `notifyEnabled` mặc định true, follow trùng trả 409 |
| PATCH | `/api/follows/{followId}` | IMPLEMENTED — bật/tắt notification của follow thuộc user hiện tại; body `{ "notifyEnabled": false }` |
| DELETE | `/api/follows/{followId}` | IMPLEMENTED — bỏ follow thuộc user hiện tại; thành công trả 204 |
| GET | `/api/notifications` | IMPLEMENTED — notification của user hiện tại, phân trang; response có `content`, `page`, `size`, `totalElements`, `totalPages`, `unreadCount` |
| GET | `/api/notifications/unread-count` | IMPLEMENTED — số notification chưa đọc của user hiện tại |
| PATCH | `/api/notifications/{notificationId}/read` | IMPLEMENTED — đánh dấu một notification thuộc user hiện tại đã đọc |
| PATCH | `/api/notifications/read-all` | IMPLEMENTED — đánh dấu mọi notification của user hiện tại đã đọc; trả 204 |
| GET | `/api/reading-history` | IMPLEMENTED — USER/AUTHOR xem tiến độ đọc của mình; chỉ hiện comic/chapter còn public |
| PUT | `/api/reading-history/progress` | IMPLEMENTED — USER/AUTHOR ghi/cập nhật tiến độ; chỉ chapter PUBLISHED của comic PUBLISHED và số trang tồn tại |
| DELETE | `/api/reading-history/{id}` | IMPLEMENTED — USER/AUTHOR chỉ xóa lịch sử của mình; thành công trả 204 |
| PUT | `/api/comics/{comicId}/rating` | IMPLEMENTED — USER/AUTHOR chấm điểm 1–5 hoặc cập nhật đánh giá của mình; mỗi user một rating/Comic; tác giả không tự chấm Comic của mình |
| GET | `/api/comics/{comicId}/rating` | IMPLEMENTED — điểm trung bình/lượt đánh giá của Comic và rating hiện tại của user nếu có |

Không cho client thao tác dữ liệu cá nhân của user khác.

`PUT /api/reading-history/progress` nhận `{ "chapterId": 123, "lastPageNumber": 5 }`. Schema có một hàng cho mỗi cặp `(user_id, comic_id)`, do đó mỗi lần cập nhật sẽ thay thế tiến độ mới nhất của truyện đó. Response chứa thông tin comic/chapter, trang gần nhất, tổng số trang và thời điểm đọc. Guest và role khác USER/AUTHOR không được dùng các endpoint history.

Rating nhận `{ "score": 1, "review": "..." }`; `review` không bắt buộc và tối đa 300 ký tự. Trung bình/lượt đánh giá trên Comic được đồng bộ lại từ ratings trong cùng transaction. Khi chapter chuyển từ APPROVED sang PUBLISHED, backend tạo notification NEW_CHAPTER trong ứng dụng cho người theo dõi Comic hoặc creator; người theo dõi cả hai chỉ nhận một notification, và tác giả không tự nhận notification của mình.

Frontend chưa được thay đổi trong phần này. Khi tích hợp, UI cần nối API follow cho cả Comic/creator, hiển thị và cập nhật `notifyEnabled`, cùng danh sách notification có phân trang, unread count, đánh dấu một notification và đánh dấu tất cả đã đọc.

## 8. Report/Admin
| Method | Endpoint | Mục đích |
|---|---|---|
| POST | `/api/reports` | IMPLEMENTED — USER/AUTHOR gửi report cho nội dung public; `targetType`: COMIC/CHAPTER/COMMENT; `reason`: SPAM/INAPPROPRIATE/COPYRIGHT/OTHER |
| GET | `/api/admin/reports` | IMPLEMENTED — MODERATOR/ADMIN lọc theo status/targetType, phân trang |
| PATCH | `/api/admin/reports/{id}` | IMPLEMENTED — MODERATOR/ADMIN chuyển OPEN → IN_PROGRESS → RESOLVED hoặc REJECTED; kết luận cần resolutionNote; người gửi không tự xử lý report |
| GET | `/api/admin/dashboard` | IMPLEMENTED — chỉ ADMIN; trả số lượng pending Comic/revision/chapter/revision/comment và report OPEN/IN_PROGRESS |
| GET | `/api/admin/analytics` | IMPLEMENTED — chỉ ADMIN; thống kê doanh thu đơn `PAID`, đăng ký user và thuê bao hiện hoạt; hỗ trợ `period=TODAY\|LAST_7_DAYS\|LAST_30_DAYS`, `page`, `size` (1–50), `query` (tối đa 100 ký tự) |
| GET | `/api/admin/roles` | ADMIN xem danh sách role được hỗ trợ |
| GET | `/api/admin/users/{userId}/roles` | ADMIN xem role của một user |
| PUT | `/api/admin/users/{userId}/roles` | ADMIN thay toàn bộ role; body `{ "roles": ["USER", "AUTHOR"] }`; không gỡ ADMIN cuối cùng đang hoạt động |
| GET | `/api/admin/moderation-logs` | ADMIN xem log phân trang; hỗ trợ lọc `comicId`, `chapterId`, `moderatorId`, `action` |
| GET | `/api/admin/users` | NOT IMPLEMENTED — User CRUD hiện ở `/api/users` |
| PATCH | `/api/admin/users/{id}` | NOT IMPLEMENTED |
| GET/POST/PATCH/DELETE | `/api/admin/categories` | NOT IMPLEMENTED — Category CRUD hiện ở `/api/categories`, ADMIN-only |

Report có trạng thái mặc định OPEN. Không cho kết luận trực tiếp từ OPEN hoặc sửa report đã RESOLVED/REJECTED. Migration `005_report_moderation_workflow.sql` chuyển dữ liệu DISMISSED cũ sang REJECTED trước khi áp dụng constraint mới.

`GET /api/admin/analytics` mặc định dùng `LAST_30_DAYS`, `page=0`, `size=10`. Response gồm tổng doanh thu gộp và số đơn đã thanh toán trong khoảng chọn, biểu đồ doanh thu/đăng ký theo ngày, phân bổ doanh thu theo gói, số user theo trạng thái, số thuê bao ACTIVE hiện tại và danh sách user phân trang. Số tiền chỉ cộng đơn `PAID` theo `paid_at`, chưa trừ hoàn tiền; thống kê user trong bảng chỉ tính thanh toán thuộc khoảng ngày đã chọn. Bảng không trả email, chỉ có ID, username, trạng thái, ngày tham gia và số liệu thanh toán.

## 9. Pagination và lỗi
Pagination đề xuất: `page`, `size`, `sort`; chốt page index (0 hay 1). Response phân trang có thể dùng `content`, `page`, `size`, `totalElements`, `totalPages` nếu khớp code.

Status tham khảo: `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `500`. `401` là chưa xác thực; `403` là đã xác thực nhưng thiếu quyền. Lỗi không được lộ stack trace/secret.

Response lỗi đề xuất (có thể dùng `ProblemDetail` nếu dự án đã chọn):
```json
{
  "title": "Validation failed",
  "status": 400,
  "detail": "Request data is invalid"
}
```

Trước tích hợp, mỗi endpoint cần ghi request/response fields, validation, success/error status, quyền, chủ trì và test.

## 10. Quy trình phối hợp API trước và trong tích hợp
**Chủ trì:** TV1 định nghĩa/triển khai API; TV2 xác nhận nhu cầu UI và tiêu thụ API; TV3 review contract và chuẩn bị test.

Trước khi coi một endpoint là sẵn sàng tích hợp, ghi tối thiểu: method/path; query/path params; request JSON và validation; response JSON; mã HTTP thành công và lỗi; error body; authentication/role/ownership; chủ trì; trạng thái (PROPOSED/AGREED/IMPLEMENTED/VERIFIED). Endpoint ghi `PROPOSED` chưa phải hợp đồng đã chốt.

- TV1 và TV2 phải thống nhất các trường trên trước khi nối API thật. Không tự ý đổi field, endpoint hoặc status mà không báo bên còn lại.
- TV2 có thể phát triển UI bằng mock data trước. Mock phải nằm tách biệt, được ghi chú rõ; không dùng mock để kết luận API đã hoạt động. Khi endpoint thật có sẵn, thay bằng API service thật và kiểm tra kiểu dữ liệu/response.
- TV3 có thể tạo Postman request/test cases từ contract đã thống nhất trước khi endpoint hoàn thành. Khi endpoint có thật, chạy lại với backend thật, lưu expected/actual, mã HTTP, kết quả và lỗi tái hiện.
- Mọi thay đổi contract phải có lý do, người xác nhận và cập nhật tài liệu/test; các bên bị ảnh hưởng (ít nhất TV1 và TV2, TV3 khi test bị ảnh hưởng) cần đồng ý trước khi áp dụng.
