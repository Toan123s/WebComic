package com.comichub.backend;

import com.comichub.service.FileStorageService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.util.unit.DataSize;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class FileStorageServiceTest {

    @Test
    void validatesPngAndReturnsContentAndImageMetadata() throws Exception {
        byte[] content = createPng();
        FileStorageService service = new FileStorageService(DataSize.ofMegabytes(10));

        FileStorageService.ValidatedImage image = service.validate(
                new MockMultipartFile("files", "custom-name.png", "text/plain", content));

        assertArrayEquals(content, image.content());
        assertEquals("image/png", image.contentType());
        assertEquals(".png", image.extension());
        assertEquals(1, image.width());
        assertEquals(1, image.height());
        assertEquals(content.length, image.fileSize());
    }

    @Test
    void rejectsNonImageContentEvenWhenFileNameLooksLikeImage() {
        FileStorageService service = new FileStorageService(DataSize.ofMegabytes(10));

        assertThrows(IllegalArgumentException.class,
                () -> service.validate(new MockMultipartFile(
                        "files", "fake.png", "image/png", "not an image".getBytes())));
    }

    @Test
    void rejectsImageLargerThanConfiguredLimit() throws Exception {
        FileStorageService service = new FileStorageService(DataSize.ofBytes(8));

        assertThrows(IllegalArgumentException.class,
                () -> service.validate(new MockMultipartFile(
                        "files", "large.png", "image/png", createPng())));
    }

    @Test
    void rejectsEmptyImage() {
        FileStorageService service = new FileStorageService(DataSize.ofMegabytes(10));

        assertThrows(IllegalArgumentException.class,
                () -> service.validate(new MockMultipartFile(
                        "files", "empty.png", "image/png", new byte[0])));
    }

    private byte[] createPng() throws Exception {
        BufferedImage image = new BufferedImage(1, 1, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        ImageIO.write(image, "png", output);
        return output.toByteArray();
    }
}
