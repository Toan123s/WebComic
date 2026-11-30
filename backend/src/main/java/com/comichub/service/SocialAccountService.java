package com.comichub.service;

import com.comichub.entity.Role;
import com.comichub.entity.SocialAccount;
import com.comichub.entity.User;
import com.comichub.entity.UserRole;
import com.comichub.exception.ResourceNotFoundException;
import com.comichub.repository.RoleRepository;
import com.comichub.repository.SocialAccountRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Map;

@Service
public class SocialAccountService {

    private final SocialAccountRepository socialAccountRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AccountActionService accountActionService;
    private final OAuthLoginCodeService loginCodeService;
    private final SecureRandom secureRandom = new SecureRandom();

    public SocialAccountService(
            SocialAccountRepository socialAccountRepository,
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            AccountActionService accountActionService,
            OAuthLoginCodeService loginCodeService) {
        this.socialAccountRepository = socialAccountRepository;
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.accountActionService = accountActionService;
        this.loginCodeService = loginCodeService;
    }

    @Transactional
    public OAuthLoginResult authenticate(String registrationId, OAuth2User principal) {
        String provider = registrationId.toUpperCase(Locale.ROOT);
        if (!provider.equals("GOOGLE") && !provider.equals("FACEBOOK")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhà cung cấp không hỗ trợ");
        }

        Map<String, Object> attributes = principal.getAttributes();
        String providerUserId = attribute(attributes, provider.equals("GOOGLE") ? "sub" : "id");
        String email = attribute(attributes, "email");
        if (providerUserId == null || email == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Nhà cung cấp không trả về email. Hãy cấp quyền email rồi thử lại.");
        }
        email = email.trim().toLowerCase(Locale.ROOT);
        boolean verifiedEmail = provider.equals("GOOGLE")
                && Boolean.TRUE.equals(booleanAttribute(attributes.get("email_verified")));
        if (provider.equals("GOOGLE") && !verifiedEmail) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Google chưa xác minh địa chỉ email này.");
        }
        final String normalizedEmail = email;

        User user = socialAccountRepository
                .findByProviderAndProviderUserId(provider, providerUserId)
                .map(SocialAccount::getUser)
                .orElseGet(() -> findOrCreate(
                        provider, providerUserId, normalizedEmail, verifiedEmail, attributes));

        if (!user.isEmailVerified()) {
            accountActionService.sendVerificationForUser(user.getId());
            return new OAuthLoginResult(null, true);
        }
        return new OAuthLoginResult(loginCodeService.issue(user), false);
    }

    private User findOrCreate(
            String provider,
            String providerUserId,
            String email,
            boolean verifiedEmail,
            Map<String, Object> attributes) {
        User user = userRepository.findByEmail(email).orElse(null);
        if (user != null) {
            if (!verifiedEmail) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Email đã có tài khoản. Đăng nhập bằng mật khẩu trước; không thể tự động liên kết tài khoản Facebook.");
            }
            if (!user.isEmailVerified()) {
                user.setEmailVerified(true);
                user = userRepository.save(user);
            }
        } else {
            user = new User();
            user.setUsername(generateUsername(provider));
            user.setEmail(email);
            user.setPasswordHash(passwordEncoder.encode(generateRandomPassword()));
            user.setDisplayName(attribute(attributes, "name"));
            user.setStatus("ACTIVE");
            user.setEmailVerified(verifiedEmail);
            user = userRepository.saveAndFlush(user);

            Role role = roleRepository.findByName("USER")
                    .orElseThrow(() -> new ResourceNotFoundException(
                            "Không tìm thấy role mặc định USER"));
            UserRole userRole = new UserRole();
            userRole.setUser(user);
            userRole.setRole(role);
            userRoleRepository.save(userRole);
        }

        SocialAccount socialAccount = new SocialAccount();
        socialAccount.setUser(user);
        socialAccount.setProvider(provider);
        socialAccount.setProviderUserId(providerUserId);
        socialAccount.setCreatedAt(LocalDateTime.now());
        socialAccountRepository.save(socialAccount);
        return user;
    }

    private String attribute(Map<String, Object> attributes, String name) {
        Object value = attributes.get(name);
        return value instanceof String text && !text.isBlank() ? text.trim() : null;
    }

    private boolean booleanAttribute(Object value) {
        return Boolean.TRUE.equals(value)
                || value instanceof String text && "true".equalsIgnoreCase(text);
    }

    private String generateUsername(String provider) {
        String prefix = provider.toLowerCase(Locale.ROOT) + "_user_";
        String username;
        do {
            username = prefix + Long.toString(secureRandom.nextLong(1_000_000_000L), 36);
        } while (userRepository.existsByUsername(username));
        return username;
    }

    private String generateRandomPassword() {
        byte[] bytes = new byte[48];
        secureRandom.nextBytes(bytes);
        return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public record OAuthLoginResult(String exchangeCode, boolean verificationRequired) {
    }
}
