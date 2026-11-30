package com.comichub.service;

import com.comichub.dto.user.UserResponse;
import com.comichub.entity.User;
import com.comichub.exception.ResourceNotFoundException;
import com.comichub.mapper.UserMapper;
import com.comichub.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class UserAvatarService {

    private static final Logger logger =
            LoggerFactory.getLogger(UserAvatarService.class);

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final FileStorageService fileStorageService;
    private final S3StorageService s3StorageService;

    public UserAvatarService(
            UserRepository userRepository,
            UserMapper userMapper,
            FileStorageService fileStorageService,
            S3StorageService s3StorageService) {
        this.userRepository = userRepository;
        this.userMapper = userMapper;
        this.fileStorageService = fileStorageService;
        this.s3StorageService = s3StorageService;
    }

    public UserResponse upload(String username, MultipartFile file) {
        User user = findUserByUsername(username);
        FileStorageService.ValidatedImage image = fileStorageService.validate(file);
        String newKey = s3StorageService.createAvatarKey(user.getId(), image.extension());
        s3StorageService.upload(newKey, image);

        String oldKey = user.getAvatarUrl();
        user.setAvatarUrl(newKey);
        User savedUser;
        try {
            savedUser = userRepository.saveAndFlush(user);
        } catch (RuntimeException updateFailure) {
            try {
                s3StorageService.delete(newKey);
            } catch (RuntimeException cleanupFailure) {
                updateFailure.addSuppressed(cleanupFailure);
            }
            throw updateFailure;
        }

        deleteReplacedAvatar(oldKey, user.getId());
        return userMapper.toResponse(savedUser);
    }

    public void remove(String username) {
        User user = findUserByUsername(username);
        String oldKey = user.getAvatarUrl();
        user.setAvatarUrl(null);
        userRepository.saveAndFlush(user);
        deleteReplacedAvatar(oldKey, user.getId());
    }

    public String getPresignedUrl(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy người dùng có ID: " + userId));
        String avatarKey = user.getAvatarUrl();
        if (!isAvatarKeyForUser(avatarKey, userId)) {
            throw new ResourceNotFoundException("Người dùng chưa có ảnh đại diện");
        }
        return s3StorageService.createPresignedGetUrl(avatarKey);
    }

    private User findUserByUsername(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy tài khoản hiện tại"));
    }

    private void deleteReplacedAvatar(String avatarKey, Long userId) {
        if (!isAvatarKeyForUser(avatarKey, userId)) {
            return;
        }
        try {
            s3StorageService.delete(avatarKey);
        } catch (RuntimeException cleanupFailure) {
            logger.warn("Could not delete replaced profile avatar for user {}", userId,
                    cleanupFailure);
        }
    }

    private boolean isAvatarKeyForUser(String key, Long userId) {
        return key != null && userId != null
                && key.startsWith("avatars/" + userId + "/");
    }
}
