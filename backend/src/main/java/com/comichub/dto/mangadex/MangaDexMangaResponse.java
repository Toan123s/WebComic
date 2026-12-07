package com.comichub.dto.mangadex;

import java.util.List;

public record MangaDexMangaResponse(
        String id,
        String title,
        String nativeTitle,
        String coverUrl,
        String status,
        int year,
        List<String> altTitles,
        List<String> scanlationGroups) {
}
