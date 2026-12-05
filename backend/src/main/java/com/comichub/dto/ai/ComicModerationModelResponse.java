package com.comichub.dto.ai;

public record ComicModerationModelResponse(
        String decision,
        String category,
        Double confidence,
        String reason
) {
}
