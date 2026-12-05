package com.comichub.dto.ai;

public record CommentModerationModelResponse(
        String decision,
        String category,
        Double confidence
) {
}
