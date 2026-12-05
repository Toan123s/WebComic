package com.comichub.backend;

import com.comichub.entity.Chapter;
import com.comichub.entity.ChapterPage;
import com.comichub.entity.Comic;
import com.comichub.repository.ChapterPageRepository;
import com.comichub.service.ChapterPageService;
import com.comichub.service.ChapterService;
import com.comichub.service.ChapterImageStorageService;
import com.comichub.service.FileStorageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.unit.DataSize;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChapterPageServiceTest {

    @Mock
    private ChapterService chapterService;
    @Mock
    private ChapterPageRepository chapterPageRepository;
    @Mock
    private ChapterImageStorageService chapterImageStorageService;

    private ChapterPageService chapterPageService;

    @BeforeEach
    void setUp() {
        chapterPageService = new ChapterPageService(
                chapterService,
                chapterPageRepository,
                new FileStorageService(DataSize.ofMegabytes(10)),
                chapterImageStorageService);
    }

    @AfterEach
    void clearTransactionSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void uploadedImagesAppendSequentialPageNumbersInRequestOrder() throws Exception {
        Chapter chapter = chapter(21L, 12L);
        ChapterPage first = page(chapter, 1, "chapters/12/21/first.png");
        ChapterPage second = page(chapter, 2, "chapters/12/21/second.png");
        when(chapterService.getEditableChapter(21L)).thenReturn(chapter);
        when(chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(21L))
                .thenReturn(List.of(first, second));
        when(chapterImageStorageService.createPageKey(12L, 21L, ".png"))
                .thenReturn("chapters/12/21/new-1.png", "chapters/12/21/new-2.png");
        when(chapterPageRepository.saveAllAndFlush(anyList()))
                .thenAnswer(invocation -> invocation.getArgument(0));
        TransactionSynchronizationManager.initSynchronization();

        var result = chapterPageService.uploadPages(21L, List.of(
                image("first.png", createPng()),
                image("second.png", createPng())));

        assertEquals(List.of(3, 4), result.stream().map(item -> item.pageNumber()).toList());
        assertEquals(4, chapter.getPageCount());
        verify(chapterImageStorageService).upload(
                org.mockito.ArgumentMatchers.eq("chapters/12/21/new-1.png"),
                argThat(image -> "image/png".equals(image.contentType())
                        && image.width() == 1
                        && image.height() == 1));
        verify(chapterPageRepository).saveAllAndFlush(anyList());
    }

    @Test
    void failedBatchUploadCleansPreviouslyUploadedObjectsAfterRollback() throws Exception {
        Chapter chapter = chapter(21L, 12L);
        when(chapterService.getEditableChapter(21L)).thenReturn(chapter);
        when(chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(21L))
                .thenReturn(List.of());
        when(chapterImageStorageService.createPageKey(12L, 21L, ".png"))
                .thenReturn("chapters/12/21/first.png");
        TransactionSynchronizationManager.initSynchronization();

        assertThrows(IllegalArgumentException.class, () -> chapterPageService.uploadPages(
                21L,
                List.of(image("valid.png", createPng()), image("invalid.png", "not an image".getBytes()))));

        completeTransaction(TransactionSynchronization.STATUS_ROLLED_BACK);
        verify(chapterImageStorageService).delete("chapters/12/21/first.png");
        verify(chapterPageRepository, never()).saveAllAndFlush(anyList());
    }

    @Test
    void databaseFailureAfterUploadCleansAllObjectsAfterRollback() throws Exception {
        Chapter chapter = chapter(21L, 12L);
        when(chapterService.getEditableChapter(21L)).thenReturn(chapter);
        when(chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(21L))
                .thenReturn(List.of());
        when(chapterImageStorageService.createPageKey(12L, 21L, ".png"))
                .thenReturn("chapters/12/21/first.png", "chapters/12/21/second.png");
        doThrow(new DataIntegrityViolationException("test persistence failure"))
                .when(chapterPageRepository).saveAllAndFlush(anyList());
        TransactionSynchronizationManager.initSynchronization();

        assertThrows(DataIntegrityViolationException.class,
                () -> chapterPageService.uploadPages(21L, List.of(
                        image("first.png", createPng()),
                        image("second.png", createPng()))));

        completeTransaction(TransactionSynchronization.STATUS_ROLLED_BACK);
        verify(chapterImageStorageService).delete("chapters/12/21/first.png");
        verify(chapterImageStorageService).delete("chapters/12/21/second.png");
    }

    @Test
    void s3UploadFailureSchedulesCleanupForPotentiallyCreatedObject() throws Exception {
        Chapter chapter = chapter(21L, 12L);
        when(chapterService.getEditableChapter(21L)).thenReturn(chapter);
        when(chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(21L))
                .thenReturn(List.of());
        when(chapterImageStorageService.createPageKey(12L, 21L, ".png"))
                .thenReturn("chapters/12/21/uncertain.png");
        doThrow(new IllegalStateException("network timeout"))
                .when(chapterImageStorageService).upload(any(), any());
        TransactionSynchronizationManager.initSynchronization();

        assertThrows(IllegalStateException.class,
                () -> chapterPageService.uploadPages(
                        21L, List.of(image("page.png", createPng()))));

        completeTransaction(TransactionSynchronization.STATUS_ROLLED_BACK);
        verify(chapterImageStorageService).delete("chapters/12/21/uncertain.png");
    }

    @Test
    void emptyBatchIsRejectedBeforePersistence() {
        when(chapterService.getEditableChapter(21L)).thenReturn(chapter(21L, 12L));

        assertThrows(IllegalArgumentException.class,
                () -> chapterPageService.uploadPages(21L, List.of()));
        verify(chapterPageRepository, never()).saveAllAndFlush(anyList());
    }

    @Test
    void nonOwnerCannotUploadPages() throws Exception {
        doThrow(new AccessDeniedException("forbidden"))
                .when(chapterService).getEditableChapter(21L);
        assertThrows(AccessDeniedException.class,
                () -> chapterPageService.uploadPages(
                        21L, List.of(image("page.png", createPng()))));
        verify(chapterImageStorageService, never()).upload(any(), any());
    }

    @Test
    void deletingPageRemovesS3ObjectOnlyAfterDatabaseCommit() {
        Chapter chapter = chapter(21L, 12L);
        ChapterPage page = page(chapter, 1, "chapters/12/21/page.png");
        page.setId(41L);
        when(chapterPageRepository.findWithDetailsById(41L))
                .thenReturn(Optional.of(page));
        when(chapterService.getEditableChapter(21L)).thenReturn(chapter);
        when(chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(21L))
                .thenReturn(List.of(page));
        TransactionSynchronizationManager.initSynchronization();

        chapterPageService.deletePage(41L);

        verify(chapterImageStorageService, never()).delete(any());
        completeTransaction(TransactionSynchronization.STATUS_COMMITTED);
        verify(chapterImageStorageService).delete("chapters/12/21/page.png");
    }

    @Test
    void reorderPagesPersistsTheRequestedOrder() {
        Chapter chapter = chapter(21L, 12L);
        ChapterPage first = page(chapter, 1, "chapters/12/21/first.png");
        first.setId(41L);
        ChapterPage second = page(chapter, 2, "chapters/12/21/second.png");
        second.setId(42L);
        when(chapterService.getEditableChapter(21L)).thenReturn(chapter);
        when(chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(21L))
                .thenReturn(List.of(first, second));
        when(chapterPageRepository.saveAllAndFlush(anyList()))
                .thenAnswer(invocation -> invocation.getArgument(0));

        List<com.comichub.dto.chapter.ChapterPageResponse> result =
                chapterPageService.reorderPages(21L, List.of(42L, 41L));

        assertEquals(List.of(42L, 41L), result.stream().map(
                com.comichub.dto.chapter.ChapterPageResponse::id).toList());
        assertEquals(List.of(1, 2), result.stream().map(
                com.comichub.dto.chapter.ChapterPageResponse::pageNumber).toList());
    }

    private Chapter chapter(Long chapterId, Long comicId) {
        Chapter chapter = new Chapter();
        chapter.setId(chapterId);
        Comic comic = new Comic();
        comic.setId(comicId);
        chapter.setComic(comic);
        return chapter;
    }

    private ChapterPage page(Chapter chapter, int number, String objectKey) {
        ChapterPage page = new ChapterPage();
        page.setChapter(chapter);
        page.setPageNumber(number);
        page.setImageUrl(objectKey);
        return page;
    }

    private MockMultipartFile image(String name, byte[] bytes) {
        return new MockMultipartFile("files", name, "image/png", bytes);
    }

    private byte[] createPng() throws Exception {
        BufferedImage image = new BufferedImage(1, 1, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        ImageIO.write(image, "png", output);
        return output.toByteArray();
    }

    private void completeTransaction(int status) {
        for (TransactionSynchronization synchronization
                : TransactionSynchronizationManager.getSynchronizations()) {
            synchronization.afterCompletion(status);
        }
    }
}
