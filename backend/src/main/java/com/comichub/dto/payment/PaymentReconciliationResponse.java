package com.comichub.dto.payment;

public record PaymentReconciliationResponse(
        PaymentOrderStatusResponse order,
        String vnpayResponseCode,
        String vnpayTransactionStatus,
        String vnpayTransactionNo,
        String message
) {
}
