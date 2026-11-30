package com.comichub.dto.ai;

import com.comichub.dto.comic.ComicSummaryResponse;

import java.util.List;

public record ReaderAiChatResponse(
        String reply,
        List<ComicSummaryResponse> recommendations
) {
}
