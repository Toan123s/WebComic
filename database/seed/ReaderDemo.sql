    /* ComicHub - dữ liệu demo cho Reader và các bảng nghiệp vụ liên quan.
       Chạy trên database phát triển SAU Create_Tables.sql và các migration.
       Chạy ReaderDemoUsers.sql trước để tạo tài khoản và role demo.

       Ảnh trang dùng Object Key giữ chỗ; upload ảnh vào đúng các key này lên S3
       sau khi đã có ảnh. Cover/banner chưa có luồng upload trong backend.
    */

    USE comichub;
    GO

    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @AuthorUsername NVARCHAR(50) = N'demo_author';
    DECLARE @ReaderUsername NVARCHAR(50) = N'demo_reader';
    DECLARE @ModeratorUsername NVARCHAR(50) = N'demo_moderator';

    DECLARE @AuthorId BIGINT;
    DECLARE @ReaderId BIGINT;
    DECLARE @ModeratorId BIGINT;
    DECLARE @AuthorRoleId INT;
    DECLARE @ReaderRoleId INT;
    DECLARE @ModeratorRoleId INT;

    SELECT @AuthorRoleId = id FROM roles WHERE name = 'AUTHOR';
    SELECT @ReaderRoleId = id FROM roles WHERE name = 'USER';
    SELECT @ModeratorRoleId = id FROM roles WHERE name = 'MODERATOR';

    SELECT @AuthorId = u.id
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    WHERE u.username = @AuthorUsername
      AND u.status = 'ACTIVE'
      AND ur.role_id = @AuthorRoleId;

    SELECT @ReaderId = u.id
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    WHERE u.username = @ReaderUsername
      AND u.status = 'ACTIVE'
      AND ur.role_id = @ReaderRoleId;

    SELECT @ModeratorId = u.id
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    WHERE u.username = @ModeratorUsername
      AND u.status = 'ACTIVE'
      AND ur.role_id = @ModeratorRoleId;

    IF @AuthorRoleId IS NULL OR @ReaderRoleId IS NULL OR @ModeratorRoleId IS NULL
        THROW 51000, 'Run database/seed/Roles.sql before ReaderDemo.sql.', 1;
    IF @AuthorId IS NULL
        THROW 51001, 'Run ReaderDemoUsers.sql to create the demo AUTHOR account.', 1;
    IF @ReaderId IS NULL
        THROW 51002, 'Run ReaderDemoUsers.sql to create the demo USER account.', 1;
    IF @ModeratorId IS NULL
        THROW 51003, 'Run ReaderDemoUsers.sql to create the demo MODERATOR account.', 1;
    IF @AuthorId = @ReaderId OR @AuthorId = @ModeratorId OR @ReaderId = @ModeratorId
        THROW 51004, 'Use separate AUTHOR, USER, and MODERATOR accounts for demo data.', 1;

    DECLARE @MysteryCategoryId INT;
    DECLARE @FantasyCategoryId INT;
    DECLARE @RomanceCategoryId INT;
    DECLARE @ComicOneId BIGINT;
    DECLARE @ComicTwoId BIGINT;
    DECLARE @ComicOneChapterOneId BIGINT;
    DECLARE @ComicOneChapterTwoId BIGINT;
    DECLARE @ComicTwoChapterOneId BIGINT;
    DECLARE @ComicTwoChapterTwoId BIGINT;
    DECLARE @ChapterRevisionId BIGINT;
    DECLARE @RootCommentId BIGINT;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'bi-an')
            INSERT INTO categories (name, slug, description)
            VALUES (N'Bí ẩn', 'bi-an', N'Những câu chuyện về manh mối và bí mật.');
        IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'fantasy')
            INSERT INTO categories (name, slug, description)
            VALUES (N'Fantasy', 'fantasy', N'Thế giới giả tưởng và phép màu.');
        IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'lang-man')
            INSERT INTO categories (name, slug, description)
            VALUES (N'Lãng mạn', 'lang-man', N'Những câu chuyện tình cảm.');

        SELECT @MysteryCategoryId = id FROM categories WHERE slug = 'bi-an';
        SELECT @FantasyCategoryId = id FROM categories WHERE slug = 'fantasy';
        SELECT @RomanceCategoryId = id FROM categories WHERE slug = 'lang-man';

        IF NOT EXISTS (SELECT 1 FROM comics WHERE slug = 'nguoi-giu-den-suong')
            INSERT INTO comics (
                author_id, title, slug, description, cover_url, moderation_status,
                publication_status, reviewed_by, reviewed_at, submitted_at, published_at,
                view_count, rating_avg, rating_count, is_deleted)
            VALUES (
                @AuthorId, N'Người giữ đèn sương', 'nguoi-giu-den-suong',
                N'An thắp lại chiếc đèn cổ giữa thành phố chìm trong sương và lần theo những ký ức bị đánh cắp.',
                NULL, 'PUBLISHED', 'ONGOING', @ModeratorId,
                DATEADD(day, -8, SYSDATETIME()), DATEADD(day, -9, SYSDATETIME()),
                DATEADD(day, -8, SYSDATETIME()), 248, 0, 0, 0);

        IF NOT EXISTS (SELECT 1 FROM comics WHERE slug = 'ban-do-duoi-mua')
            INSERT INTO comics (
                author_id, title, slug, description, cover_url, moderation_status,
                publication_status, reviewed_by, reviewed_at, submitted_at, published_at,
                view_count, rating_avg, rating_count, is_deleted)
            VALUES (
                @AuthorId, N'Bản đồ dưới mưa', 'ban-do-duoi-mua',
                N'Một tấm bản đồ chỉ hiện đường đi khi trời mưa đưa Linh đến một ga tàu đã biến mất.',
                NULL, 'PUBLISHED', 'COMPLETED', @ModeratorId,
                DATEADD(day, -5, SYSDATETIME()), DATEADD(day, -6, SYSDATETIME()),
                DATEADD(day, -5, SYSDATETIME()), 173, 0, 0, 0);

        SELECT @ComicOneId = id FROM comics WHERE slug = 'nguoi-giu-den-suong';
        SELECT @ComicTwoId = id FROM comics WHERE slug = 'ban-do-duoi-mua';

        IF NOT EXISTS (
            SELECT 1 FROM comic_categories
            WHERE comic_id = @ComicOneId AND category_id = @MysteryCategoryId)
            INSERT INTO comic_categories (comic_id, category_id)
            VALUES (@ComicOneId, @MysteryCategoryId);
        IF NOT EXISTS (
            SELECT 1 FROM comic_categories
            WHERE comic_id = @ComicOneId AND category_id = @FantasyCategoryId)
            INSERT INTO comic_categories (comic_id, category_id)
            VALUES (@ComicOneId, @FantasyCategoryId);
        IF NOT EXISTS (
            SELECT 1 FROM comic_categories
            WHERE comic_id = @ComicTwoId AND category_id = @MysteryCategoryId)
            INSERT INTO comic_categories (comic_id, category_id)
            VALUES (@ComicTwoId, @MysteryCategoryId);
        IF NOT EXISTS (
            SELECT 1 FROM comic_categories
            WHERE comic_id = @ComicTwoId AND category_id = @RomanceCategoryId)
            INSERT INTO comic_categories (comic_id, category_id)
            VALUES (@ComicTwoId, @RomanceCategoryId);

        IF NOT EXISTS (SELECT 1 FROM chapters WHERE comic_id = @ComicOneId AND chapter_number = 1.0)
            INSERT INTO chapters (
                comic_id, chapter_number, title, status, page_count, view_count,
                reviewed_by, reviewed_at, published_at, is_deleted)
            VALUES (@ComicOneId, 1.0, N'Ánh sáng đầu tiên', 'PUBLISHED', 3, 104,
                    @ModeratorId, DATEADD(day, -7, SYSDATETIME()),
                    DATEADD(day, -7, SYSDATETIME()), 0);
        IF NOT EXISTS (SELECT 1 FROM chapters WHERE comic_id = @ComicOneId AND chapter_number = 2.0)
            INSERT INTO chapters (
                comic_id, chapter_number, title, status, page_count, view_count,
                reviewed_by, reviewed_at, published_at, is_deleted)
            VALUES (@ComicOneId, 2.0, N'Tiếng chuông trong sương', 'PUBLISHED', 3, 82,
                    @ModeratorId, DATEADD(day, -2, SYSDATETIME()),
                    DATEADD(day, -2, SYSDATETIME()), 0);
        IF NOT EXISTS (SELECT 1 FROM chapters WHERE comic_id = @ComicTwoId AND chapter_number = 1.0)
            INSERT INTO chapters (
                comic_id, chapter_number, title, status, page_count, view_count,
                reviewed_by, reviewed_at, published_at, is_deleted)
            VALUES (@ComicTwoId, 1.0, N'Tấm bản đồ kỳ lạ', 'PUBLISHED', 3, 96,
                    @ModeratorId, DATEADD(day, -4, SYSDATETIME()),
                    DATEADD(day, -4, SYSDATETIME()), 0);
        IF NOT EXISTS (SELECT 1 FROM chapters WHERE comic_id = @ComicTwoId AND chapter_number = 2.0)
            INSERT INTO chapters (
                comic_id, chapter_number, title, status, page_count, view_count,
                reviewed_by, reviewed_at, published_at, is_deleted)
            VALUES (@ComicTwoId, 2.0, N'Nhà ga không có trên bản đồ', 'PUBLISHED', 3, 77,
                    @ModeratorId, DATEADD(day, -1, SYSDATETIME()),
                    DATEADD(day, -1, SYSDATETIME()), 0);

        SELECT @ComicOneChapterOneId = id
        FROM chapters WHERE comic_id = @ComicOneId AND chapter_number = 1.0;
        SELECT @ComicOneChapterTwoId = id
        FROM chapters WHERE comic_id = @ComicOneId AND chapter_number = 2.0;
        SELECT @ComicTwoChapterOneId = id
        FROM chapters WHERE comic_id = @ComicTwoId AND chapter_number = 1.0;
        SELECT @ComicTwoChapterTwoId = id
        FROM chapters WHERE comic_id = @ComicTwoId AND chapter_number = 2.0;

        INSERT INTO chapter_pages (chapter_id, page_number, image_url)
        SELECT seed.chapter_id, seed.page_number,
               CONCAT('chapters/', seed.comic_id, '/', seed.chapter_id,
                      '/seed-page-', RIGHT(CONCAT('0', seed.page_number), 2), '.webp')
        FROM (VALUES
            (@ComicOneId, @ComicOneChapterOneId, 1),
            (@ComicOneId, @ComicOneChapterOneId, 2),
            (@ComicOneId, @ComicOneChapterOneId, 3),
            (@ComicOneId, @ComicOneChapterTwoId, 1),
            (@ComicOneId, @ComicOneChapterTwoId, 2),
            (@ComicOneId, @ComicOneChapterTwoId, 3),
            (@ComicTwoId, @ComicTwoChapterOneId, 1),
            (@ComicTwoId, @ComicTwoChapterOneId, 2),
            (@ComicTwoId, @ComicTwoChapterOneId, 3),
            (@ComicTwoId, @ComicTwoChapterTwoId, 1),
            (@ComicTwoId, @ComicTwoChapterTwoId, 2),
            (@ComicTwoId, @ComicTwoChapterTwoId, 3)
        ) AS seed(comic_id, chapter_id, page_number)
        WHERE NOT EXISTS (
            SELECT 1 FROM chapter_pages existing
            WHERE existing.chapter_id = seed.chapter_id
              AND existing.page_number = seed.page_number);

        IF NOT EXISTS (
            SELECT 1 FROM comic_revisions
            WHERE comic_id = @ComicOneId AND status = 'REJECTED'
              AND title = N'Người giữ đèn sương - bản nháp cũ')
            INSERT INTO comic_revisions (
                comic_id, submitted_by, title, description, cover_url, publication_status,
                status, reject_reason, reviewed_by, submitted_at, reviewed_at)
            VALUES (
                @ComicOneId, @AuthorId, N'Người giữ đèn sương - bản nháp cũ',
                N'Bản mô tả thử nghiệm đã bị từ chối để minh họa lịch sử revision.',
                NULL, 'ONGOING', 'REJECTED', N'Mô tả cần chỉnh sửa trước khi duyệt.',
                @ModeratorId, DATEADD(day, -10, SYSDATETIME()),
                DATEADD(day, -9, SYSDATETIME()));

        IF NOT EXISTS (
            SELECT 1 FROM chapter_revisions
            WHERE chapter_id = @ComicOneChapterOneId AND status = 'REJECTED')
            INSERT INTO chapter_revisions (
                chapter_id, submitted_by, chapter_number, title, status, reject_reason,
                reviewed_by, submitted_at, reviewed_at)
            VALUES (
                @ComicOneChapterOneId, @AuthorId, 1.0, N'Ánh sáng đầu tiên - bản cũ',
                'REJECTED', N'Cần chỉnh sửa nội dung trang cuối.',
                @ModeratorId, DATEADD(day, -6, SYSDATETIME()),
                DATEADD(day, -5, SYSDATETIME()));

        SELECT @ChapterRevisionId = id
        FROM chapter_revisions
        WHERE chapter_id = @ComicOneChapterOneId AND status = 'REJECTED';

        INSERT INTO chapter_revision_pages (
            revision_id, page_number, image_url, width, height, file_size, uploaded_for_revision)
        SELECT @ChapterRevisionId, page.page_number, page.image_url,
               page.width, page.height, page.file_size, 0
        FROM chapter_pages page
        WHERE page.chapter_id = @ComicOneChapterOneId
          AND NOT EXISTS (
              SELECT 1 FROM chapter_revision_pages existing
              WHERE existing.revision_id = @ChapterRevisionId
                AND existing.page_number = page.page_number);

        IF NOT EXISTS (
            SELECT 1 FROM comments
            WHERE user_id = @ReaderId AND comic_id = @ComicOneId
              AND content = N'Ánh sáng và không khí của chương mở đầu rất cuốn.')
            INSERT INTO comments (user_id, comic_id, chapter_id, content, status)
            VALUES (@ReaderId, @ComicOneId, @ComicOneChapterOneId,
                    N'Ánh sáng và không khí của chương mở đầu rất cuốn.', 'VISIBLE');

        SELECT TOP (1) @RootCommentId = id
        FROM comments
        WHERE user_id = @ReaderId AND comic_id = @ComicOneId
          AND content = N'Ánh sáng và không khí của chương mở đầu rất cuốn.'
        ORDER BY id;

        IF NOT EXISTS (
            SELECT 1 FROM comments
            WHERE user_id = @AuthorId AND comic_id = @ComicOneId
              AND parent_id = @RootCommentId)
            INSERT INTO comments (user_id, comic_id, chapter_id, parent_id, content, status)
            VALUES (@AuthorId, @ComicOneId, @ComicOneChapterOneId, @RootCommentId,
                    N'Cảm ơn bạn đã đọc, chương tiếp theo sẽ hé lộ thêm manh mối.', 'VISIBLE');

        IF NOT EXISTS (
            SELECT 1 FROM comments
            WHERE user_id = @ReaderId AND comic_id = @ComicTwoId
              AND content = N'Mình đoán nhà ga sẽ xuất hiện khi trời mưa lớn hơn.')
            INSERT INTO comments (user_id, comic_id, chapter_id, content, status)
            VALUES (@ReaderId, @ComicTwoId, @ComicTwoChapterOneId,
                    N'Mình đoán nhà ga sẽ xuất hiện khi trời mưa lớn hơn.', 'PENDING');

        IF NOT EXISTS (SELECT 1 FROM ratings WHERE user_id = @ReaderId AND comic_id = @ComicOneId)
            INSERT INTO ratings (user_id, comic_id, score, review)
            VALUES (@ReaderId, @ComicOneId, 5, N'Câu chuyện bí ẩn, hình ảnh giàu không khí.');
        IF NOT EXISTS (SELECT 1 FROM ratings WHERE user_id = @ReaderId AND comic_id = @ComicTwoId)
            INSERT INTO ratings (user_id, comic_id, score, review)
            VALUES (@ReaderId, @ComicTwoId, 4, N'Tình tiết nhẹ nhàng và có kết thúc trọn vẹn.');

        UPDATE comic
        SET rating_count = rating.total_count,
            rating_avg = rating.average_score
        FROM comics comic
        CROSS APPLY (
            SELECT COUNT(*) AS total_count,
                   CAST(ROUND(AVG(CAST(score AS DECIMAL(4, 2))), 2) AS DECIMAL(3, 2))
                       AS average_score
            FROM ratings
            WHERE comic_id = comic.id
        ) rating
        WHERE comic.id IN (@ComicOneId, @ComicTwoId);

        IF NOT EXISTS (SELECT 1 FROM bookmarks WHERE user_id = @ReaderId AND comic_id = @ComicOneId)
            INSERT INTO bookmarks (user_id, comic_id) VALUES (@ReaderId, @ComicOneId);

        IF NOT EXISTS (
            SELECT 1 FROM follows
            WHERE user_id = @ReaderId AND target_type = 'COMIC' AND comic_id = @ComicOneId)
            INSERT INTO follows (user_id, target_type, comic_id, notify_enabled)
            VALUES (@ReaderId, 'COMIC', @ComicOneId, 1);
        IF NOT EXISTS (
            SELECT 1 FROM follows
            WHERE user_id = @ReaderId AND target_type = 'CREATOR' AND creator_id = @AuthorId)
            INSERT INTO follows (user_id, target_type, creator_id, notify_enabled)
            VALUES (@ReaderId, 'CREATOR', @AuthorId, 1);

        IF NOT EXISTS (
            SELECT 1 FROM notifications
            WHERE user_id = @ReaderId AND chapter_id = @ComicOneChapterTwoId)
            INSERT INTO notifications (user_id, chapter_id, type, read_at)
            VALUES (@ReaderId, @ComicOneChapterTwoId, 'NEW_CHAPTER', NULL);

        IF NOT EXISTS (SELECT 1 FROM reading_history WHERE user_id = @ReaderId AND comic_id = @ComicOneId)
            INSERT INTO reading_history (user_id, comic_id, chapter_id, last_page_number)
            VALUES (@ReaderId, @ComicOneId, @ComicOneChapterOneId, 2);

        IF NOT EXISTS (
            SELECT 1 FROM reports
            WHERE reporter_id = @ReaderId AND target_type = 'COMMENT'
              AND target_id = @RootCommentId AND description = N'Báo cáo demo đã được xử lý.')
            INSERT INTO reports (
                reporter_id, target_type, target_id, reason, description,
                status, handled_by, handled_at, resolution_note)
            VALUES (
                @ReaderId, 'COMMENT', @RootCommentId, 'OTHER',
                N'Báo cáo demo đã được xử lý.', 'RESOLVED', @ModeratorId,
                DATEADD(day, -1, SYSDATETIME()), N'Bản ghi minh họa trạng thái report đã xử lý.');

        IF NOT EXISTS (
            SELECT 1 FROM moderation_logs
            WHERE comic_id = @ComicOneId AND moderator_id = @ModeratorId
              AND action = 'PUBLISH' AND note = N'Dữ liệu demo Reader.')
            INSERT INTO moderation_logs (comic_id, moderator_id, action, note)
            VALUES (@ComicOneId, @ModeratorId, 'PUBLISH', N'Dữ liệu demo Reader.');
        IF NOT EXISTS (
            SELECT 1 FROM moderation_logs
            WHERE comic_id = @ComicOneId AND chapter_id = @ComicOneChapterOneId
              AND moderator_id = @ModeratorId AND action = 'PUBLISH'
              AND note = N'Dữ liệu demo chapter Reader.')
            INSERT INTO moderation_logs (comic_id, chapter_id, moderator_id, action, note)
            VALUES (@ComicOneId, @ComicOneChapterOneId, @ModeratorId,
                    'PUBLISH', N'Dữ liệu demo chapter Reader.');

        COMMIT TRANSACTION;

        SELECT comic.id, comic.title, comic.slug, chapter.id AS chapter_id,
               chapter.chapter_number, chapter.title AS chapter_title, chapter.page_count
        FROM comics comic
        JOIN chapters chapter ON chapter.comic_id = comic.id
        WHERE comic.id IN (@ComicOneId, @ComicTwoId)
        ORDER BY comic.id, chapter.chapter_number;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
