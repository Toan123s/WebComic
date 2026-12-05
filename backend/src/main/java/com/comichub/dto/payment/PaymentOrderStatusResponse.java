package com.comichub.dto.payment;

import java.time.LocalDateTime;

public record PaymentOrderStatusResponse(
        String txnRef,
        String planCode,
        long amountVnd,
        int durationMonths,
        String status,
        LocalDateTime createdAt,
        LocalDateTime paidAt
) {
}
