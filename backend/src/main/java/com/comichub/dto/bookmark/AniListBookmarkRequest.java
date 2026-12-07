package com.comichub.dto.bookmark;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AniListBookmarkRequest(
        @NotBlank(message = "Tên manga không được để trống")
        @Size(max = 300, message = "Tên manga tối đa 300 ký tự")
        String title,
        @Size(max = 1000, message = "Ảnh bìa tối đa 1000 ký tự")
        String coverUrl
) {
}
