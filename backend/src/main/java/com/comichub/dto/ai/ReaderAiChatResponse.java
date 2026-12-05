package com.comichub.dto.ai;

import com.comichub.dto.comic.ComicSummaryResponse;

import java.util.List;

public record ReaderAiChatResponse(
        Long conversationId,
        String reply,
        List<ComicSummaryResponse> recommendations
) {
    public ReaderAiChatResponse(String reply, List<ComicSummaryResponse> recommendations) {
        this(null, reply, recommendations);
    }
}
