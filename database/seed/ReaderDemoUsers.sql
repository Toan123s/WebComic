/* ComicHub - development-only demo accounts.
   Run after Create_Tables.sql and Roles.sql, before ReaderDemo.sql.
   Do not run against cloud, staging, or production databases.
   Existing accounts with these usernames are not assigned a new password.
*/

USE comichub;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @PasswordHash NVARCHAR(255) =
    N'$2a$10$1wPGV8F.CP6rZLBFvxcpQ.bV5dHfe71x.FDAH9b2rky1V1x3z91dS';
DECLARE @UserRoleId INT;
DECLARE @AuthorRoleId INT;
DECLARE @ModeratorRoleId INT;

SELECT @UserRoleId = id FROM roles WHERE name = 'USER';
SELECT @AuthorRoleId = id FROM roles WHERE name = 'AUTHOR';
SELECT @ModeratorRoleId = id FROM roles WHERE name = 'MODERATOR';

IF @UserRoleId IS NULL OR @AuthorRoleId IS NULL OR @ModeratorRoleId IS NULL
BEGIN
    ;THROW 51100, 'Run database/seed/Roles.sql before ReaderDemoUsers.sql.', 1;
END;

IF EXISTS (
    SELECT 1
    FROM (VALUES
        (N'demo_author', N'demo.author@example.test'),
        (N'demo_reader', N'demo.reader@example.test'),
        (N'demo_moderator', N'demo.moderator@example.test')
    ) AS demo(username, email)
    JOIN users u ON u.username = demo.username
    WHERE u.email <> demo.email
)
OR EXISTS (
    SELECT 1
    FROM (VALUES
        (N'demo_author', N'demo.author@example.test'),
        (N'demo_reader', N'demo.reader@example.test'),
        (N'demo_moderator', N'demo.moderator@example.test')
    ) AS demo(username, email)
    JOIN users u ON u.email = demo.email
    WHERE u.username <> demo.username
)
BEGIN
    ;THROW 51101, 'A demo username or email is already used by another account.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM users WHERE username = N'demo_author')
    BEGIN
        INSERT INTO users (username, email, password_hash, display_name)
        VALUES (N'demo_author', N'demo.author@example.test', @PasswordHash, N'Demo Author');
    END;

    IF NOT EXISTS (SELECT 1 FROM users WHERE username = N'demo_reader')
    BEGIN
        INSERT INTO users (username, email, password_hash, display_name)
        VALUES (N'demo_reader', N'demo.reader@example.test', @PasswordHash, N'Demo Reader');
    END;

    IF NOT EXISTS (SELECT 1 FROM users WHERE username = N'demo_moderator')
    BEGIN
        INSERT INTO users (username, email, password_hash, display_name)
        VALUES (N'demo_moderator', N'demo.moderator@example.test', @PasswordHash, N'Demo Moderator');
    END;

    IF EXISTS (
        SELECT 1
        FROM users
        WHERE username IN (N'demo_author', N'demo_reader', N'demo_moderator')
          AND status <> 'ACTIVE'
    )
    BEGIN
        ;THROW 51102, 'Demo accounts must be ACTIVE before seeding reader data.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM users u
        JOIN user_roles ur ON ur.user_id = u.id
        JOIN roles r ON r.id = ur.role_id
        WHERE u.username IN (N'demo_author', N'demo_reader', N'demo_moderator')
          AND NOT EXISTS (
              SELECT 1
              FROM (VALUES
                  (N'demo_author', 'USER'),
                  (N'demo_author', 'AUTHOR'),
                  (N'demo_reader', 'USER'),
                  (N'demo_moderator', 'USER'),
                  (N'demo_moderator', 'MODERATOR')
              ) AS expected(username, role_name)
              WHERE expected.username = u.username
                AND expected.role_name = r.name
          )
    )
    BEGIN
        ;THROW 51103, 'A demo account has an unexpected role; review it before continuing.', 1;
    END;

    INSERT INTO user_roles (user_id, role_id)
    SELECT u.id, r.id
    FROM (VALUES
        (N'demo_author', 'USER'),
        (N'demo_author', 'AUTHOR'),
        (N'demo_reader', 'USER'),
        (N'demo_moderator', 'USER'),
        (N'demo_moderator', 'MODERATOR')
    ) AS assignment(username, role_name)
    JOIN users u ON u.username = assignment.username
    JOIN roles r ON r.name = assignment.role_name
    WHERE NOT EXISTS (
        SELECT 1
        FROM user_roles ur
        WHERE ur.user_id = u.id
          AND ur.role_id = r.id
    );

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT u.username, u.status, r.name AS role
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.id = ur.role_id
WHERE u.username IN (N'demo_author', N'demo_reader', N'demo_moderator')
ORDER BY u.username, r.name;
GO
