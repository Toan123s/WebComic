package com.comichub.dto.mangadex;

import java.util.List;

public record MangaDexChapterResponse(
        String id,
        String chapter,
        String title,
        String language,
        String publishAt,
        int pages,
        String externalUrl,
        List<String> scanlationGroups) {
}
