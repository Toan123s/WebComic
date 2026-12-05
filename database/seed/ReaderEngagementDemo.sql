/*
   Dữ liệu tương tác development-only cho Andy Comics #20.
   Tạo 12 tài khoản reader mẫu, lịch sử đọc, bình luận và đánh giá.
   Không chạy trên staging hoặc production; không tạo giao dịch thanh toán.
*/

USE comichub;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'comichub'
    THROW 51200, 'ReaderEngagementDemo.sql chỉ được chạy trên database local comichub.', 1;

DECLARE @PasswordHash NVARCHAR(255) =
    N'$2a$10$ujLUP.08AP7BcoN7Qxh28uHAnOgTucqtStU6BXuN.w8mDU8FTAYhy';
DECLARE @UserRoleId INT;
DECLARE @ComicId BIGINT;
DECLARE @ChapterId BIGINT;
DECLARE @ReaderCount INT;
DECLARE @Now DATETIME2 = SYSDATETIME();

DECLARE @Readers TABLE (
    reader_number TINYINT NOT NULL PRIMARY KEY,
    username NVARCHAR(50) NOT NULL UNIQUE,
    email NVARCHAR(100) NOT NULL UNIQUE,
    display_name NVARCHAR(100) NOT NULL,
    days_ago INT NOT NULL,
    rating_score TINYINT NOT NULL,
    comment_status VARCHAR(20) NOT NULL,
    comment_text NVARCHAR(1000) NOT NULL,
    review_text NVARCHAR(300) NOT NULL,
    last_page_number INT NOT NULL
);

INSERT INTO @Readers (
    reader_number, username, email, display_name, days_ago,
    rating_score, comment_status, comment_text, review_text, last_page_number)
VALUES
    (1,  N'sample_reader_01', N'sample.reader.01@example.test', N'Độc giả mẫu 01', 0,  5, 'VISIBLE',
     N'Dữ liệu mẫu: nét vẽ cổ điển và nhịp truyện làm mình muốn đọc tiếp.',
     N'Đánh giá mẫu: bố cục trang rõ, nét vẽ rất có duyên.', 52),
    (2,  N'sample_reader_02', N'sample.reader.02@example.test', N'Độc giả mẫu 02', 1,  4, 'VISIBLE',
     N'Dữ liệu mẫu: mình thích cách các khung tranh chuyển cảnh.',
     N'Đánh giá mẫu: trải nghiệm đọc vui và dễ theo dõi.', 34),
    (3,  N'sample_reader_03', N'sample.reader.03@example.test', N'Độc giả mẫu 03', 2,  5, 'VISIBLE',
     N'Dữ liệu mẫu: màu sắc scan đẹp, đọc liền một mạch rất cuốn.',
     N'Đánh giá mẫu: một số trang rất giàu biểu cảm.', 52),
    (4,  N'sample_reader_04', N'sample.reader.04@example.test', N'Độc giả mẫu 04', 3,  3, 'VISIBLE',
     N'Dữ liệu mẫu: ý tưởng thú vị, mình muốn xem thêm các số khác.',
     N'Đánh giá mẫu: nội dung ổn, vài trang scan hơi cũ đúng chất tư liệu.', 18),
    (5,  N'sample_reader_05', N'sample.reader.05@example.test', N'Độc giả mẫu 05', 4,  4, 'VISIBLE',
     N'Dữ liệu mẫu: cách kể chuyện ngắn gọn, hợp để đọc giải trí.',
     N'Đánh giá mẫu: đọc nhanh và có nhiều chi tiết vui.', 41),
    (6,  N'sample_reader_06', N'sample.reader.06@example.test', N'Độc giả mẫu 06', 5,  5, 'VISIBLE',
     N'Dữ liệu mẫu: mình thích không khí truyện tranh Mỹ cổ điển.',
     N'Đánh giá mẫu: bản scan đủ trang và xem tốt trên Reader.', 52),
    (7,  N'sample_reader_07', N'sample.reader.07@example.test', N'Độc giả mẫu 07', 6,  4, 'VISIBLE',
     N'Dữ liệu mẫu: nhiều khung tranh có nét hài hước dễ thương.',
     N'Đánh giá mẫu: phần hình ảnh là điểm mình thích nhất.', 27),
    (8,  N'sample_reader_08', N'sample.reader.08@example.test', N'Độc giả mẫu 08', 7,  2, 'VISIBLE',
     N'Dữ liệu mẫu: phong cách hoài cổ khá lạ, mình cần thêm thời gian làm quen.',
     N'Đánh giá mẫu: đánh giá thử để kiểm tra phân bố điểm thấp.', 9),
    (9,  N'sample_reader_09', N'sample.reader.09@example.test', N'Độc giả mẫu 09', 8,  5, 'VISIBLE',
     N'Dữ liệu mẫu: mình đã đọc hết số truyện, cảm ơn vì có đủ 52 trang.',
     N'Đánh giá mẫu: xem đủ trang trên Reader rất tiện.', 52),
    (10, N'sample_reader_10', N'sample.reader.10@example.test', N'Độc giả mẫu 10', 9,  3, 'VISIBLE',
     N'Dữ liệu mẫu: nội dung có màu sắc tư liệu lịch sử thú vị.',
     N'Đánh giá mẫu: điểm trung bình để thử giao diện thống kê.', 22),
    (11, N'sample_reader_11', N'sample.reader.11@example.test', N'Độc giả mẫu 11', 10, 4, 'PENDING',
     N'Dữ liệu mẫu: mình thích cách trình bày từng trang theo thứ tự.',
     N'Đánh giá mẫu: phù hợp để khám phá một số truyện cũ.', 45),
    (12, N'sample_reader_12', N'sample.reader.12@example.test', N'Độc giả mẫu 12', 11, 5, 'PENDING',
     N'Dữ liệu mẫu: một số truyện ngắn có nhịp vui và dễ đọc.',
     N'Đánh giá mẫu: trải nghiệm tốt, muốn xem thêm các số cùng bộ.', 52);

