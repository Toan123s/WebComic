package com.comichub.dto.comment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record AniListCommentCreateRequest(
        @NotBlank(message = "Tên manga không được để trống")
        @Size(max = 300, message = "Tên manga tối đa 300 ký tự")
        String title,
        @NotBlank(message = "Nội dung bình luận không được để trống")
        @Size(max = 1000, message = "Nội dung bình luận tối đa 1000 ký tự")
        String content,
        @Positive(message = "parentId phải là số nguyên dương")
        Long parentId
) {
}
