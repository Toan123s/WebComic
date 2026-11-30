package com.comichub.backend;

import com.comichub.service.FileStorageService;
import com.comichub.service.S3StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

import java.net.URL;
import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class S3StorageServiceTest {

    private S3Client s3Client;
    private S3Presigner s3Presigner;
    private S3StorageService service;

    @BeforeEach
    void setUp() {
        s3Client = mock(S3Client.class);
        s3Presigner = mock(S3Presigner.class);
        service = new S3StorageService(s3Client, s3Presigner, "comic-test", 900);
    }

    @Test
    void createsUniqueChapterKeysWithValidatedImageExtension() {
        String first = service.createChapterPageKey(12L, 21L, ".png");
        String second = service.createChapterPageKey(12L, 21L, ".png");

        assertTrue(first.startsWith("chapters/12/21/"));
        assertTrue(first.endsWith(".png"));
        assertFalse(first.equals(second));
    }

    @Test
    void createsUniqueAvatarKeysScopedToTheUser() {
        String first = service.createAvatarKey(12L, ".webp");
        String second = service.createAvatarKey(12L, ".webp");

        assertTrue(first.startsWith("avatars/12/"));
        assertTrue(first.endsWith(".webp"));
        assertFalse(first.equals(second));
    }

    @Test
    void uploadSendsImageBytesAndMetadataToConfiguredBucket() {
        FileStorageService.ValidatedImage image = new FileStorageService.ValidatedImage(
                new byte[] {1, 2, 3}, "image/png", ".png", 2, 3, 3);

        service.upload("chapters/12/21/page.png", image);

        ArgumentCaptor<PutObjectRequest> request =
                ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3Client).putObject(request.capture(), any(RequestBody.class));
        assertEquals("comic-test", request.getValue().bucket());
        assertEquals("chapters/12/21/page.png", request.getValue().key());
        assertEquals("image/png", request.getValue().contentType());
        assertEquals(3L, request.getValue().contentLength());
    }

    @Test
    void createsShortLivedPresignedUrlForStoredObjectKey() throws Exception {
        PresignedGetObjectRequest presigned = mock(PresignedGetObjectRequest.class);
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class)))
                .thenReturn(presigned);
        when(presigned.url()).thenReturn(
                new URL("https://comic-test.s3.amazonaws.com/chapters/12/21/page.png?sig=x"));

        String url = service.createPresignedGetUrl("chapters/12/21/page.png");

        assertEquals(
                "https://comic-test.s3.amazonaws.com/chapters/12/21/page.png?sig=x",
                url);
        ArgumentCaptor<GetObjectPresignRequest> request =
                ArgumentCaptor.forClass(GetObjectPresignRequest.class);
        verify(s3Presigner).presignGetObject(request.capture());
        assertEquals(Duration.ofSeconds(900), request.getValue().signatureDuration());
        assertEquals("comic-test", request.getValue().getObjectRequest().bucket());
        assertEquals("chapters/12/21/page.png", request.getValue().getObjectRequest().key());
    }

    @Test
    void deletesTheRequestedObjectByBucketAndKey() {
        service.delete("chapters/12/21/page.png");

        ArgumentCaptor<DeleteObjectRequest> request =
                ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3Client).deleteObject(request.capture());
        assertEquals("comic-test", request.getValue().bucket());
        assertEquals("chapters/12/21/page.png", request.getValue().key());
    }

    @Test
    void rejectsObjectKeysOutsideManagedPrefixes() {
        assertThrows(IllegalArgumentException.class,
                () -> service.createPresignedGetUrl("other/private.png"));
        assertThrows(IllegalArgumentException.class,
                () -> service.delete("chapters/12/../../outside.png"));
        assertThrows(IllegalArgumentException.class,
                () -> service.delete("avatars/12/../../outside.png"));
    }

    @Test
    void failsClearlyWhenBucketIsNotConfigured() {
        S3StorageService unconfigured = new S3StorageService(
                s3Client, s3Presigner, "", 900);

        assertThrows(IllegalStateException.class,
                () -> unconfigured.createPresignedGetUrl("chapters/12/21/page.png"));
    }
}
