package com.comichub.service;

public record CommentModerationRequestedEvent(Long commentId, String content) {
}
