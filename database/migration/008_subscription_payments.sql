SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.subscriptions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.subscriptions (
        id BIGINT IDENTITY(1,1) NOT NULL,
        user_id BIGINT NOT NULL,
        plan_code VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL,
        starts_at DATETIME2 NOT NULL,
        expires_at DATETIME2 NOT NULL,
        updated_at DATETIME2 NOT NULL,
        CONSTRAINT PK_subscriptions PRIMARY KEY (id),
        CONSTRAINT UQ_subscriptions_user_plan UNIQUE (user_id, plan_code),
        CONSTRAINT FK_subscriptions_user FOREIGN KEY (user_id)
            REFERENCES dbo.users(id) ON DELETE CASCADE,
        CONSTRAINT CK_subscriptions_plan CHECK (plan_code IN ('READER_AI', 'CREATOR')),
        CONSTRAINT CK_subscriptions_status CHECK (status IN ('ACTIVE', 'CANCELLED', 'EXPIRED'))
    );
    CREATE INDEX IX_subscriptions_access
        ON dbo.subscriptions(user_id, plan_code, status, expires_at);
END;

IF OBJECT_ID('dbo.payment_orders', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.payment_orders (
        id BIGINT IDENTITY(1,1) NOT NULL,
        user_id BIGINT NOT NULL,
        txn_ref VARCHAR(64) NOT NULL,
        plan_code VARCHAR(20) NOT NULL,
        amount_vnd BIGINT NOT NULL,
        status VARCHAR(20) NOT NULL,
        gateway_transaction_no VARCHAR(100) NULL,
        response_code VARCHAR(10) NULL,
        transaction_status VARCHAR(10) NULL,
        created_at DATETIME2 NOT NULL,
        expires_at DATETIME2 NOT NULL,
        paid_at DATETIME2 NULL,
        CONSTRAINT PK_payment_orders PRIMARY KEY (id),
        CONSTRAINT UQ_payment_orders_txn_ref UNIQUE (txn_ref),
        CONSTRAINT FK_payment_orders_user FOREIGN KEY (user_id)
            REFERENCES dbo.users(id) ON DELETE CASCADE,
        CONSTRAINT CK_payment_orders_plan CHECK (plan_code IN ('READER_AI', 'CREATOR')),
        CONSTRAINT CK_payment_orders_status CHECK (status IN ('PENDING', 'PAID', 'FAILED')),
        CONSTRAINT CK_payment_orders_amount CHECK (amount_vnd > 0)
    );
    CREATE INDEX IX_payment_orders_user_created
        ON dbo.payment_orders(user_id, created_at DESC);
END;

COMMIT TRANSACTION;
