package com.comichub.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

import java.time.Duration;
import java.util.UUID;

@Service
public class S3StorageService {

    private static final String CHAPTERS_PREFIX = "chapters/";
    private static final String AVATARS_PREFIX = "avatars/";
    private static final String COVERS_PREFIX = "covers/";

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;
    private final String bucket;
    private final Duration presignedUrlDuration;

    public S3StorageService(
            S3Client s3Client,
            S3Presigner s3Presigner,
            @Value("${app.aws.s3.bucket:}") String bucket,
            @Value("${app.aws.s3.presigned-url-expiration-seconds:900}")
                    long presignedUrlExpirationSeconds) {
        if (presignedUrlExpirationSeconds <= 0) {
            throw new IllegalArgumentException(
                    "Thời hạn presigned URL phải lớn hơn 0");
        }
        this.s3Client = s3Client;
        this.s3Presigner = s3Presigner;
        this.bucket = bucket;
        this.presignedUrlDuration = Duration.ofSeconds(presignedUrlExpirationSeconds);
    }

    public String createChapterPageKey(
            Long comicId, Long chapterId, String extension) {
        if (comicId == null || comicId <= 0 || chapterId == null || chapterId <= 0) {
            throw new IllegalArgumentException("Comic ID và chapter ID phải dương");
        }
        if (extension == null || !extension.matches("\\.(png|jpg|webp)")) {
            throw new IllegalArgumentException("Phần mở rộng ảnh không hợp lệ");
        }
        return CHAPTERS_PREFIX + comicId + "/" + chapterId + "/"
                + UUID.randomUUID() + extension;
    }

    public String createAvatarKey(Long userId, String extension) {
        if (userId == null || userId <= 0) {
            throw new IllegalArgumentException("User ID phải là số nguyên dương");
        }
        if (extension == null || !extension.matches("\\.(png|jpg|webp)")) {
            throw new IllegalArgumentException("Phần mở rộng ảnh không hợp lệ");
        }
        return AVATARS_PREFIX + userId + "/" + UUID.randomUUID() + extension;
    }

    public String createComicCoverKey(Long comicId, String extension) {
        if (comicId == null || comicId <= 0) {
            throw new IllegalArgumentException("Comic ID phải là số nguyên dương");
        }
        if (extension == null || !extension.matches("\\.(png|jpg|webp)")) {
            throw new IllegalArgumentException("Phần mở rộng ảnh không hợp lệ");
        }
        return COVERS_PREFIX + comicId + "/" + UUID.randomUUID() + extension;
    }

    public String comicCoverObjectKey(Long comicId, String fileName) {
        if (comicId == null || comicId <= 0 || fileName == null
                || !fileName.matches(
                        "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(png|jpg|webp)")) {
            throw new IllegalArgumentException("Comic cover key không hợp lệ");
        }
        return COVERS_PREFIX + comicId + "/" + fileName;
    }

    public void upload(String objectKey, FileStorageService.ValidatedImage image) {
        String validatedKey = validateObjectKey(objectKey);
        requireBucket();
        s3Client.putObject(
                PutObjectRequest.builder()
                        .bucket(bucket)
                        .key(validatedKey)
                        .contentType(image.contentType())
                        .contentLength(image.fileSize())
                        .build(),
                RequestBody.fromBytes(image.content()));
    }

    public String createPresignedGetUrl(String objectKey) {
        String validatedKey = validateObjectKey(objectKey);
        requireBucket();
        GetObjectRequest getObjectRequest = GetObjectRequest.builder()
                .bucket(bucket)
                .key(validatedKey)
                .build();
        PresignedGetObjectRequest presignedRequest = s3Presigner.presignGetObject(
                GetObjectPresignRequest.builder()
                        .signatureDuration(presignedUrlDuration)
                        .getObjectRequest(getObjectRequest)
                        .build());
        return presignedRequest.url().toExternalForm();
    }

    public byte[] download(String objectKey) {
        String validatedKey = validateObjectKey(objectKey);
        requireBucket();
        return s3Client.getObjectAsBytes(GetObjectRequest.builder()
                .bucket(bucket)
                .key(validatedKey)
                .build()).asByteArray();
    }

    public void delete(String objectKey) {
        String validatedKey = validateObjectKey(objectKey);
        requireBucket();
        s3Client.deleteObject(DeleteObjectRequest.builder()
                .bucket(bucket)
                .key(validatedKey)
                .build());
    }

    private String validateObjectKey(String objectKey) {
        if (objectKey == null
                || !(objectKey.startsWith(CHAPTERS_PREFIX)
                        || objectKey.startsWith(AVATARS_PREFIX)
                        || objectKey.startsWith(COVERS_PREFIX))
                || objectKey.contains("\\")
                || objectKey.contains("/../")
                || objectKey.endsWith("/..")
                || objectKey.contains("/./")
                || objectKey.endsWith("/.")) {
            throw new IllegalArgumentException("S3 Object Key không hợp lệ");
        }
        return objectKey;
    }

    private void requireBucket() {
        if (bucket == null || bucket.isBlank()) {
            throw new IllegalStateException(
                    "Cần cấu hình AWS_S3_BUCKET trước khi thao tác với ảnh");
        }
    }
}
