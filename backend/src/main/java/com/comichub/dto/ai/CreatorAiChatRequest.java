package com.comichub.dto.ai;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record CreatorAiChatRequest(
        @NotBlank @Size(max = 500) String message,
        @NotNull @Positive Long comicId,
        @Positive Long chapterId,
        @Positive Long conversationId
) {
}
