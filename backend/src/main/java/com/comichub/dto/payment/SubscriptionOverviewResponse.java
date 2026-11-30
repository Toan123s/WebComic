package com.comichub.dto.payment;

import java.time.LocalDateTime;

public record SubscriptionOverviewResponse(
        boolean readerAiAccessActive,
        LocalDateTime readerAiExpiresAt,
        String readerAiStatus,
        boolean creatorAccessActive,
        LocalDateTime creatorExpiresAt,
        String creatorStatus
) {
}
