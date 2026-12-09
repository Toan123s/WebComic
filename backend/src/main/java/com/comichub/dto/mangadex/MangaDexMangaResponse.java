package com.comichub.dto.mangadex;

import java.util.List;

public record MangaDexMangaResponse(
        String id,
        String title,
        String nativeTitle,
        String coverUrl,
        Long aniListId,
        String status,
        int year,
        String description,
        List<String> authors,
        List<String> artists,
        List<String> genres,
        String updatedAt,
        List<String> altTitles,
        List<String> scanlationGroups) {
}
