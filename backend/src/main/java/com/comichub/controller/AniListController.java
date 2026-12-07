package com.comichub.controller;

import com.comichub.dto.anilist.AniListMediaResponse;
import com.comichub.dto.anilist.AniListSearchResponse;
import com.comichub.service.AniListService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/anilist/media")
public class AniListController {

    private final AniListService aniListService;

    public AniListController(AniListService aniListService) {
        this.aniListService = aniListService;
    }

    @GetMapping
    public ResponseEntity<AniListSearchResponse> search(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String genre,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "24") int perPage) {
        return ResponseEntity.ok(aniListService.search(search, genre, status, sort, page, perPage));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AniListMediaResponse> getById(@PathVariable long id) {
        return ResponseEntity.ok(aniListService.getById(id));
    }
}
