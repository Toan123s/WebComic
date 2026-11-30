package com.comichub.service;

import com.comichub.entity.AccountActionToken;
import com.comichub.entity.User;
import com.comichub.repository.AccountActionTokenRepository;
import com.comichub.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AccountActionServiceTest {

    private UserRepository userRepository;
    private AccountActionTokenRepository tokenRepository;
    private RefreshTokenService refreshTokenService;
    private PasswordEncoder passwordEncoder;
    private AccountMailService mailService;
    private AccountActionService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        tokenRepository = mock(AccountActionTokenRepository.class);
        refreshTokenService = mock(RefreshTokenService.class);
        passwordEncoder = mock(PasswordEncoder.class);
        mailService = mock(AccountMailService.class);
        service = new AccountActionService(
                userRepository, tokenRepository, refreshTokenService,
                passwordEncoder, mailService, 1440, 30);
    }

    @Test
    void verificationConsumesTokenAndMarksEmailVerified() throws Exception {
        User user = user(8L, "reader@example.test");
        AccountActionToken token = token(user, "EMAIL_VERIFICATION", "verify-this");
        when(tokenRepository.findByHashForUpdate(hash("verify-this")))
                .thenReturn(Optional.of(token));
        when(tokenRepository.save(token)).thenReturn(token);

        service.verifyEmail("verify-this");

        assertTrue(user.isEmailVerified());
        assertFalse(token.getConsumedAt() == null);
        verify(userRepository).save(user);
    }

    @Test
    void resetPasswordChangesPasswordRevokesSessionsAndSendsNotification() throws Exception {
        User user = user(8L, "reader@example.test");
        AccountActionToken token = token(user, "PASSWORD_RESET", "reset-this");
        when(tokenRepository.findByHashForUpdate(hash("reset-this")))
                .thenReturn(Optional.of(token));
        when(tokenRepository.save(token)).thenReturn(token);
        when(passwordEncoder.encode("new-password")).thenReturn("encoded-new-password");

        service.resetPassword("reset-this", "new-password");

        assertTrue(token.getConsumedAt() != null);
        org.junit.jupiter.api.Assertions.assertEquals(
                "encoded-new-password", user.getPasswordHash());
        verify(refreshTokenService).revokeAllActiveForUser(8L);
        verify(mailService).sendPasswordChanged("reader@example.test");
    }

    @Test
    void resetRequestForUnknownEmailDoesNotRevealOrSendMail() {
        when(userRepository.findByEmail("missing@example.test")).thenReturn(Optional.empty());

        service.requestPasswordReset("missing@example.test");

        verify(mailService, never()).sendPasswordReset(any(), any());
    }

    private AccountActionToken token(User user, String type, String rawToken) throws Exception {
        AccountActionToken token = new AccountActionToken();
        token.setUser(user);
        token.setTokenHash(hash(rawToken));
        token.setTokenType(type);
        token.setCreatedAt(LocalDateTime.now());
        token.setExpiresAt(LocalDateTime.now().plusMinutes(10));
        return token;
    }

    private String hash(String value) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(value.getBytes(StandardCharsets.UTF_8)));
    }

    private User user(Long id, String email) {
        User user = new User();
        user.setId(id);
        user.setUsername("reader");
        user.setEmail(email);
        user.setPasswordHash("old-password-hash");
        return user;
    }
}
