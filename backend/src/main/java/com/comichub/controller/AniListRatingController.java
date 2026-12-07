package com.comichub.controller;

import com.comichub.dto.rating.RatingRequest;
import com.comichub.dto.rating.RatingResponse;
import com.comichub.service.RatingService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/anilist/{mediaId}/rating")
public class AniListRatingController {

    private final RatingService ratingService;

    public AniListRatingController(RatingService ratingService) {
        this.ratingService = ratingService;
    }

    @GetMapping
    public ResponseEntity<RatingResponse> getRating(@PathVariable Long mediaId) {
        return ResponseEntity.ok(ratingService.getAniListRating(mediaId));
    }

    @PutMapping
    public ResponseEntity<RatingResponse> rate(
            @PathVariable Long mediaId,
            @Valid @RequestBody RatingRequest request) {
        return ResponseEntity.ok(ratingService.rateAniList(mediaId, request));
    }
}
