package com.comichub.dto.ai;

import java.time.LocalDateTime;

public record ReaderAiConversationResponse(
        Long id,
        String title,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
