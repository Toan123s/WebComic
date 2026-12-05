package com.comichub.controller;

import com.comichub.dto.chapter.ChapterPageResponse;
import com.comichub.dto.chapter.PageOrderRequest;
import com.comichub.service.ChapterImageDelivery;
import com.comichub.service.ChapterPageService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.util.List;

@RestController
@Validated
public class ChapterPageController {

    private final ChapterPageService chapterPageService;

    public ChapterPageController(ChapterPageService chapterPageService) {
        this.chapterPageService = chapterPageService;
    }

    @GetMapping("/api/chapters/{chapterId}/pages")
    public ResponseEntity<List<ChapterPageResponse>> getPages(
            @PathVariable Long chapterId) {
        return ResponseEntity.ok(chapterPageService.getPages(chapterId));
    }

    @PostMapping(
            value = "/api/chapters/{chapterId}/pages",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)")
    public ResponseEntity<List<ChapterPageResponse>> uploadPages(
            @PathVariable Long chapterId,
            @RequestParam("files") @NotEmpty List<MultipartFile> files) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(chapterPageService.uploadPages(chapterId, files));
    }

    @PutMapping("/api/chapters/{chapterId}/pages/order")
    @PreAuthorize("hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)")
    public ResponseEntity<List<ChapterPageResponse>> reorderPages(
            @PathVariable Long chapterId,
            @Valid @RequestBody PageOrderRequest request) {
        return ResponseEntity.ok(
                chapterPageService.reorderPages(chapterId, request.pageIds()));
    }

    @DeleteMapping("/api/chapter-pages/{pageId}")
    @PreAuthorize("hasRole('AUTHOR') and @subscriptionAccessService.hasActiveCreatorPlan(authentication.name)")
    public ResponseEntity<Void> deletePage(@PathVariable Long pageId) {
        chapterPageService.deletePage(pageId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/chapter-pages/{pageId}/image")
    public ResponseEntity<?> getPageImage(@PathVariable Long pageId) {
        ChapterImageDelivery delivery = chapterPageService.getImageDelivery(pageId);
        if (delivery.isRedirect()) {
            URI imageUrl = delivery.redirectUri();
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(imageUrl)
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
}

