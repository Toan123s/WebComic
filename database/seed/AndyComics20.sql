/*
   Dữ liệu seed local cho Andy Comics #20 (June 1948).
   Chỉ chạy trên database phát triển comichub; không chạy trên production.
   Ảnh nguồn mặc định ở Pictures/Andy/Andy-020; script chép trang vào uploads/local.
*/

USE comichub;

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'comichub'
    THROW 51000, 'AndyComics20.sql chỉ được chạy trên database local comichub.', 1;

DECLARE @AuthorId BIGINT;
DECLARE @ModeratorId BIGINT;
DECLARE @ComicId BIGINT;
DECLARE @ChapterId BIGINT;
DECLARE @CategoryId INT;
DECLARE @ComicSlug VARCHAR(220) = 'andy-comics-20-june-1948';
DECLARE @CoverFileName VARCHAR(80) =
    '00000000-0000-4000-8000-000000000999.jpg';
DECLARE @Description NVARCHAR(MAX) =
    N'Andy Comics số 20, tháng 6/1948, do Ace Comics phát hành. '
    + N'Bản scan lấy từ Internet Archive: '
    + N'https://archive.org/details/AndyComics20June1948. '
    + N'Metadata nguồn hiện chưa xác định họa sĩ/tác giả nguyên tác; '
    + N'Demo Studio là tài khoản đăng lên ComicHub, không phải tác giả gốc. '
    + N'Giấy phép CC BY-NC-SA 3.0: ghi công nguồn, phi thương mại và '
    + N'chia sẻ cùng giấy phép.';
DECLARE @PageNumber INT = 1;
DECLARE @ImageUrl NVARCHAR(500);
DECLARE @PageFileName VARCHAR(80);
DECLARE @PageSuffix VARCHAR(12);
DECLARE @Now DATETIME2 = SYSDATETIME();

SELECT @AuthorId = u.id
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.id = ur.role_id
WHERE u.username = N'studio.demo'
  AND u.status = 'ACTIVE'
  AND r.name = 'AUTHOR';

IF @AuthorId IS NULL
    THROW 51001, 'Không tìm thấy tài khoản studio.demo đang hoạt động với role AUTHOR.', 1;

SELECT @ModeratorId = u.id
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.id = ur.role_id
WHERE u.username = N'demo_moderator'
  AND u.status = 'ACTIVE'
  AND r.name = 'MODERATOR';

