package com.comichub.dto.ai;

import com.comichub.dto.anilist.AniListMediaResponse;
import com.comichub.dto.comic.ComicSummaryResponse;

import java.time.LocalDateTime;
import java.util.List;

public record ReaderAiConversationMessageResponse(
        Long id,
        String role,
        String content,
        LocalDateTime createdAt,
        List<ComicSummaryResponse> recommendations,
        List<AniListMediaResponse> aniListRecommendations
) {
    public ReaderAiConversationMessageResponse(
            Long id,
            String role,
            String content,
            LocalDateTime createdAt,
            List<ComicSummaryResponse> recommendations) {
        this(id, role, content, createdAt, recommendations, List.of());
    }
}
