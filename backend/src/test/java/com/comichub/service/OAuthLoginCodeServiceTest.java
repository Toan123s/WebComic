package com.comichub.service;

import com.comichub.entity.OAuthLoginCode;
import com.comichub.entity.User;
import com.comichub.repository.OAuthLoginCodeRepository;
import com.comichub.repository.UserRepository;
import com.comichub.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OAuthLoginCodeServiceTest {

    private OAuthLoginCodeRepository codeRepository;
    private UserRepository userRepository;
    private JwtService jwtService;
    private RefreshTokenService refreshTokenService;
    private SubscriptionAccessService subscriptionAccessService;
    private OAuthLoginCodeService service;

    @BeforeEach
    void setUp() {
        codeRepository = mock(OAuthLoginCodeRepository.class);
        userRepository = mock(UserRepository.class);
        jwtService = mock(JwtService.class);
        refreshTokenService = mock(RefreshTokenService.class);
        subscriptionAccessService = mock(SubscriptionAccessService.class);
        service = new OAuthLoginCodeService(
                codeRepository, userRepository, jwtService, refreshTokenService,
                subscriptionAccessService, 3_600_000L);
    }

    @Test
    void exchangesOneTimeCodeForJwtAndRejectsReuse() throws Exception {
        User user = new User();
        user.setId(42L);
        user.setUsername("google_user");
        user.setEmail("reader@example.test");
        user.setEmailVerified(true);
        user.setStatus("ACTIVE");
        OAuthLoginCode code = new OAuthLoginCode();
        code.setUser(user);
        code.setCodeHash(hash("one-time-code"));
        code.setCreatedAt(LocalDateTime.now());
        code.setExpiresAt(LocalDateTime.now().plusMinutes(2));
        when(codeRepository.findByHashForUpdate(hash("one-time-code")))
                .thenReturn(Optional.of(code));
        when(codeRepository.save(code)).thenReturn(code);
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        when(jwtService.generateAccessToken("google_user")).thenReturn("access-token");
        when(refreshTokenService.issue(user))
                .thenReturn(new RefreshTokenService.IssuedRefreshToken("refresh-token", 600_000L));
        when(subscriptionAccessService.effectiveRoleNames(42L)).thenReturn(List.of("USER"));

        var response = service.exchange("one-time-code");

        assertEquals("access-token", response.accessToken());
        assertEquals("refresh-token", response.refreshToken());
        assertNotNull(code.getConsumedAt());
        verify(refreshTokenService).issue(user);
        assertThrows(ResponseStatusException.class,
                () -> service.exchange("one-time-code"));
    }

    private String hash(String value) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(value.getBytes(StandardCharsets.UTF_8)));
    }
}
