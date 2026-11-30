/**
 * DỰ ÁN: ComicHub
 * FILE: AuthController.java
 * PHỤ TRÁCH: TV1 - Backend và Security
 * MỤC ĐÍCH: Tiếp nhận HTTP cho đăng nhập.
 * TRẠNG THÁI: ĐÃ CÓ MÃ NGUỒN — CHƯA XÁC MINH.
 * CÒN THIẾU: Kiểm thử POST /api/auth/login với dữ liệu hợp lệ/không hợp lệ và response theo contract.
 * LƯU Ý: Header mô tả trạng thái đọc từ mã nguồn; không thay thế review hoặc bằng chứng kiểm thử.
 */


package com.comichub.controller;

import com.comichub.dto.auth.LoginRequest;
import com.comichub.dto.auth.LoginResponse;
import com.comichub.dto.auth.LogoutRequest;
import com.comichub.dto.auth.RefreshTokenRequest;
import com.comichub.dto.auth.ChangePasswordRequest;
import com.comichub.dto.auth.EmailAddressRequest;
import com.comichub.dto.auth.EmailTokenRequest;
import com.comichub.dto.auth.ResetPasswordRequest;
import com.comichub.dto.auth.OAuthCodeRequest;
import com.comichub.service.AccountActionService;
import com.comichub.service.OAuthLoginCodeService;
import com.comichub.service.OAuthProviderService;
import com.comichub.service.AuthService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AccountActionService accountActionService;
    private final OAuthLoginCodeService oauthLoginCodeService;
    private final OAuthProviderService oauthProviderService;

    public AuthController(
            AuthService authService,
            AccountActionService accountActionService,
            OAuthLoginCodeService oauthLoginCodeService,
            OAuthProviderService oauthProviderService) {
        this.authService = authService;
        this.accountActionService = accountActionService;
        this.oauthLoginCodeService = oauthLoginCodeService;
        this.oauthProviderService = oauthProviderService;
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(
            @Valid @RequestBody LoginRequest request) {

        LoginResponse response = authService.login(request);

        return ResponseEntity.ok(response);
    }

    @PostMapping("/refresh")
    public ResponseEntity<LoginResponse> refresh(
            @Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(authService.refresh(request));
    }

    @PostMapping("/change-password")
    public ResponseEntity<LoginResponse> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(
                authService.changePassword(request, authentication.getName()));
    }

    @PostMapping("/email/verify")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody EmailTokenRequest request) {
        accountActionService.verifyEmail(request.token());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/email/verification/resend")
    public ResponseEntity<Void> resendEmailVerification(
            @Valid @RequestBody EmailAddressRequest request) {
        accountActionService.resendVerification(request.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/password-reset/request")
    public ResponseEntity<Void> requestPasswordReset(
            @Valid @RequestBody EmailAddressRequest request) {
        accountActionService.requestPasswordReset(request.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/password-reset/confirm")
    public ResponseEntity<Void> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request) {
        accountActionService.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/oauth/exchange")
    public ResponseEntity<LoginResponse> exchangeOAuthCode(
            @Valid @RequestBody OAuthCodeRequest request) {
        return ResponseEntity.ok(oauthLoginCodeService.exchange(request.code()));
    }

    @GetMapping("/oauth/providers")
    public ResponseEntity<java.util.List<String>> oauthProviders() {
        return ResponseEntity.ok(oauthProviderService.enabledProviders());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @Valid @RequestBody LogoutRequest request,
            Authentication authentication) {
        authService.logout(request, authentication.getName());
        return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
    }
}
