package com.comichub.backend;

import com.comichub.controller.ChapterPageController;
import com.comichub.controller.ChapterRevisionController;
import com.comichub.service.ChapterPageService;
import com.comichub.service.ChapterRevisionService;
import com.comichub.service.ChapterImageDelivery;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;

import java.net.URI;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ChapterImageRedirectControllerTest {

    @Test
    void chapterPageImageRedirectsToPresignedUrlWithoutCaching() {
        ChapterPageService service = mock(ChapterPageService.class);
        when(service.getImageDelivery(41L)).thenReturn(
                ChapterImageDelivery.redirect(URI.create(
                        "https://bucket.s3.ap-southeast-1.amazonaws.com/chapters/12/21/page.png?sig=secret")));
        ChapterPageController controller = new ChapterPageController(service);

        var response = controller.getPageImage(41L);

        assertEquals(HttpStatus.FOUND, response.getStatusCode());
        assertEquals(
                "https://bucket.s3.ap-southeast-1.amazonaws.com/chapters/12/21/page.png?sig=secret",
                response.getHeaders().getLocation().toString());
        assertEquals("no-store", response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL));
        assertEquals("no-referrer", response.getHeaders().getFirst("Referrer-Policy"));
    }

    @Test
    void revisionPageImageRedirectsToPresignedUrl() {
        ChapterRevisionService service = mock(ChapterRevisionService.class);
        when(service.getRevisionPageImageDelivery(51L)).thenReturn(
                ChapterImageDelivery.redirect(URI.create(
                        "https://bucket.s3.ap-southeast-1.amazonaws.com/chapters/12/21/revision.png?sig=secret")));
        ChapterRevisionController controller = new ChapterRevisionController(service);

        var response = controller.getPageImage(51L);

        assertEquals(HttpStatus.FOUND, response.getStatusCode());
        assertEquals(
                "https://bucket.s3.ap-southeast-1.amazonaws.com/chapters/12/21/revision.png?sig=secret",
                response.getHeaders().getLocation().toString());
        assertEquals("no-store", response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL));
    }

    @Test
    void localChapterPageImageIsReturnedInlineWithoutCaching() {
        ChapterPageService service = mock(ChapterPageService.class);
        byte[] content = new byte[] {1, 2, 3};
        when(service.getImageDelivery(41L)).thenReturn(
                ChapterImageDelivery.inline(content, "image/png"));
        ChapterPageController controller = new ChapterPageController(service);

        var response = controller.getPageImage(41L);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("image/png", response.getHeaders().getContentType().toString());
        assertEquals("no-store", response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL));
        assertEquals("no-referrer", response.getHeaders().getFirst("Referrer-Policy"));
        assertEquals(content, response.getBody());
    }
}
