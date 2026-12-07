package com.comichub.service;

import com.comichub.exception.ResourceNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class ChapterImageStorageService {

    private static final Logger LOGGER =
            LoggerFactory.getLogger(ChapterImageStorageService.class);
    private static final String LOCAL_PREFIX = "local/";
    private static final Pattern LOCAL_IMAGE_KEY = Pattern.compile(
            "^local/(?:chapters/[1-9][0-9]*/[1-9][0-9]*/|covers/[1-9][0-9]*/)"
                    + "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-"
                    + "[0-9a-f]{12}\\.(png|jpg|webp)$");

    private final S3StorageService s3StorageService;
    private final boolean localMode;
    private final Path localDirectory;

    public ChapterImageStorageService(
            S3StorageService s3StorageService,
            @Value("${app.chapter-image-storage.mode:s3}") String mode,
            @Value("${app.chapter-image-storage.local-directory:../uploads}")
                    String localDirectory) {
        this.s3StorageService = s3StorageService;
        if (!"s3".equalsIgnoreCase(mode) && !"local".equalsIgnoreCase(mode)) {
            throw new IllegalArgumentException(
                    "CHAPTER_IMAGE_STORAGE_MODE phải là s3 hoặc local");
        }
        this.localMode = "local".equalsIgnoreCase(mode);
        this.localDirectory = Path.of(localDirectory).toAbsolutePath().normalize();
    }

    public String createPageKey(Long comicId, Long chapterId, String extension) {
        String s3Key = s3StorageService.createChapterPageKey(
                comicId, chapterId, extension);
        return localMode ? LOCAL_PREFIX + s3Key : s3Key;
    }

    public String createCoverKey(Long comicId, String extension) {
        String s3Key = s3StorageService.createComicCoverKey(comicId, extension);
        return localMode ? LOCAL_PREFIX + s3Key : s3Key;
    }

    public String coverObjectKey(Long comicId, String fileName) {
        String s3Key = s3StorageService.comicCoverObjectKey(comicId, fileName);
        return localMode ? LOCAL_PREFIX + s3Key : s3Key;
    }

    public void upload(String objectKey, FileStorageService.ValidatedImage image) {
        if (!isLocalKey(objectKey)) {
            if (localMode) {
                throw new IllegalArgumentException(
                        "Không thể tải ảnh S3 trong chế độ lưu local");
            }
            s3StorageService.upload(objectKey, image);
            return;
        }
        requireLocalMode();
        Path target = resolveLocalPath(objectKey);
        try {
            Files.createDirectories(target.getParent());
            ensureInsideLocalDirectory(target.getParent());
            Files.write(target, image.content(), StandardOpenOption.CREATE_NEW);
        } catch (IOException exception) {
            throw new IllegalStateException(
                    "Không thể lưu ảnh chương vào thư mục local", exception);
        }
    }

    public ChapterImageDelivery getImage(String objectKey) {
        if (!isLocalKey(objectKey)) {
            if (localMode) {
                throw new IllegalStateException(
                        "Ảnh chương này nằm trên S3; chế độ local không truy cập AWS");
            }
            return ChapterImageDelivery.redirect(
                    URI.create(s3StorageService.createPresignedGetUrl(objectKey)));
        }
        requireLocalMode();
        Path path = resolveLocalPath(objectKey);
        try {
            if (!Files.isRegularFile(path)) {
                throw new ResourceNotFoundException("Không tìm thấy tệp ảnh local");
            }
            ensureInsideLocalDirectory(path.toRealPath());
            return ChapterImageDelivery.inline(
                    Files.readAllBytes(path), contentType(objectKey));
        } catch (IOException exception) {
            throw new IllegalStateException(
                    "Không thể đọc ảnh chương từ thư mục local", exception);
        }
    }

    public ChapterImageDelivery readImageForAi(String objectKey) {
        if (isLocalKey(objectKey)) {
            return getImage(objectKey);
        }
        if (localMode) {
            throw new IllegalStateException(
                    "Ảnh chương này nằm trên S3; chế độ local không truy cập AWS");
        }
        return ChapterImageDelivery.inline(
                s3StorageService.download(objectKey), contentType(objectKey));
    }

    public void delete(String objectKey) {
        if (!isLocalKey(objectKey)) {
            if (localMode) {
                LOGGER.warn(
                        "Bỏ qua xóa S3 object khi đang chạy chế độ local: {}",
                        objectKey);
                return;
            }
            s3StorageService.delete(objectKey);
            return;
        }
        requireLocalMode();
        Path path = resolveLocalPath(objectKey);
        try {
            if (Files.exists(path)) {
                ensureInsideLocalDirectory(path.toRealPath());
                Files.delete(path);
            }
        } catch (IOException exception) {
            throw new IllegalStateException(
                    "Không thể xóa ảnh chương khỏi thư mục local", exception);
        }
    }

    private boolean isLocalKey(String objectKey) {
        return objectKey != null && objectKey.startsWith(LOCAL_PREFIX);
    }

    private Path resolveLocalPath(String objectKey) {
        if (objectKey == null || !LOCAL_IMAGE_KEY.matcher(objectKey).matches()) {
            throw new IllegalArgumentException("Local image key không hợp lệ");
        }
        Path target = localDirectory;
        for (String segment : objectKey.split("/")) {
            target = target.resolve(segment);
        }
        target = target.normalize();
        if (!target.startsWith(localDirectory)) {
            throw new IllegalArgumentException("Đường dẫn ảnh local không hợp lệ");
        }
        return target;
    }

    private void ensureInsideLocalDirectory(Path path) throws IOException {
        Path realRoot = Files.createDirectories(localDirectory).toRealPath();
        Path realPath = path.toRealPath();
        if (!realPath.startsWith(realRoot)) {
            throw new IllegalArgumentException(
                    "Đường dẫn ảnh local nằm ngoài thư mục lưu trữ");
        }
    }

    private void requireLocalMode() {
        if (!localMode) {
            throw new IllegalStateException(
                    "Ảnh local chỉ được dùng khi CHAPTER_IMAGE_STORAGE_MODE=local");
        }
    }

    private String contentType(String objectKey) {
        String extension = objectKey.substring(objectKey.lastIndexOf('.') + 1)
                .toLowerCase(Locale.ROOT);
        return switch (extension) {
            case "png" -> "image/png";
            case "jpg" -> "image/jpeg";
            case "webp" -> "image/webp";
            default -> throw new IllegalArgumentException(
                    "Định dạng ảnh local không hợp lệ");
        };
    }
}
