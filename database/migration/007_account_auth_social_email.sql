SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH('dbo.users', 'email_verified') IS NULL
BEGIN
    ALTER TABLE dbo.users
        ADD email_verified BIT NOT NULL
            CONSTRAINT DF_users_email_verified DEFAULT 1 WITH VALUES;
END;

IF OBJECT_ID('dbo.account_action_tokens', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.account_action_tokens (
        id BIGINT IDENTITY(1,1) NOT NULL,
        user_id BIGINT NOT NULL,
        token_hash CHAR(64) NOT NULL,
        token_type VARCHAR(30) NOT NULL,
        expires_at DATETIME2 NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_account_action_tokens_created_at DEFAULT SYSDATETIME(),
        consumed_at DATETIME2 NULL,
        CONSTRAINT PK_account_action_tokens PRIMARY KEY (id),
        CONSTRAINT UQ_account_action_tokens_hash UNIQUE (token_hash),
        CONSTRAINT FK_account_action_tokens_user FOREIGN KEY (user_id)
            REFERENCES dbo.users(id) ON DELETE CASCADE,
        CONSTRAINT CK_account_action_tokens_type CHECK (
            token_type IN ('EMAIL_VERIFICATION', 'PASSWORD_RESET')
        )
    );
    CREATE INDEX IX_account_action_tokens_user_type
        ON dbo.account_action_tokens(user_id, token_type, consumed_at);
END;

IF OBJECT_ID('dbo.social_accounts', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.social_accounts (
        id BIGINT IDENTITY(1,1) NOT NULL,
        user_id BIGINT NOT NULL,
        provider VARCHAR(20) NOT NULL,
        provider_user_id NVARCHAR(200) NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_social_accounts_created_at DEFAULT SYSDATETIME(),
        CONSTRAINT PK_social_accounts PRIMARY KEY (id),
        CONSTRAINT UQ_social_accounts_provider_user UNIQUE (provider, provider_user_id),
        CONSTRAINT UQ_social_accounts_user_provider UNIQUE (user_id, provider),
        CONSTRAINT FK_social_accounts_user FOREIGN KEY (user_id)
            REFERENCES dbo.users(id) ON DELETE CASCADE,
        CONSTRAINT CK_social_accounts_provider CHECK (provider IN ('GOOGLE', 'FACEBOOK'))
    );
END;

IF OBJECT_ID('dbo.oauth_login_codes', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.oauth_login_codes (
        id BIGINT IDENTITY(1,1) NOT NULL,
        user_id BIGINT NOT NULL,
        code_hash CHAR(64) NOT NULL,
        expires_at DATETIME2 NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_oauth_login_codes_created_at DEFAULT SYSDATETIME(),
        consumed_at DATETIME2 NULL,
        CONSTRAINT PK_oauth_login_codes PRIMARY KEY (id),
        CONSTRAINT UQ_oauth_login_codes_hash UNIQUE (code_hash),
        CONSTRAINT FK_oauth_login_codes_user FOREIGN KEY (user_id)
            REFERENCES dbo.users(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_oauth_login_codes_expiry ON dbo.oauth_login_codes(expires_at, consumed_at);
END;

COMMIT TRANSACTION;
