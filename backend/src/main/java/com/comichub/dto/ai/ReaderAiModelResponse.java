package com.comichub.dto.ai;

import java.util.List;

public record ReaderAiModelResponse(
        String reply,
        List<Long> recommendedComicIds
) {
}
