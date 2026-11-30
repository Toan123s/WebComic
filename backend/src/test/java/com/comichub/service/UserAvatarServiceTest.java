package com.comichub.service;

import com.comichub.dto.user.UserResponse;
import com.comichub.entity.User;
import com.comichub.mapper.UserMapper;
import com.comichub.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserAvatarServiceTest {

    private UserRepository userRepository;
    private UserMapper userMapper;
    private FileStorageService fileStorageService;
    private S3StorageService s3StorageService;
    private UserAvatarService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        userMapper = mock(UserMapper.class);
        fileStorageService = mock(FileStorageService.class);
        s3StorageService = mock(S3StorageService.class);
        service = new UserAvatarService(
                userRepository, userMapper, fileStorageService, s3StorageService);
    }

    @Test
    void uploadReplacesOwnedAvatarAndRemovesThePreviousObject() {
        User user = user(17L, "reader", "avatars/17/old.png");
        MockMultipartFile file = new MockMultipartFile(
                "file", "avatar.png", "image/png", new byte[] {1, 2, 3});
        FileStorageService.ValidatedImage image = new FileStorageService.ValidatedImage(
                new byte[] {1, 2, 3}, "image/png", ".png", 1, 1, 3);
        UserResponse response = new UserResponse();
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(user));
        when(fileStorageService.validate(file)).thenReturn(image);
        when(s3StorageService.createAvatarKey(17L, ".png"))
                .thenReturn("avatars/17/new.png");
        when(userRepository.saveAndFlush(user)).thenReturn(user);
        when(userMapper.toResponse(user)).thenReturn(response);

        UserResponse result = service.upload("reader", file);

        assertEquals(response, result);
        assertEquals("avatars/17/new.png", user.getAvatarUrl());
        verify(s3StorageService).upload("avatars/17/new.png", image);
        verify(s3StorageService).delete("avatars/17/old.png");
    }

    @Test
    void avatarRedirectUsesOnlyTheOwnerScopedStoredObject() {
        User user = user(17L, "reader", "avatars/17/current.webp");
        when(userRepository.findById(17L)).thenReturn(Optional.of(user));
        when(s3StorageService.createPresignedGetUrl("avatars/17/current.webp"))
                .thenReturn("https://storage.example/avatar?signature=temporary");

        assertEquals(
                "https://storage.example/avatar?signature=temporary",
                service.getPresignedUrl(17L));
    }

    private User user(Long id, String username, String avatarUrl) {
        User user = new User();
        user.setId(id);
        user.setUsername(username);
        user.setAvatarUrl(avatarUrl);
        return user;
    }
}
