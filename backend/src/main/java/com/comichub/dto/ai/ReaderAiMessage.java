package com.comichub.dto.ai;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReaderAiMessage(
        @NotBlank @Size(max = 10) String role,
        @NotBlank @Size(max = 1000) String content
) {
}
