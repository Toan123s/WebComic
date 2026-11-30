package com.comichub.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EmailTokenRequest(
        @NotBlank @Size(max = 128) String token
) {
}
