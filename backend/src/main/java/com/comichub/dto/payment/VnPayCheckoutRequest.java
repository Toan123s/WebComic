package com.comichub.dto.payment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;

public record VnPayCheckoutRequest(
        @NotBlank
        @Pattern(regexp = "READER_AI|CREATOR")
        String planCode,
        @Min(1)
        @Max(6)
        int durationMonths
) {
}
