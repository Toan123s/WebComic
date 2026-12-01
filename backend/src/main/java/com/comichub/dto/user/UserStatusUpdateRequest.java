package com.comichub.dto.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record UserStatusUpdateRequest(
        @NotBlank(message = "Trạng thái không được để trống")
        @Pattern(regexp = "(?i)^(ACTIVE|BANNED)$",
                message = "Trạng thái chỉ được là ACTIVE hoặc BANNED")
        String status) {
}
