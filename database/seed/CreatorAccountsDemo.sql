/*
   Tạo 6 tài khoản Creator dùng thử trên database local comichub.
   Các tài khoản có USER + AUTHOR và gói CREATOR được cấp miễn phí 1 năm.
   Không tạo payment order hoặc doanh thu; không chạy trên staging/production.
*/

USE comichub;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'comichub'
    THROW 51210, 'CreatorAccountsDemo.sql chỉ được chạy trên database local comichub.', 1;

DECLARE @PasswordHash NVARCHAR(255) =
    N'$2a$10$ujLUP.08AP7BcoN7Qxh28uHAnOgTucqtStU6BXuN.w8mDU8FTAYhy';
DECLARE @UserRoleId INT;
DECLARE @AuthorRoleId INT;
DECLARE @Now DATETIME2 = SYSDATETIME();

DECLARE @Creators TABLE (
    creator_number TINYINT NOT NULL PRIMARY KEY,
    username NVARCHAR(50) NOT NULL UNIQUE,
    email NVARCHAR(100) NOT NULL UNIQUE,
    display_name NVARCHAR(100) NOT NULL,
    days_ago INT NOT NULL
);

INSERT INTO @Creators (creator_number, username, email, display_name, days_ago)
VALUES
    (1, N'creator_sample_01', N'creator.sample.01@example.test', N'Tác giả mẫu 01', 0),
    (2, N'creator_sample_02', N'creator.sample.02@example.test', N'Tác giả mẫu 02', 1),
    (3, N'creator_sample_03', N'creator.sample.03@example.test', N'Tác giả mẫu 03', 2),
    (4, N'creator_sample_04', N'creator.sample.04@example.test', N'Tác giả mẫu 04', 3),
    (5, N'creator_sample_05', N'creator.sample.05@example.test', N'Tác giả mẫu 05', 4),
    (6, N'creator_sample_06', N'creator.sample.06@example.test', N'Tác giả mẫu 06', 5);

SELECT @UserRoleId = id FROM roles WHERE name = 'USER';
SELECT @AuthorRoleId = id FROM roles WHERE name = 'AUTHOR';

IF @UserRoleId IS NULL OR @AuthorRoleId IS NULL
    THROW 51211, 'Không tìm thấy role USER hoặc AUTHOR; hãy chạy Roles.sql trước.', 1;

IF EXISTS (
    SELECT 1
    FROM @Creators seed
    JOIN users existing ON existing.username = seed.username
    WHERE existing.email <> seed.email OR existing.status <> 'ACTIVE')
    THROW 51212, 'Một username Creator mẫu đã được dùng cho tài khoản khác hoặc không ACTIVE.', 1;

IF EXISTS (
    SELECT 1
    FROM @Creators seed
    JOIN users existing ON existing.email = seed.email
    WHERE existing.username <> seed.username)
    THROW 51213, 'Một email Creator mẫu đã được dùng cho username khác.', 1;

IF EXISTS (
    SELECT 1
    FROM @Creators seed
    JOIN users existing ON existing.username = seed.username
    JOIN user_roles ur ON ur.user_id = existing.id
    JOIN roles assigned_role ON assigned_role.id = ur.role_id
    WHERE assigned_role.name NOT IN ('USER', 'AUTHOR'))
    THROW 51214, 'Tài khoản Creator mẫu có role ngoài USER/AUTHOR; hãy kiểm tra trước khi seed.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    INSERT INTO users (
        username, email, password_hash, display_name, status, email_verified,
        created_at, updated_at)
    SELECT seed.username, seed.email, @PasswordHash, seed.display_name,
           'ACTIVE', 1, DATEADD(day, -seed.days_ago, @Now),
           DATEADD(day, -seed.days_ago, @Now)
    FROM @Creators seed
    WHERE NOT EXISTS (
        SELECT 1
        FROM users existing
        WHERE existing.username = seed.username);

    UPDATE existing
    SET password_hash = @PasswordHash,
        display_name = seed.display_name,
        email_verified = 1,
        created_at = DATEADD(day, -seed.days_ago, @Now),
        updated_at = DATEADD(day, -seed.days_ago, @Now)
    FROM users existing
    JOIN @Creators seed ON seed.username = existing.username
    WHERE existing.email = seed.email;

    INSERT INTO user_roles (user_id, role_id)
    SELECT existing.id, required_role.role_id
    FROM users existing
    JOIN @Creators seed ON seed.username = existing.username
    CROSS JOIN (VALUES (@UserRoleId), (@AuthorRoleId)) required_role(role_id)
    WHERE NOT EXISTS (
        SELECT 1
        FROM user_roles assigned
        WHERE assigned.user_id = existing.id
          AND assigned.role_id = required_role.role_id);

    UPDATE existing
    SET status = 'ACTIVE',
        starts_at = @Now,
        expires_at = DATEADD(day, 365, @Now),
        updated_at = @Now
    FROM subscriptions existing
    JOIN users creator ON creator.id = existing.user_id
    JOIN @Creators seed ON seed.username = creator.username
    WHERE existing.plan_code = 'CREATOR';

    INSERT INTO subscriptions (
        user_id, plan_code, status, starts_at, expires_at, updated_at)
    SELECT creator.id, 'CREATOR', 'ACTIVE', @Now,
           DATEADD(day, 365, @Now), @Now
    FROM @Creators seed
    JOIN users creator ON creator.username = seed.username
    WHERE NOT EXISTS (
        SELECT 1
        FROM subscriptions existing
        WHERE existing.user_id = creator.id
          AND existing.plan_code = 'CREATOR');

    COMMIT TRANSACTION;

    SELECT CONCAT('CREATOR_DEMO_SEED|', COUNT(*))
    FROM @Creators;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
