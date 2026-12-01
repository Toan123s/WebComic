/**
 * DỰ ÁN: ComicHub
 * FILE: UserController.java
 * PHỤ TRÁCH: TV1 - Backend và Security
 * MỤC ĐÍCH: HTTP API cho User CRUD.
 * TRẠNG THÁI: ĐÃ CÓ MÃ NGUỒN — CHƯA XÁC MINH.
 * CÒN THIẾU: Kiểm thử CRUD, validation, lỗi và xác minh quyền; không coi có endpoint là đã hoàn thành.
 * LƯU Ý: Header mô tả trạng thái đọc từ mã nguồn; không thay thế review hoặc bằng chứng kiểm thử.
 */


package com.comichub.controller;

import com.comichub.dto.user.UserCreateRequest;
import com.comichub.dto.user.UserStatusUpdateRequest;
import com.comichub.dto.user.UserUpdateRequest;
import com.comichub.dto.user.UserResponse;
import com.comichub.service.UserService;
import com.comichub.service.UserAvatarService;
import com.comichub.service.AccountActionService;

import jakarta.validation.Valid;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
    private final UserAvatarService userAvatarService;
    private final AccountActionService accountActionService;

    public UserController(
            UserService userService,
            UserAvatarService userAvatarService,
            AccountActionService accountActionService) {
        this.userService = userService;
        this.userAvatarService = userAvatarService;
        this.accountActionService = accountActionService;
    }

    // READ: Lấy danh sách
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<UserResponse>> getAllUsers() {
        return ResponseEntity.ok(
                userService.getAllUsers()
        );
    }

    // READ: Lấy chi tiết theo ID
    @GetMapping("/{id}")
    public ResponseEntity<UserResponse> getUserById(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                userService.getUserById(id)
        );
    }

    @GetMapping("/me")
    public ResponseEntity<UserResponse> getCurrentUserProfile() {
        return ResponseEntity.ok(userService.getCurrentUserProfile());
    }

    // CREATE: Tạo người dùng
    @PostMapping
    public ResponseEntity<UserResponse> createUser(
            @Valid @RequestBody UserCreateRequest request) {

        UserResponse createdUser =
                userService.createUser(request);
        accountActionService.sendVerificationForUser(createdUser.getId());

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(createdUser);
    }

    // UPDATE: Cập nhật người dùng
    @PutMapping("/{id}")
    public ResponseEntity<UserResponse> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UserUpdateRequest request) {

        return ResponseEntity.ok(
                userService.updateUser(id, request)
        );
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> updateUserStatus(
            @PathVariable Long id,
            @Valid @RequestBody UserStatusUpdateRequest request) {
        return ResponseEntity.ok(userService.updateUserStatus(id, request));
    }

    @PutMapping("/me")
    public ResponseEntity<UserResponse> updateCurrentUserProfile(
            @Valid @RequestBody UserUpdateRequest request) {
        return ResponseEntity.ok(userService.updateCurrentUserProfile(request));
    }

    @PostMapping(value = "/me/avatar", consumes = "multipart/form-data")
    public ResponseEntity<UserResponse> uploadCurrentUserAvatar(
            @RequestParam("file") MultipartFile file,
            Authentication authentication) {
        return ResponseEntity.ok(
                userAvatarService.upload(authentication.getName(), file));
    }

    @DeleteMapping("/me/avatar")
    public ResponseEntity<Void> removeCurrentUserAvatar(Authentication authentication) {
        userAvatarService.remove(authentication.getName());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/avatar")
    public ResponseEntity<Void> getUserAvatar(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.FOUND)
                .header(HttpHeaders.LOCATION, userAvatarService.getPresignedUrl(id))
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header("Referrer-Policy", "no-referrer")
                .build();
    }

    // DELETE: Xóa người dùng
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteUser(
            @PathVariable Long id) {

        userService.deleteUser(id);

        return ResponseEntity.noContent().build();
    }
}
