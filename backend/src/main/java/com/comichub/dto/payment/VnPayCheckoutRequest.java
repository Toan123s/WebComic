package com.comichub.dto.payment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record VnPayCheckoutRequest(
        @NotBlank
        @Pattern(regexp = "READER_AI|CREATOR")
        String planCode
) {
}
