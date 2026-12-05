package com.comichub.dto.ai;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ReaderAiChatRequest(
        @NotBlank @Size(max = 500) String message,
        @NotNull @Size(max = 8) List<@NotNull @Valid ReaderAiMessage> history,
        Long conversationId
) {
    public ReaderAiChatRequest(String message, List<ReaderAiMessage> history) {
        this(message, history, null);
    }
}
