package com.comichub.service;

import com.comichub.entity.Role;
import com.comichub.entity.SocialAccount;
import com.comichub.entity.User;
import com.comichub.repository.RoleRepository;
import com.comichub.repository.SocialAccountRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SocialAccountServiceTest {

    private SocialAccountRepository socialAccountRepository;
    private UserRepository userRepository;
    private UserRoleRepository userRoleRepository;
    private RoleRepository roleRepository;
    private PasswordEncoder passwordEncoder;
    private AccountActionService accountActionService;
    private OAuthLoginCodeService loginCodeService;
    private SocialAccountService service;

    @BeforeEach
    void setUp() {
        socialAccountRepository = mock(SocialAccountRepository.class);
        userRepository = mock(UserRepository.class);
        userRoleRepository = mock(UserRoleRepository.class);
        roleRepository = mock(RoleRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        accountActionService = mock(AccountActionService.class);
        loginCodeService = mock(OAuthLoginCodeService.class);
        service = new SocialAccountService(
                socialAccountRepository, userRepository, userRoleRepository,
                roleRepository, passwordEncoder, accountActionService, loginCodeService);
    }

    @Test
    void verifiedGoogleAccountCreatesUserWithOnlyDefaultReaderRole() {
        OAuth2User principal = principal(Map.of(
                "sub", "google-subject",
                "email", "reader@example.test",
                "email_verified", true,
                "name", "Reader"));
        Role role = new Role();
        role.setName("USER");
        when(socialAccountRepository.findByProviderAndProviderUserId(
                "GOOGLE", "google-subject")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("reader@example.test")).thenReturn(Optional.empty());
        when(userRepository.existsByUsername(any())).thenReturn(false);
        when(passwordEncoder.encode(any())).thenReturn("unusable-password-hash");
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            saved.setId(19L);
            return saved;
        });
        when(roleRepository.findByName("USER")).thenReturn(Optional.of(role));
        when(loginCodeService.issue(any(User.class))).thenReturn("short-lived-code");

        SocialAccountService.OAuthLoginResult result =
                service.authenticate("google", principal);

        assertFalse(result.verificationRequired());
        assertTrue(result.exchangeCode() != null);
        verify(userRoleRepository).save(any());
        verify(socialAccountRepository).save(any(SocialAccount.class));
    }

    @Test
    void facebookSignupRequiresEmailVerificationBeforeCodeIssuance() {
        OAuth2User principal = principal(Map.of(
                "id", "facebook-subject",
                "email", "reader@example.test",
                "name", "Reader"));
        Role role = new Role();
        role.setName("USER");
        when(socialAccountRepository.findByProviderAndProviderUserId(
                "FACEBOOK", "facebook-subject")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("reader@example.test")).thenReturn(Optional.empty());
        when(userRepository.existsByUsername(any())).thenReturn(false);
        when(passwordEncoder.encode(any())).thenReturn("unusable-password-hash");
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            saved.setId(20L);
            return saved;
        });
        when(roleRepository.findByName("USER")).thenReturn(Optional.of(role));

        SocialAccountService.OAuthLoginResult result =
                service.authenticate("facebook", principal);

        assertTrue(result.verificationRequired());
        verify(accountActionService).sendVerificationForUser(20L);
    }

    private OAuth2User principal(Map<String, Object> attributes) {
        OAuth2User principal = mock(OAuth2User.class);
        when(principal.getAttributes()).thenReturn(attributes);
        return principal;
    }
}
