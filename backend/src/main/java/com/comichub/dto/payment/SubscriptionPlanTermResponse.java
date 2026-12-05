package com.comichub.dto.payment;

public record SubscriptionPlanTermResponse(
        int durationMonths,
        long priceVnd,
        long discountAmountVnd,
        boolean purchaseEnabled
) {
}
