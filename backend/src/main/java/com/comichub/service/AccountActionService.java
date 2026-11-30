package com.comichub.service;

import com.comichub.entity.AccountActionToken;
import com.comichub.entity.User;
import com.comichub.exception.ResourceNotFoundException;
import com.comichub.repository.AccountActionTokenRepository;
import com.comichub.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class AccountActionService {

    private static final String EMAIL_VERIFICATION = "EMAIL_VERIFICATION";
    private static final String PASSWORD_RESET = "PASSWORD_RESET";
    private static final int TOKEN_BYTES = 32;

    private final UserRepository userRepository;
    private final AccountActionTokenRepository tokenRepository;
    private final RefreshTokenService refreshTokenService;
    private final PasswordEncoder passwordEncoder;
    private final AccountMailService accountMailService;
    private final long verificationExpiryMinutes;
    private final long passwordResetExpiryMinutes;
    private final SecureRandom secureRandom = new SecureRandom();

    public AccountActionService(
            UserRepository userRepository,
            AccountActionTokenRepository tokenRepository,
            RefreshTokenService refreshTokenService,
            PasswordEncoder passwordEncoder,
            AccountMailService accountMailService,
            @Value("${app.auth.email-verification-expiry-minutes:1440}")
                    long verificationExpiryMinutes,
            @Value("${app.auth.password-reset-expiry-minutes:30}")
                    long passwordResetExpiryMinutes) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.refreshTokenService = refreshTokenService;
        this.passwordEncoder = passwordEncoder;
        this.accountMailService = accountMailService;
        if (verificationExpiryMinutes <= 0 || passwordResetExpiryMinutes <= 0) {
            throw new IllegalArgumentException("Thời hạn token email phải lớn hơn 0");
        }
        this.verificationExpiryMinutes = verificationExpiryMinutes;
        this.passwordResetExpiryMinutes = passwordResetExpiryMinutes;
    }

    @Transactional
    public void sendVerificationForUser(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy người dùng"));
        if (user.isEmailVerified()) {
            return;
        }
        issueAndSend(user, EMAIL_VERIFICATION, verificationExpiryMinutes);
    }

    @Transactional
    public void resendVerification(String email) {
        userRepository.findByEmail(email)
                .filter(user -> !user.isEmailVerified())
                .ifPresent(user -> issueAndSend(
                        user, EMAIL_VERIFICATION, verificationExpiryMinutes));
    }

    @Transactional
    public void verifyEmail(String rawToken) {
        AccountActionToken token = consume(rawToken, EMAIL_VERIFICATION);
        User user = token.getUser();
        user.setEmailVerified(true);
        userRepository.save(user);
    }

    @Transactional
    public void requestPasswordReset(String email) {
        userRepository.findByEmail(email)
                .filter(User::isEmailVerified)
                .ifPresent(user -> issueAndSend(
                        user, PASSWORD_RESET, passwordResetExpiryMinutes));
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        AccountActionToken token = consume(rawToken, PASSWORD_RESET);
        User user = token.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        refreshTokenService.revokeAllActiveForUser(user.getId());
        accountMailService.sendPasswordChanged(user.getEmail());
    }

    public void notifyPasswordChanged(String email) {
        accountMailService.sendPasswordChanged(email);
    }

    public void notifyEmailChanged(String email) {
        accountMailService.sendEmailChanged(email);
    }

    private void issueAndSend(User user, String type, long expiryMinutes) {
        LocalDateTime now = LocalDateTime.now();
        tokenRepository.consumeActiveByUserAndType(user.getId(), type, now);
        String rawToken = generateToken();

        AccountActionToken token = new AccountActionToken();
        token.setUser(user);
        token.setTokenHash(hashToken(rawToken));
        token.setTokenType(type);
        token.setCreatedAt(now);
        token.setExpiresAt(now.plusMinutes(expiryMinutes));
        tokenRepository.save(token);

        if (EMAIL_VERIFICATION.equals(type)) {
            accountMailService.sendVerification(user.getEmail(), rawToken);
        } else {
            accountMailService.sendPasswordReset(user.getEmail(), rawToken);
        }
    }

    private AccountActionToken consume(String rawToken, String expectedType) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 128) {
            throw invalidToken();
        }
        AccountActionToken token = tokenRepository.findByHashForUpdate(hashToken(rawToken))
                .orElseThrow(this::invalidToken);
        if (!expectedType.equals(token.getTokenType())
                || token.getConsumedAt() != null
                || !token.getExpiresAt().isAfter(LocalDateTime.now())) {
            throw invalidToken();
        }
        token.setConsumedAt(LocalDateTime.now());
        return tokenRepository.save(token);
    }

    private ResponseStatusException invalidToken() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.");
    }

    private String generateToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hashToken(String rawToken) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
