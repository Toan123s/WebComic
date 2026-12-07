package com.comichub.dto.follow;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record FollowRequest(
        @NotBlank
        @Pattern(regexp = "(?i)COMIC|CREATOR|ANILIST",
                message = "targetType phải là COMIC, CREATOR hoặc ANILIST")
        String targetType,
        @Positive(message = "targetId phải là số nguyên dương")
        Long targetId,
        Boolean notifyEnabled,
        @Size(max = 300, message = "Tên truyện tối đa 300 ký tự")
        String targetName,
        @Size(max = 1000, message = "Ảnh bìa tối đa 1000 ký tự")
        String targetImageUrl
) {
}
