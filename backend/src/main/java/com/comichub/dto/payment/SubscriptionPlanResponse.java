package com.comichub.dto.payment;

public record SubscriptionPlanResponse(
        String code,
        String name,
        String description,
        long monthlyPriceVnd,
        boolean purchaseEnabled
) {
}
