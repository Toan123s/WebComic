package com.comichub.dto.payment;

import java.util.List;

public record SubscriptionPlanResponse(
        String code,
        String name,
        String description,
        long monthlyPriceVnd,
        boolean purchaseEnabled,
        List<SubscriptionPlanTermResponse> terms
) {
}
