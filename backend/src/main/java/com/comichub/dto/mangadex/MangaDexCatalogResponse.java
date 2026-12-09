package com.comichub.dto.mangadex;

import java.util.List;

public record MangaDexCatalogResponse(
        List<MangaDexMangaResponse> items,
        int currentPage,
        boolean hasNextPage,
        long total) {
}
