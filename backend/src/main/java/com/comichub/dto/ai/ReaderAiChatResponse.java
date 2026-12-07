package com.comichub.dto.ai;

import com.comichub.dto.anilist.AniListMediaResponse;
import com.comichub.dto.comic.ComicSummaryResponse;

import java.util.List;

public record ReaderAiChatResponse(
        Long conversationId,
        String reply,
        List<ComicSummaryResponse> recommendations,
        List<AniListMediaResponse> aniListRecommendations
) {
    public ReaderAiChatResponse(String reply, List<ComicSummaryResponse> recommendations) {
        this(null, reply, recommendations, List.of());
    }

    public ReaderAiChatResponse(
            Long conversationId,
            String reply,
            List<ComicSummaryResponse> recommendations) {
        this(conversationId, reply, recommendations, List.of());
    }

    public ReaderAiChatResponse(
            String reply,
            List<ComicSummaryResponse> recommendations,
            List<AniListMediaResponse> aniListRecommendations) {
        this(null, reply, recommendations, aniListRecommendations);
    }
}
