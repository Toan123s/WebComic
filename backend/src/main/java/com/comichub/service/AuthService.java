/**
 * DỰ ÁN: ComicHub
 * FILE: AuthService.java
 * PHỤ TRÁCH: TV1 - Backend và Security
 * MỤC ĐÍCH: Nghiệp vụ đăng nhập và phát hành JWT.
 * TRẠNG THÁI: ĐÃ CÓ MÃ NGUỒN — CHƯA XÁC MINH.
 * CÒN THIẾU: Kiểm thử tài khoản không tồn tại/mật khẩu sai/token; xác minh cập nhật lastLoginAt.
 * LƯU Ý: Header mô tả trạng thái đọc từ mã nguồn; không thay thế review hoặc bằng chứng kiểm thử.
 */


package com.comichub.service;

import com.comichub.dto.auth.LoginRequest;
import com.comichub.dto.auth.LoginResponse;
import com.comichub.dto.auth.LogoutRequest;
import com.comichub.dto.auth.RefreshTokenRequest;
import com.comichub.dto.auth.ChangePasswordRequest;
import com.comichub.entity.User;
import com.comichub.exception.RefreshTokenRejectedException;
import com.comichub.repository.UserRepository;
import com.comichub.security.JwtService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;

@Service
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final PasswordEncoder passwordEncoder;
    private final AccountActionService accountActionService;
    private final SubscriptionAccessService subscriptionAccessService;
    private final long expirationMs;

    public AuthService(
            AuthenticationManager authenticationManager,
            UserRepository userRepository,
            JwtService jwtService,
            RefreshTokenService refreshTokenService,
            PasswordEncoder passwordEncoder,
            AccountActionService accountActionService,
            SubscriptionAccessService subscriptionAccessService,
            @Value("${app.jwt.expiration-ms}") long expirationMs) {

        this.authenticationManager = authenticationManager;
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
        this.passwordEncoder = passwordEncoder;
        this.accountActionService = accountActionService;
        this.subscriptionAccessService = subscriptionAccessService;
        this.expirationMs = expirationMs;
    }

    @Transactional
    public LoginResponse login(LoginRequest request) {

        // Bước 1: Xác thực username/email và mật khẩu
        Authentication authentication =
                authenticationManager.authenticate(
                        new UsernamePasswordAuthenticationToken(
                                request.usernameOrEmail(),
                                request.password()
                        )
                );

        // Bước 3: Lấy entity User từ database
        User user = userRepository
                .findByUsername(authentication.getName())
                .orElseThrow(() -> new IllegalStateException(
                        "Không tìm thấy tài khoản sau khi xác thực"
                ));

        // Bước 4: Tạo access token JWT
        String accessToken =
                jwtService.generateAccessToken(user.getUsername());

        RefreshTokenService.IssuedRefreshToken refreshToken =
                refreshTokenService.issue(user);

        user.setLastLoginAt(LocalDateTime.now());

        return createTokenResponse(user, accessToken, refreshToken.token(),
                refreshToken.expiresIn());
    }

    @Transactional(noRollbackFor = RefreshTokenRejectedException.class)
    public LoginResponse refresh(RefreshTokenRequest request) {
        RefreshTokenService.RotatedRefreshToken rotated =
                refreshTokenService.rotate(request.refreshToken());

        User user = rotated.user();
        return createTokenResponse(
                user,
                jwtService.generateAccessToken(user.getUsername()),
                rotated.token(),
                rotated.expiresIn());
    }

    @Transactional
    public LoginResponse changePassword(
            ChangePasswordRequest request, String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("Tài khoản không hợp lệ"));

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại không chính xác");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokenService.revokeAllActiveForUser(user.getId());

        RefreshTokenService.IssuedRefreshToken refreshToken =
                refreshTokenService.issue(user);
        accountActionService.notifyPasswordChanged(user.getEmail());
        return createTokenResponse(
                user,
                jwtService.generateAccessToken(user.getUsername()),
                refreshToken.token(),
                refreshToken.expiresIn());
    }

    @Transactional
    public void logout(LogoutRequest request, String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("Tài khoản không hợp lệ"));
        refreshTokenService.revoke(request.refreshToken(), user.getId());
    }

    private LoginResponse createTokenResponse(
            User user,
            String accessToken,
            String refreshToken,
            long refreshExpiresIn) {
        return new LoginResponse(
                accessToken,
                refreshToken,
                "Bearer",
                expirationMs,
                refreshExpiresIn,
                user.getId(),
                user.getUsername(),
                user.getDisplayName(),
                responseAvatarUrl(user),
                subscriptionAccessService.effectiveRoleNames(user.getId()));
    }

    private String responseAvatarUrl(User user) {
        String avatarUrl = user.getAvatarUrl();
        if (avatarUrl != null
                && avatarUrl.startsWith("avatars/" + user.getId() + "/")) {
            return "/api/users/" + user.getId() + "/avatar";
        }
        return avatarUrl;
    }
}
