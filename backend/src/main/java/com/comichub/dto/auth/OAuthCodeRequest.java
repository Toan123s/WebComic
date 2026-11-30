package com.comichub.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record OAuthCodeRequest(
        @NotBlank @Size(max = 128) String code
) {
}
