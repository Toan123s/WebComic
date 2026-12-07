USE comichub;
GO

SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID('dbo.bookmarks', 'U') IS NULL
   OR OBJECT_ID('dbo.follows', 'U') IS NULL
   OR OBJECT_ID('dbo.comments', 'U') IS NULL
   OR OBJECT_ID('dbo.ratings', 'U') IS NULL
BEGIN
    ;THROW 50000, 'Social tables must exist before applying this migration.', 1;
END;
GO

IF EXISTS (SELECT 1 FROM sys.key_constraints
           WHERE name = 'UQ_bookmarks_user_comic'
             AND parent_object_id = OBJECT_ID('dbo.bookmarks'))
    ALTER TABLE dbo.bookmarks DROP CONSTRAINT UQ_bookmarks_user_comic;
GO

IF EXISTS (SELECT 1 FROM sys.key_constraints
           WHERE name = 'UQ_ratings_user_comic'
             AND parent_object_id = OBJECT_ID('dbo.ratings'))
    ALTER TABLE dbo.ratings DROP CONSTRAINT UQ_ratings_user_comic;
GO

IF COL_LENGTH('dbo.bookmarks', 'anilist_media_id') IS NULL
    ALTER TABLE dbo.bookmarks ADD anilist_media_id BIGINT NULL;
IF COL_LENGTH('dbo.bookmarks', 'anilist_title') IS NULL
    ALTER TABLE dbo.bookmarks ADD anilist_title NVARCHAR(300) NULL;
IF COL_LENGTH('dbo.bookmarks', 'anilist_cover_url') IS NULL
    ALTER TABLE dbo.bookmarks ADD anilist_cover_url NVARCHAR(1000) NULL;
IF COL_LENGTH('dbo.bookmarks', 'comic_id') IS NOT NULL
    ALTER TABLE dbo.bookmarks ALTER COLUMN comic_id BIGINT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = 'CK_bookmarks_target'
                 AND parent_object_id = OBJECT_ID('dbo.bookmarks'))
    ALTER TABLE dbo.bookmarks ADD CONSTRAINT CK_bookmarks_target CHECK (
        (comic_id IS NOT NULL AND anilist_media_id IS NULL)
        OR (comic_id IS NULL AND anilist_media_id IS NOT NULL)
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'UX_bookmarks_user_comic'
                 AND object_id = OBJECT_ID('dbo.bookmarks'))
    CREATE UNIQUE INDEX UX_bookmarks_user_comic
        ON dbo.bookmarks (user_id, comic_id) WHERE comic_id IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'UX_bookmarks_user_anilist'
                 AND object_id = OBJECT_ID('dbo.bookmarks'))
    CREATE UNIQUE INDEX UX_bookmarks_user_anilist
        ON dbo.bookmarks (user_id, anilist_media_id) WHERE anilist_media_id IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'IX_bookmarks_anilist_id'
                 AND object_id = OBJECT_ID('dbo.bookmarks'))
    CREATE INDEX IX_bookmarks_anilist_id ON dbo.bookmarks (anilist_media_id);
GO

IF COL_LENGTH('dbo.follows', 'anilist_media_id') IS NULL
    ALTER TABLE dbo.follows ADD anilist_media_id BIGINT NULL;
IF COL_LENGTH('dbo.follows', 'anilist_title') IS NULL
    ALTER TABLE dbo.follows ADD anilist_title NVARCHAR(300) NULL;
IF COL_LENGTH('dbo.follows', 'anilist_cover_url') IS NULL
    ALTER TABLE dbo.follows ADD anilist_cover_url NVARCHAR(1000) NULL;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'CK_follows_target'
             AND parent_object_id = OBJECT_ID('dbo.follows'))
    ALTER TABLE dbo.follows DROP CONSTRAINT CK_follows_target;
ALTER TABLE dbo.follows ADD CONSTRAINT CK_follows_target CHECK (
    (target_type = 'COMIC' AND comic_id IS NOT NULL AND creator_id IS NULL
        AND anilist_media_id IS NULL)
    OR (target_type = 'CREATOR' AND comic_id IS NULL AND creator_id IS NOT NULL
        AND anilist_media_id IS NULL)
    OR (target_type = 'ANILIST' AND comic_id IS NULL AND creator_id IS NULL
        AND anilist_media_id IS NOT NULL AND anilist_title IS NOT NULL)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'UX_follows_user_anilist'
                 AND object_id = OBJECT_ID('dbo.follows'))
    CREATE UNIQUE INDEX UX_follows_user_anilist
        ON dbo.follows (user_id, anilist_media_id) WHERE target_type = 'ANILIST';
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'IX_follows_anilist_id'
                 AND object_id = OBJECT_ID('dbo.follows'))
    CREATE INDEX IX_follows_anilist_id ON dbo.follows (anilist_media_id);
GO

IF COL_LENGTH('dbo.ratings', 'anilist_media_id') IS NULL
    ALTER TABLE dbo.ratings ADD anilist_media_id BIGINT NULL;
IF COL_LENGTH('dbo.ratings', 'anilist_title') IS NULL
    ALTER TABLE dbo.ratings ADD anilist_title NVARCHAR(300) NULL;
IF COL_LENGTH('dbo.ratings', 'comic_id') IS NOT NULL
    ALTER TABLE dbo.ratings ALTER COLUMN comic_id BIGINT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = 'CK_ratings_target'
                 AND parent_object_id = OBJECT_ID('dbo.ratings'))
    ALTER TABLE dbo.ratings ADD CONSTRAINT CK_ratings_target CHECK (
        (comic_id IS NOT NULL AND anilist_media_id IS NULL)
        OR (comic_id IS NULL AND anilist_media_id IS NOT NULL)
    );
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'UX_ratings_user_comic'
                 AND object_id = OBJECT_ID('dbo.ratings'))
    CREATE UNIQUE INDEX UX_ratings_user_comic
        ON dbo.ratings (user_id, comic_id) WHERE comic_id IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'UX_ratings_user_anilist'
                 AND object_id = OBJECT_ID('dbo.ratings'))
    CREATE UNIQUE INDEX UX_ratings_user_anilist
        ON dbo.ratings (user_id, anilist_media_id) WHERE anilist_media_id IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'IX_ratings_anilist_id'
                 AND object_id = OBJECT_ID('dbo.ratings'))
    CREATE INDEX IX_ratings_anilist_id ON dbo.ratings (anilist_media_id);
GO

IF COL_LENGTH('dbo.comments', 'anilist_media_id') IS NULL
    ALTER TABLE dbo.comments ADD anilist_media_id BIGINT NULL;
IF COL_LENGTH('dbo.comments', 'anilist_title') IS NULL
    ALTER TABLE dbo.comments ADD anilist_title NVARCHAR(300) NULL;
IF COL_LENGTH('dbo.comments', 'comic_id') IS NOT NULL
    ALTER TABLE dbo.comments ALTER COLUMN comic_id BIGINT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = 'CK_comments_target'
                 AND parent_object_id = OBJECT_ID('dbo.comments'))
    ALTER TABLE dbo.comments ADD CONSTRAINT CK_comments_target CHECK (
        (comic_id IS NOT NULL AND anilist_media_id IS NULL)
        OR (comic_id IS NULL AND anilist_media_id IS NOT NULL AND chapter_id IS NULL)
    );
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name = 'IX_comments_anilist_created'
                 AND object_id = OBJECT_ID('dbo.comments'))
    CREATE INDEX IX_comments_anilist_created
        ON dbo.comments (anilist_media_id, created_at DESC);
GO
