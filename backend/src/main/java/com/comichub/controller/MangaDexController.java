package com.comichub.controller;

import com.comichub.dto.mangadex.MangaDexChapterResponse;
import com.comichub.dto.mangadex.MangaDexCatalogResponse;
import com.comichub.dto.mangadex.MangaDexMangaResponse;
import com.comichub.dto.mangadex.MangaDexPageResponse;
import com.comichub.service.MangaDexService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/mangadex")
public class MangaDexController {
    private final MangaDexService mangaDexService;

    public MangaDexController(MangaDexService mangaDexService) {
        this.mangaDexService = mangaDexService;
    }

    @GetMapping("/catalog")
    public ResponseEntity<MangaDexCatalogResponse> catalog(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "latestUploadedChapter") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return ResponseEntity.ok(mangaDexService.getCatalog(keyword, status, sort, page, size));
    }

    @GetMapping("/manga")
    public ResponseEntity<MangaDexMangaResponse> findManga(
            @RequestParam String title,
            @RequestParam(required = false) String nativeTitle) {
        return ResponseEntity.ok(mangaDexService.findManga(title, nativeTitle));
    }

    @GetMapping("/search")
    public ResponseEntity<List<MangaDexMangaResponse>> searchManga(
            @RequestParam String title,
            @RequestParam(required = false) String nativeTitle,
            @RequestParam(name = "synonyms[]", required = false) List<String> synonyms) {
        return ResponseEntity.ok(mangaDexService.searchManga(title, nativeTitle, synonyms));
    }

    @GetMapping("/manga/{mangaId}")
    public ResponseEntity<MangaDexMangaResponse> getManga(@PathVariable String mangaId) {
        return ResponseEntity.ok(mangaDexService.getManga(mangaId));
    }

    @GetMapping("/manga/{mangaId}/chapters")
    public ResponseEntity<List<MangaDexChapterResponse>> chapters(
            @PathVariable String mangaId,
            @RequestParam(defaultValue = "en") String language) {
        return ResponseEntity.ok(mangaDexService.listChapters(mangaId, language));
    }

    @GetMapping("/manga/{mangaId}/chapters/latest")
    public ResponseEntity<List<MangaDexChapterResponse>> latestChapters(
            @PathVariable String mangaId,
            @RequestParam(defaultValue = "all") String language,
            @RequestParam(defaultValue = "4") int count) {
        return ResponseEntity.ok(mangaDexService.listLatestChapters(mangaId, language, count));
    }

    @GetMapping("/manga/{mangaId}/chapters/first")
    public ResponseEntity<List<MangaDexChapterResponse>> firstChapters(
            @PathVariable String mangaId,
            @RequestParam(defaultValue = "all") String language) {
        return ResponseEntity.ok(mangaDexService.listFirstChapters(mangaId, language));
    }

    @GetMapping("/chapter/{chapterId}/pages")
    public ResponseEntity<MangaDexPageResponse> pages(@PathVariable String chapterId) {
        return ResponseEntity.ok(mangaDexService.getPages(chapterId));
    }
}
