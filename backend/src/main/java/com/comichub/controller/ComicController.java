/**
 * DỰ ÁN: ComicHub
 * FILE: ComicController.java
 * PHỤ TRÁCH: TV1 - Backend và Security
 * MỤC ĐÍCH: Điểm tiếp nhận HTTP cho chức năng Comic.
 * TRẠNG THÁI: ENDPOINT COMIC ĐÃ TRIỂN KHAI, CÓ ROLE/OWNERSHIP CHECK.
 * CÒN THIẾU: Endpoint phải được cập nhật cùng RBAC matrix khi thêm mới.
 */

package com.comichub.controller;

import com.comichub.dto.comic.ComicCreateRequest;
import com.comichub.dto.comic.ComicEditResponse;
import com.comichub.dto.comic.ComicPageResponse;
import com.comichub.dto.comic.ComicResponse;
import com.comichub.dto.comic.ComicRevisionResponse;
import com.comichub.dto.comic.ComicSummaryResponse;
import com.comichub.dto.comic.ComicUpdateRequest;
import com.comichub.service.ChapterImageDelivery;
import com.comichub.service.ComicService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/comics")
public class ComicController {

    private final ComicService comicService;

    public ComicController(ComicService comicService) {
        this.comicService = comicService;
    }

    @GetMapping
    public ResponseEntity<List<ComicSummaryResponse>> getPublicComics() {
        return ResponseEntity.ok(comicService.getPublicComics());
    }

    @GetMapping("/search")
    public ResponseEntity<ComicPageResponse<ComicSummaryResponse>> searchPublicComics(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) String publicationStatus,
            @RequestParam(defaultValue = "publishedAt") String sortBy,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(comicService.searchPublicComics(
                keyword, categoryId, publicationStatus, sortBy, page, size));
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('AUTHOR')")
    public ResponseEntity<List<ComicSummaryResponse>> getMyComics() {
        return ResponseEntity.ok(comicService.getMyComics());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ComicResponse> getComicById(@PathVariable Long id) {
        return ResponseEntity.ok(comicService.getComicById(id));
    }

    @GetMapping("/{id}/cover/{fileName}")
    public ResponseEntity<?> getCoverImage(
            @PathVariable Long id, @PathVariable String fileName) {
        ChapterImageDelivery delivery = comicService.getCoverImageDelivery(id, fileName);
        if (delivery.isRedirect()) {
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(delivery.redirectUri())
                    .header(HttpHeaders.CACHE_CONTROL, "no-store")
                    .header("Referrer-Policy", "no-referrer")
                    .build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(delivery.contentType()))
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header("Referrer-Policy", "no-referrer")
                .body(delivery.content());
    }

    @GetMapping("/{id}/recommendations")
    public ResponseEntity<ComicPageResponse<ComicSummaryResponse>> getRecommendations(
            @PathVariable Long id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "6") int size) {
        return ResponseEntity.ok(comicService.getRecommendations(id, page, size));
    }

    @GetMapping("/{id}/revisions")
    public ResponseEntity<List<ComicRevisionResponse>> getComicRevisions(
            @PathVariable Long id) {
        return ResponseEntity.ok(comicService.getComicRevisions(id));
    }

    @PostMapping
    @PreAuthorize("hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)")
    public ResponseEntity<ComicResponse> createComic(
            @Valid @RequestBody ComicCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(comicService.createComic(request));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)")
    public ResponseEntity<ComicEditResponse> updateComic(
            @PathVariable Long id,
            @Valid @RequestBody ComicUpdateRequest request) {
        return ResponseEntity.ok(comicService.updateComic(id, request));
    }

    @PostMapping(value = "/{id}/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)")
    public ResponseEntity<ComicEditResponse> uploadCover(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @Valid @RequestPart(value = "request", required = false)
                    ComicUpdateRequest request) {
        return ResponseEntity.ok(comicService.uploadCover(id, file, request));
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize("hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)")
    public ResponseEntity<ComicResponse> submitForReview(@PathVariable Long id) {
        return ResponseEntity.ok(comicService.submitForReview(id));
    }

    @PatchMapping("/{id}/publish")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ComicResponse> publishComic(@PathVariable Long id) {
        return ResponseEntity.ok(comicService.publishComic(id));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name))")
    public ResponseEntity<Void> deleteComic(@PathVariable Long id) {
        comicService.deleteComic(id);
        return ResponseEntity.noContent().build();
    }
}
