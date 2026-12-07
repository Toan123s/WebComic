package com.comichub.controller;

import com.comichub.dto.bookmark.AniListBookmarkRequest;
import com.comichub.dto.bookmark.BookmarkResponse;
import com.comichub.service.BookmarkService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/anilist/{mediaId}/bookmark")
public class AniListBookmarkController {

    private final BookmarkService bookmarkService;

    public AniListBookmarkController(BookmarkService bookmarkService) {
        this.bookmarkService = bookmarkService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER', 'AUTHOR')")
    public ResponseEntity<BookmarkResponse> addBookmark(
            @PathVariable Long mediaId,
            @Valid @RequestBody AniListBookmarkRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(bookmarkService.addAniListBookmark(mediaId, request));
    }
}