SELECT @UserRoleId = id
FROM roles
WHERE name = 'USER';

IF @UserRoleId IS NULL
    THROW 51201, 'Không tìm thấy role USER; hãy chạy Roles.sql trước.', 1;

IF EXISTS (
    SELECT 1
    FROM @Readers seed
    JOIN users existing ON existing.username = seed.username
    WHERE existing.email <> seed.email OR existing.status <> 'ACTIVE')
    THROW 51202, 'Một username mẫu đã được dùng cho tài khoản khác hoặc không ACTIVE.', 1;

IF EXISTS (
    SELECT 1
    FROM @Readers seed
    JOIN users existing ON existing.email = seed.email
    WHERE existing.username <> seed.username)
    THROW 51203, 'Một email mẫu đã được dùng cho username khác.', 1;

IF EXISTS (
    SELECT 1
    FROM @Readers seed
    JOIN users existing ON existing.username = seed.username
    JOIN user_roles ur ON ur.user_id = existing.id
    JOIN roles assigned_role ON assigned_role.id = ur.role_id
    WHERE assigned_role.name <> 'USER')
    THROW 51204, 'Tài khoản mẫu có role ngoài USER; hãy kiểm tra trước khi seed.', 1;

SELECT @ComicId = id
FROM comics
WHERE slug = 'andy-comics-20-june-1948'
  AND moderation_status = 'PUBLISHED'
  AND is_deleted = 0;

IF @ComicId IS NULL
    THROW 51205, 'Hãy chạy AndyComics20.sql trước để tạo truyện Andy Comics #20.', 1;

SELECT @ChapterId = id
FROM chapters
WHERE comic_id = @ComicId
  AND chapter_number = 1.0
  AND status = 'PUBLISHED'
  AND is_deleted = 0;

IF @ChapterId IS NULL
    THROW 51206, 'Không tìm thấy chapter đã xuất bản của Andy Comics #20.', 1;

SELECT @ReaderCount = COUNT(*)
FROM @Readers;

