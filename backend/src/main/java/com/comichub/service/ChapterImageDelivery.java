package com.comichub.service;

import java.net.URI;

public record ChapterImageDelivery(
        URI redirectUri,
        byte[] content,
        String contentType) {

    public static ChapterImageDelivery redirect(URI uri) {
        return new ChapterImageDelivery(uri, null, null);
    }

    public static ChapterImageDelivery inline(byte[] content, String contentType) {
        return new ChapterImageDelivery(null, content, contentType);
    }

    public boolean isRedirect() {
        return redirectUri != null;
    }
}
