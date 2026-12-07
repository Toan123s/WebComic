package com.comichub.config;

import com.comichub.entity.Role;
import com.comichub.entity.User;
import com.comichub.entity.UserRole;
import com.comichub.repository.RoleRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.regex.Pattern;

@Component
@ConditionalOnProperty(prefix = "admin.bootstrap", name = "enabled", havingValue = "true")
public class AdminBootstrapRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapRunner.class);
    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final PasswordEncoder passwordEncoder;
    private final String username;
    private final String email;
    private final String password;

    public AdminBootstrapRunner(
            RoleRepository roleRepository,
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            PasswordEncoder passwordEncoder,
            @Value("${admin.bootstrap.username:}") String username,
            @Value("${admin.bootstrap.email:}") String email,
            @Value("${admin.bootstrap.password:}") String password) {
        this.roleRepository = roleRepository;
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.passwordEncoder = passwordEncoder;
        this.username = username;
        this.email = email;
        this.password = password;
    }

    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void run(ApplicationArguments args) {
        String normalizedUsername = username == null ? "" : username.trim();
        String normalizedEmail = email == null ? "" : email.trim();
        if (!isValidConfiguration(normalizedUsername, normalizedEmail, password)) {
            log.error("Admin bootstrap skipped: username, email, or password configuration is invalid.");
            return;
        }

        if (userRoleRepository.countByRole_Name("ADMIN") > 0) {
            log.info("Admin bootstrap skipped because an ADMIN role is already assigned.");
            return;
        }

        if (userRepository.existsByUsername(normalizedUsername)
                || userRepository.existsByEmail(normalizedEmail)) {
            log.error("Admin bootstrap skipped: the configured username or email already exists.");
            return;
        }

        Role userRole = roleRepository.findByName("USER").orElse(null);
        Role adminRole = roleRepository.findByName("ADMIN").orElse(null);
        if (userRole == null || adminRole == null) {
            log.error("Admin bootstrap skipped: USER or ADMIN role is missing from the database.");
            return;
        }

        User user = new User();
        user.setUsername(normalizedUsername);
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setDisplayName(normalizedUsername);
        user.setStatus("ACTIVE");
        user.setEmailVerified(false);
        User savedUser = userRepository.saveAndFlush(user);

        UserRole userAssignment = new UserRole();
        userAssignment.setUser(savedUser);
        userAssignment.setRole(userRole);
        UserRole adminAssignment = new UserRole();
        adminAssignment.setUser(savedUser);
        adminAssignment.setRole(adminRole);
        userRoleRepository.saveAll(List.of(userAssignment, adminAssignment));

        log.warn("Admin bootstrap created '{}' with email verification pending. "
                + "Remove ADMIN_BOOTSTRAP_* environment variables after this deployment.",
                normalizedUsername);
    }

    private boolean isValidConfiguration(String username, String email, String password) {
        return username.length() >= 3
                && username.length() <= 50
                && email.length() <= 100
                && EMAIL_PATTERN.matcher(email).matches()
                && password != null
                && password.length() >= 16
                && password.length() <= 72;
    }
}
