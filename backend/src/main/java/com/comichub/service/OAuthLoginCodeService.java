package com.comichub.service;

import com.comichub.dto.auth.LoginResponse;
import com.comichub.entity.OAuthLoginCode;
import com.comichub.entity.User;
import com.comichub.exception.ResourceNotFoundException;
import com.comichub.repository.OAuthLoginCodeRepository;
import com.comichub.repository.UserRepository;
import com.comichub.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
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
public class OAuthLoginCodeService {

    private final OAuthLoginCodeRepository loginCodeRepository;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final SubscriptionAccessService subscriptionAccessService;
    private final long accessTokenExpiryMs;
    private final SecureRandom secureRandom = new SecureRandom();

    public OAuthLoginCodeService(
            OAuthLoginCodeRepository loginCodeRepository,
            UserRepository userRepository,
            JwtService jwtService,
            RefreshTokenService refreshTokenService,
            SubscriptionAccessService subscriptionAccessService,
            @Value("${app.jwt.expiration-ms}") long accessTokenExpiryMs) {
        this.loginCodeRepository = loginCodeRepository;
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
        this.subscriptionAccessService = subscriptionAccessService;
        this.accessTokenExpiryMs = accessTokenExpiryMs;
    }

    @Transactional
    public String issue(User user) {
        String rawCode = generateCode();
        LocalDateTime now = LocalDateTime.now();
        OAuthLoginCode loginCode = new OAuthLoginCode();
        loginCode.setUser(user);
        loginCode.setCodeHash(hash(rawCode));
        loginCode.setCreatedAt(now);
        loginCode.setExpiresAt(now.plusMinutes(2));
        loginCodeRepository.save(loginCode);
        return rawCode;
    }

    @Transactional
    public LoginResponse exchange(String rawCode) {
        if (rawCode == null || rawCode.isBlank() || rawCode.length() > 128) {
            throw invalidCode();
        }
        OAuthLoginCode loginCode = loginCodeRepository.findByHashForUpdate(hash(rawCode))
                .orElseThrow(this::invalidCode);
        LocalDateTime now = LocalDateTime.now();
        if (loginCode.getConsumedAt() != null || !loginCode.getExpiresAt().isAfter(now)) {
            throw invalidCode();
        }
        loginCode.setConsumedAt(now);
        loginCodeRepository.save(loginCode);

        User user = userRepository.findById(loginCode.getUser().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
        if (!user.isEmailVerified() || !"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Hãy xác minh email và bảo đảm tài khoản đang hoạt động.");
        }

        RefreshTokenService.IssuedRefreshToken refreshToken =
                refreshTokenService.issue(user);
        return new LoginResponse(
                jwtService.generateAccessToken(user.getUsername()),
                refreshToken.token(),
                "Bearer",
                accessTokenExpiryMs,
                refreshToken.expiresIn(),
                user.getId(),
                user.getUsername(),
                user.getDisplayName(),
                user.getAvatarUrl(),
                subscriptionAccessService.effectiveRoleNames(user.getId()));
    }

    private ResponseStatusException invalidCode() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Mã đăng nhập không hợp lệ hoặc đã hết hạn. Hãy thử đăng nhập lại.");
    }

    private String generateCode() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
