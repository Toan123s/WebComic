package com.comichub.dto.anilist;

import java.util.List;

public record AniListMediaResponse(
        long id,
        String title,
        String nativeTitle,
        String coverUrl,
        String description,
        List<String> authors,
        List<String> genres,
        String status,
        Integer releaseYear,
        String sourceUrl,
        Integer averageScore,
        Integer popularity,
        Long updatedAt,
        List<String> synonyms) {
}
