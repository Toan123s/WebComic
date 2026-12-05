package com.comichub.service;

import com.comichub.dto.chapter.ChapterPageResponse;
import com.comichub.entity.Chapter;
import com.comichub.entity.ChapterPage;
import com.comichub.exception.ResourceNotFoundException;
import com.comichub.repository.ChapterPageRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class ChapterPageService {

    private static final Logger LOGGER = LoggerFactory.getLogger(ChapterPageService.class);
    private final ChapterService chapterService;
    private final ChapterPageRepository chapterPageRepository;
    private final FileStorageService fileStorageService;
    private final ChapterImageStorageService chapterImageStorageService;

    public ChapterPageService(
            ChapterService chapterService,
            ChapterPageRepository chapterPageRepository,
            FileStorageService fileStorageService,
            ChapterImageStorageService chapterImageStorageService) {
        this.chapterService = chapterService;
        this.chapterPageRepository = chapterPageRepository;
        this.fileStorageService = fileStorageService;
        this.chapterImageStorageService = chapterImageStorageService;
    }

    public List<ChapterPageResponse> getPages(Long chapterId) {
        chapterService.getAccessibleChapter(chapterId);
        return chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(chapterId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public List<ChapterPageResponse> uploadPages(Long chapterId, List<MultipartFile> files) {
        Chapter chapter = chapterService.getEditableChapter(chapterId);
        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException("Chọn ít nhất một ảnh để tải lên");
        }

        List<ChapterPage> existing = chapterPageRepository
                .findByChapter_IdOrderByPageNumberAsc(chapterId);
        int nextPageNumber = existing.stream()
                .map(ChapterPage::getPageNumber)
                .max(Comparator.naturalOrder())
                .orElse(0) + 1;
        List<String> uploadedKeys = new ArrayList<>();
        deleteUploadsOnRollback(uploadedKeys);
        List<ChapterPage> newPages = new ArrayList<>();

        for (int index = 0; index < files.size(); index++) {
            FileStorageService.ValidatedImage image =
                    fileStorageService.validate(files.get(index));
            String objectKey = chapterImageStorageService.createPageKey(
                    chapter.getComic().getId(), chapter.getId(), image.extension());
            uploadedKeys.add(objectKey);
            chapterImageStorageService.upload(objectKey, image);

            ChapterPage page = new ChapterPage();
            page.setChapter(chapter);
            page.setPageNumber(nextPageNumber + index);
            page.setImageUrl(objectKey);
            page.setWidth(image.width());
            page.setHeight(image.height());
            page.setFileSize(image.fileSize());
            newPages.add(page);
        }

        chapter.setPageCount(existing.size() + newPages.size());
        List<ChapterPage> savedPages = chapterPageRepository.saveAllAndFlush(newPages);
        return savedPages.stream().map(this::toResponse).toList();
    }

    @Transactional
    public List<ChapterPageResponse> reorderPages(Long chapterId, List<Long> pageIds) {
        Chapter chapter = chapterService.getEditableChapter(chapterId);
        List<ChapterPage> pages = chapterPageRepository
                .findByChapter_IdOrderByPageNumberAsc(chapterId);
        if (pageIds == null || pageIds.size() != pages.size()
                || new HashSet<>(pageIds).size() != pageIds.size()) {
            throw new IllegalArgumentException(
                    "Thứ tự trang phải chứa mỗi trang hiện có đúng một lần");
        }

        Map<Long, ChapterPage> pagesById = new HashMap<>();
        pages.forEach(page -> pagesById.put(page.getId(), page));
        Set<Long> currentIds = pagesById.keySet();
        if (!currentIds.equals(new HashSet<>(pageIds))) {
            throw new IllegalArgumentException(
                    "Danh sách trang không khớp với chapter hiện tại");
        }

        List<ChapterPage> orderedPages = pageIds.stream().map(pagesById::get).toList();
        renumberPages(orderedPages);
        chapter.setPageCount(orderedPages.size());
        return orderedPages.stream().map(this::toResponse).toList();
    }

    public ChapterImageDelivery getImageDelivery(Long pageId) {
        ChapterPage page = findPage(pageId);
        chapterService.getAccessibleChapter(page.getChapter().getId());
        return chapterImageStorageService.getImage(page.getImageUrl());
    }

    @Transactional
    public void deletePage(Long pageId) {
        ChapterPage page = findPage(pageId);
        Chapter chapter = chapterService.getEditableChapter(page.getChapter().getId());
        if (!Objects.equals(chapter.getId(), page.getChapter().getId())) {
            throw new ResourceNotFoundException("Không tìm thấy trang truyện");
        }

        List<ChapterPage> remaining = new ArrayList<>(
                chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(chapter.getId()));
        remaining.removeIf(item -> Objects.equals(item.getId(), pageId));
        String oldObjectKey = page.getImageUrl();

        chapterPageRepository.delete(page);
        chapterPageRepository.flush();
        renumberPages(remaining);
        chapter.setPageCount(remaining.size());
        deleteFileAfterCommit(oldObjectKey);
    }

    private void renumberPages(List<ChapterPage> pages) {
        if (pages.isEmpty()) {
            return;
        }
        int maximum = pages.stream()
                .map(ChapterPage::getPageNumber)
                .max(Comparator.naturalOrder())
                .orElse(0);
        int offset = maximum + pages.size() + 1;
        pages.forEach(page -> page.setPageNumber(page.getPageNumber() + offset));
        chapterPageRepository.saveAllAndFlush(pages);

        for (int index = 0; index < pages.size(); index++) {
            pages.get(index).setPageNumber(index + 1);
        }
        chapterPageRepository.saveAllAndFlush(pages);
    }

    private ChapterPage findPage(Long pageId) {
        if (pageId == null || pageId <= 0) {
            throw new IllegalArgumentException("ID trang phải là số nguyên dương");
        }
        return chapterPageRepository.findWithDetailsById(pageId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy trang có ID: " + pageId));
    }

    private ChapterPageResponse toResponse(ChapterPage page) {
        return new ChapterPageResponse(
                page.getId(),
                page.getPageNumber(),
                "/api/chapter-pages/" + page.getId() + "/image",
                page.getWidth(),
                page.getHeight(),
                page.getFileSize());
    }

    private void deleteUploadsOnRollback(List<String> objectKeys) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    objectKeys.forEach(ChapterPageService.this::deleteFileAndLogFailure);
                }
            }
        });
    }

    private void deleteFileAfterCommit(String objectKey) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_COMMITTED) {
                    deleteFileAndLogFailure(objectKey);
                }
            }
        });
    }

    private void deleteFileAndLogFailure(String objectKey) {
        try {
            chapterImageStorageService.delete(objectKey);
        } catch (RuntimeException exception) {
            LOGGER.error(
                    "Xóa S3 object thất bại sau transaction; dùng Object Key này để retry thủ công: {}",
                    objectKey,
                    exception);
        }
    }
}