BEGIN TRY
    BEGIN TRANSACTION;

    INSERT INTO users (
        username, email, password_hash, display_name, status, email_verified,
        created_at, updated_at)
    SELECT seed.username, seed.email, @PasswordHash, seed.display_name,
           'ACTIVE', 1, DATEADD(day, -seed.days_ago, @Now),
           DATEADD(day, -seed.days_ago, @Now)
    FROM @Readers seed
    WHERE NOT EXISTS (
        SELECT 1
        FROM users existing
        WHERE existing.username = seed.username);

    UPDATE existing
    SET password_hash = @PasswordHash,
        display_name = seed.display_name,
        created_at = DATEADD(day, -seed.days_ago, @Now),
        updated_at = DATEADD(day, -seed.days_ago, @Now)
    FROM users existing
    JOIN @Readers seed ON seed.username = existing.username
    WHERE existing.email = seed.email;

    INSERT INTO user_roles (user_id, role_id)
    SELECT existing.id, @UserRoleId
    FROM users existing
    JOIN @Readers seed ON seed.username = existing.username
    WHERE NOT EXISTS (
        SELECT 1
        FROM user_roles assigned
        WHERE assigned.user_id = existing.id
          AND assigned.role_id = @UserRoleId);

    UPDATE existing
    SET status = seed.comment_status,
        hidden_by = NULL,
        hidden_reason = NULL,
        updated_at = DATEADD(day, -seed.days_ago, @Now)
    FROM comments existing
    JOIN users reader ON reader.id = existing.user_id
    JOIN @Readers seed ON seed.username = reader.username
    WHERE existing.comic_id = @ComicId
      AND existing.chapter_id = @ChapterId
      AND existing.content = seed.comment_text;

    INSERT INTO comments (
        user_id, comic_id, chapter_id, content, status, created_at, updated_at)
    SELECT reader.id, @ComicId, @ChapterId, seed.comment_text, seed.comment_status,
           DATEADD(day, -seed.days_ago, @Now),
           DATEADD(day, -seed.days_ago, @Now)
    FROM @Readers seed
    JOIN users reader ON reader.username = seed.username
    WHERE NOT EXISTS (
        SELECT 1
        FROM comments existing
        WHERE existing.user_id = reader.id
          AND existing.comic_id = @ComicId
          AND existing.chapter_id = @ChapterId
          AND existing.content = seed.comment_text);

    UPDATE existing
    SET score = seed.rating_score,
        review = seed.review_text,
        created_at = DATEADD(day, -seed.days_ago, @Now),
        updated_at = DATEADD(day, -seed.days_ago, @Now)
    FROM ratings existing
    JOIN users reader ON reader.id = existing.user_id
    JOIN @Readers seed ON seed.username = reader.username
    WHERE existing.comic_id = @ComicId;

    INSERT INTO ratings (
        user_id, comic_id, score, review, created_at, updated_at)
    SELECT reader.id, @ComicId, seed.rating_score, seed.review_text,
           DATEADD(day, -seed.days_ago, @Now),
           DATEADD(day, -seed.days_ago, @Now)
    FROM @Readers seed
    JOIN users reader ON reader.username = seed.username
    WHERE NOT EXISTS (
        SELECT 1
        FROM ratings existing
        WHERE existing.user_id = reader.id
          AND existing.comic_id = @ComicId);

    UPDATE existing
    SET chapter_id = @ChapterId,
        last_page_number = seed.last_page_number,
        read_at = DATEADD(day, -seed.days_ago, @Now)
    FROM reading_history existing
    JOIN users reader ON reader.id = existing.user_id
    JOIN @Readers seed ON seed.username = reader.username
    WHERE existing.comic_id = @ComicId;

    INSERT INTO reading_history (
        user_id, comic_id, chapter_id, last_page_number, read_at)
    SELECT reader.id, @ComicId, @ChapterId, seed.last_page_number,
           DATEADD(day, -seed.days_ago, @Now)
    FROM @Readers seed
    JOIN users reader ON reader.username = seed.username
    WHERE NOT EXISTS (
        SELECT 1
        FROM reading_history existing
        WHERE existing.user_id = reader.id
          AND existing.comic_id = @ComicId);

    UPDATE comic
    SET rating_count = rating.total_count,
        rating_avg = rating.average_score,
        view_count = CASE
            WHEN comic.view_count < @ReaderCount THEN @ReaderCount
            ELSE comic.view_count
        END,
        updated_at = @Now
    FROM comics comic
    CROSS APPLY (
        SELECT COUNT(*) AS total_count,
               CAST(ROUND(AVG(CAST(score AS DECIMAL(4, 2))), 2) AS DECIMAL(3, 2))
                   AS average_score
        FROM ratings
        WHERE comic_id = @ComicId
    ) rating
    WHERE comic.id = @ComicId;

    UPDATE chapters
    SET view_count = CASE
        WHEN view_count < @ReaderCount THEN @ReaderCount
        ELSE view_count
    END,
        updated_at = @Now
    WHERE id = @ChapterId;

    COMMIT TRANSACTION;

    SELECT CONCAT(
        'READER_DEMO_SEED|', @ReaderCount, '|', @ComicId, '|', @ChapterId);
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
