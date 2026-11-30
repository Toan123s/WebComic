package com.comichub.service;

import com.comichub.entity.Chapter;
import com.comichub.entity.ChapterPage;
import com.comichub.entity.Comic;
import com.comichub.repository.ChapterPageRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ChapterPageAccessTest {

    @Test
    void inaccessibleChapterDoesNotReceivePresignedS3Url() {
        ChapterService chapterService = mock(ChapterService.class);
        ChapterPageRepository pageRepository = mock(ChapterPageRepository.class);
        FileStorageService fileStorageService = mock(FileStorageService.class);
        S3StorageService s3StorageService = mock(S3StorageService.class);
        ChapterPageService service = new ChapterPageService(
                chapterService, pageRepository, fileStorageService, s3StorageService);

        Chapter chapter = new Chapter();
        chapter.setId(21L);
        ChapterPage page = new ChapterPage();
        page.setId(41L);
        page.setChapter(chapter);
        page.setImageUrl("chapters/12/21/page.png");
        when(pageRepository.findWithDetailsById(41L)).thenReturn(Optional.of(page));
        org.mockito.Mockito.doThrow(new AccessDeniedException("forbidden"))
                .when(chapterService).getAccessibleChapter(21L);

        assertThrows(AccessDeniedException.class, () -> service.getImageUrl(41L));
        verify(s3StorageService, never()).createPresignedGetUrl(
                "chapters/12/21/page.png");
    }
}
