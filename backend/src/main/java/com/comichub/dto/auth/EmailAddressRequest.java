package com.comichub.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EmailAddressRequest(
        @NotBlank @Email @Size(max = 100) String email
) {
}
