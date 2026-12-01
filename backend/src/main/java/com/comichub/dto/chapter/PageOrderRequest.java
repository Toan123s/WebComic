package com.comichub.dto.chapter;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.util.List;

public record PageOrderRequest(
        @NotEmpty List<@NotNull @Positive Long> pageIds
) {
}
