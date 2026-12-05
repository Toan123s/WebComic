package com.comichub.backend;

import com.comichub.exception.ResourceNotFoundException;
import com.comichub.service.ChapterImageStorageService;
import com.comichub.service.FileStorageService;
import com.comichub.service.S3StorageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.util.unit.DataSize;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ChapterImageStorageServiceTest {

    @TempDir
    Path tempDirectory;

    @Test
    void localModeStoresAndServesImagesWithoutUsingS3() throws Exception {
        S3StorageService s3StorageService = mock(S3StorageService.class);
        when(s3StorageService.createChapterPageKey(12L, 21L, ".png"))
                .thenReturn("chapters/12/21/12345678-1234-1234-1234-123456789abc.png");
        ChapterImageStorageService service = new ChapterImageStorageService(
                s3StorageService, "local", tempDirectory.toString());
        byte[] content = new byte[] {1, 2, 3};
        FileStorageService.ValidatedImage image = new FileStorageService.ValidatedImage(
                content, "image/png", ".png", 1, 1, content.length);

        String key = service.createPageKey(12L, 21L, ".png");
        service.upload(key, image);
        var delivery = service.getImage(key);

        assertEquals(
                "local/chapters/12/21/12345678-1234-1234-1234-123456789abc.png",
                key);
        assertEquals("image/png", delivery.contentType());
        assertArrayEquals(content, delivery.content());
        verify(s3StorageService, never()).upload(key, image);
        verify(s3StorageService, never()).createPresignedGetUrl(key);

        service.delete(key);
        assertThrows(ResourceNotFoundException.class, () -> service.getImage(key));
    }

    @Test
    void localModeRejectsTraversalKeys() {
        ChapterImageStorageService service = new ChapterImageStorageService(
                mock(S3StorageService.class), "local", tempDirectory.toString());

        assertThrows(IllegalArgumentException.class,
                () -> service.getImage("local/chapters/12/21/../../outside.png"));
    }

    @Test
    void s3ModeKeepsUsingPresignedUrls() {
        S3StorageService s3StorageService = mock(S3StorageService.class);
        ChapterImageStorageService service = new ChapterImageStorageService(
                s3StorageService, "s3", tempDirectory.toString());
        String key = "chapters/12/21/page.png";
        when(s3StorageService.createPresignedGetUrl(key))
                .thenReturn("https://example.test/page.png?signature=temporary");

        var delivery = service.getImage(key);

        assertEquals("https://example.test/page.png?signature=temporary",
                delivery.redirectUri().toString());
        verify(s3StorageService).createPresignedGetUrl(key);
    }
}
