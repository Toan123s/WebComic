package com.comichub.mapper;


/**
 * DỰ ÁN: ComicHub
 * FILE: UserMapper.java
 * PHỤ TRÁCH: TV1 - Backend
 * MỤC ĐÍCH: Chuyển đổi giữa Entity và DTO cho User.
 * TRẠNG THÁI: ĐÃ CÓ MÃ NGUỒN — chưa kết luận hoàn thành; cần kiểm thử theo task.
 * CÒN THIẾU: Cần xác nhận tiêu chí hoàn thành, kiểm thử phù hợp và cập nhật trạng thái sau khi hoàn tất.
 * LƯU Ý: Không truy vấn database, kiểm tra quyền hoặc chứa nghiệp vụ.
 */

import com.comichub.dto.user.UserResponse;
import com.comichub.entity.User;
import org.mapstruct.AfterMapping;
import org.mapstruct.Mapper;
import org.mapstruct.MappingTarget;

@Mapper(componentModel = "spring")
public interface UserMapper {

    UserResponse toResponse(User user);

    @AfterMapping
    default void exposeUploadedAvatarEndpoint(
            User user, @MappingTarget UserResponse response) {
        String avatarKey = user.getAvatarUrl();
        if (avatarKey != null
                && avatarKey.startsWith("avatars/" + user.getId() + "/")) {
            response.setAvatarUrl("/api/users/" + user.getId() + "/avatar");
        }
    }
}