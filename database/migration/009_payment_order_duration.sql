SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH('dbo.payment_orders', 'duration_months') IS NULL
BEGIN
    EXEC sys.sp_executesql N'
        ALTER TABLE dbo.payment_orders
            ADD duration_months INT NOT NULL
                CONSTRAINT DF_payment_orders_duration_months DEFAULT (1) WITH VALUES;';
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = 'CK_payment_orders_duration_months'
        AND parent_object_id = OBJECT_ID('dbo.payment_orders')
)
BEGIN
    EXEC sys.sp_executesql N'
        ALTER TABLE dbo.payment_orders
            ADD CONSTRAINT CK_payment_orders_duration_months CHECK (
                (plan_code = ''READER_AI'' AND duration_months IN (1, 6))
                OR (plan_code = ''CREATOR'' AND duration_months = 1)
            );';
END;

COMMIT TRANSACTION;
