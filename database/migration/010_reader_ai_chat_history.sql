SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.reader_ai_conversations', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.reader_ai_conversations (
        id BIGINT IDENTITY(1,1) NOT NULL,
        user_id BIGINT NOT NULL,
        title NVARCHAR(120) NOT NULL,
        created_at DATETIME2 NOT NULL,
        updated_at DATETIME2 NOT NULL,
        CONSTRAINT PK_reader_ai_conversations PRIMARY KEY (id),
        CONSTRAINT FK_reader_ai_conversations_user FOREIGN KEY (user_id)
            REFERENCES dbo.users(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_reader_ai_conversations_user_updated
        ON dbo.reader_ai_conversations(user_id, updated_at DESC);
END;

IF OBJECT_ID('dbo.reader_ai_chat_messages', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.reader_ai_chat_messages (
        id BIGINT IDENTITY(1,1) NOT NULL,
        conversation_id BIGINT NOT NULL,
        role VARCHAR(10) NOT NULL,
        content NVARCHAR(MAX) NOT NULL,
        recommended_comic_ids NVARCHAR(500) NULL,
        created_at DATETIME2 NOT NULL,
        CONSTRAINT PK_reader_ai_chat_messages PRIMARY KEY (id),
        CONSTRAINT FK_reader_ai_chat_messages_conversation FOREIGN KEY (conversation_id)
            REFERENCES dbo.reader_ai_conversations(id) ON DELETE CASCADE,
        CONSTRAINT CK_reader_ai_chat_messages_role CHECK (role IN ('USER', 'ASSISTANT'))
    );
    CREATE INDEX IX_reader_ai_chat_messages_conversation
        ON dbo.reader_ai_chat_messages(conversation_id, id);
END;

COMMIT TRANSACTION;
