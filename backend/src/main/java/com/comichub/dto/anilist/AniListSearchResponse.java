package com.comichub.dto.anilist;

import java.util.List;

public record AniListSearchResponse(
        List<AniListMediaResponse> items,
        int currentPage,
        boolean hasNextPage,
        int total) {
}
