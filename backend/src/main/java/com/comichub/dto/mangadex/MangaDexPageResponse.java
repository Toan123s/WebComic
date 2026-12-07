package com.comichub.dto.mangadex;

import java.util.List;

public record MangaDexPageResponse(
        String chapterId,
        String chapter,
        String title,
        List<String> pages,
        List<String> scanlationGroups,
        String mangaDexChapterUrl) {
}