IF @ModeratorId IS NULL
    THROW 51002, 'Không tìm thấy tài khoản demo_moderator đang hoạt động.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'hai-huoc')
        INSERT INTO categories (name, slug, description)
        VALUES (N'Hài hước', 'hai-huoc', N'Truyện tranh hài hước và giải trí.');

    SELECT @CategoryId = id
    FROM categories
    WHERE slug = 'hai-huoc';

    UPDATE categories
    SET name = N'Hài hước',
        description = N'Truyện tranh hài hước và giải trí.'
    WHERE id = @CategoryId;

    SELECT @ComicId = id
    FROM comics
    WHERE slug = @ComicSlug;

    IF @ComicId IS NOT NULL
       AND NOT EXISTS (
           SELECT 1 FROM comics
           WHERE id = @ComicId AND author_id = @AuthorId)
        THROW 51003, 'Slug Andy Comics #20 đã thuộc về tài khoản khác.', 1;

    IF @ComicId IS NULL
    BEGIN
        INSERT INTO comics (
            author_id, title, slug, description, cover_url, moderation_status,
            publication_status, reviewed_by, reviewed_at, submitted_at, published_at,
            view_count, rating_avg, rating_count, is_deleted)
        VALUES (
            @AuthorId, N'Andy Comics #20 (June 1948)', @ComicSlug, @Description,
            NULL, 'PUBLISHED',
            'COMPLETED', @ModeratorId, @Now, @Now, @Now, 0, 0, 0, 0);

        SET @ComicId = CONVERT(BIGINT, SCOPE_IDENTITY());
    END;

    UPDATE comics
    SET title = N'Andy Comics #20 (June 1948)',
        description = @Description,
        cover_url = CONCAT('/api/comics/', @ComicId, '/cover/', @CoverFileName),
        moderation_status = 'PUBLISHED',
        publication_status = 'COMPLETED',
        reject_reason = NULL,
        reviewed_by = @ModeratorId,
        reviewed_at = COALESCE(reviewed_at, @Now),
        submitted_at = COALESCE(submitted_at, @Now),
        published_at = COALESCE(published_at, @Now),
        is_deleted = 0,
        updated_at = @Now
    WHERE id = @ComicId;

    IF NOT EXISTS (
        SELECT 1 FROM comic_categories
        WHERE comic_id = @ComicId AND category_id = @CategoryId)
        INSERT INTO comic_categories (comic_id, category_id)
        VALUES (@ComicId, @CategoryId);

    SELECT @ChapterId = id
    FROM chapters
    WHERE comic_id = @ComicId AND chapter_number = 1.0;

    IF @ChapterId IS NULL
    BEGIN
        INSERT INTO chapters (
            comic_id, chapter_number, title, status, page_count, view_count,
            reviewed_by, reviewed_at, published_at, is_deleted)
        VALUES (
            @ComicId, 1.0, N'Số 20 - Toàn bộ 52 trang', 'PUBLISHED', 52, 0,
            @ModeratorId, @Now, @Now, 0);

        SET @ChapterId = CONVERT(BIGINT, SCOPE_IDENTITY());
    END;

    UPDATE chapters
    SET title = N'Số 20 - Toàn bộ 52 trang',
        status = 'PUBLISHED',
        reject_reason = NULL,
        page_count = 52,
        reviewed_by = @ModeratorId,
        reviewed_at = COALESCE(reviewed_at, @Now),
        published_at = COALESCE(published_at, @Now),
        is_deleted = 0,
        updated_at = @Now
    WHERE id = @ChapterId;

    IF EXISTS (
        SELECT 1 FROM chapter_pages
        WHERE chapter_id = @ChapterId
          AND (page_number < 1 OR page_number > 52))
        THROW 51004, 'Chapter Andy Comics #20 có trang ngoài khoảng 1-52.', 1;

    WHILE @PageNumber <= 52
    BEGIN
        SET @PageSuffix = RIGHT(
            '000000000000' + CONVERT(VARCHAR(12), @PageNumber), 12);
        SET @PageFileName = CONCAT(
            '00000000-0000-4000-8000-', @PageSuffix, '.jpg');
        SET @ImageUrl = CONCAT(
            'local/chapters/', @ComicId, '/', @ChapterId, '/', @PageFileName);

        IF EXISTS (
            SELECT 1 FROM chapter_pages
            WHERE chapter_id = @ChapterId
              AND page_number = @PageNumber
              AND image_url <> @ImageUrl)
            THROW 51005, 'Ảnh trang hiện tại không khớp với seed Andy Comics #20.', 1;

        IF NOT EXISTS (
            SELECT 1 FROM chapter_pages
            WHERE chapter_id = @ChapterId AND page_number = @PageNumber)
            INSERT INTO chapter_pages (chapter_id, page_number, image_url)
            VALUES (@ChapterId, @PageNumber, @ImageUrl);

        SET @PageNumber += 1;
    END;

    IF NOT EXISTS (
        SELECT 1 FROM moderation_logs
        WHERE comic_id = @ComicId AND chapter_id IS NULL
          AND moderator_id = @ModeratorId AND action = 'PUBLISH')
        INSERT INTO moderation_logs (comic_id, moderator_id, action, note)
        VALUES (
            @ComicId, @ModeratorId, 'PUBLISH',
            N'Dữ liệu seed local Andy Comics #20.');
    ELSE
        UPDATE moderation_logs
        SET note = N'Dữ liệu seed local Andy Comics #20.'
        WHERE comic_id = @ComicId AND chapter_id IS NULL
          AND moderator_id = @ModeratorId AND action = 'PUBLISH';

    IF NOT EXISTS (
        SELECT 1 FROM moderation_logs
        WHERE comic_id = @ComicId AND chapter_id = @ChapterId
          AND moderator_id = @ModeratorId AND action = 'PUBLISH')
        INSERT INTO moderation_logs (comic_id, chapter_id, moderator_id, action, note)
        VALUES (
            @ComicId, @ChapterId, @ModeratorId, 'PUBLISH',
            N'Dữ liệu seed local Andy Comics #20.');
    ELSE
        UPDATE moderation_logs
        SET note = N'Dữ liệu seed local Andy Comics #20.'
        WHERE comic_id = @ComicId AND chapter_id = @ChapterId
          AND moderator_id = @ModeratorId AND action = 'PUBLISH';

    COMMIT TRANSACTION;

    SELECT CONCAT('ANDY20_SEED|', @ComicId, '|', @ChapterId);
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
