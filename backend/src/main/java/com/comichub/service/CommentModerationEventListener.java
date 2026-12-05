package com.comichub.service;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class CommentModerationEventListener {

    private final CommentModerationService commentModerationService;
    private final CommentService commentService;

    public CommentModerationEventListener(
            CommentModerationService commentModerationService,
            CommentService commentService) {
        this.commentModerationService = commentModerationService;
        this.commentService = commentService;
    }

    @Async("commentModerationExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void moderate(CommentModerationRequestedEvent event) {
        CommentModerationService.Assessment assessment =
                commentModerationService.assess(event.content());
        commentService.applyAiAssessment(
                event.commentId(), event.content(), assessment);
    }
}
