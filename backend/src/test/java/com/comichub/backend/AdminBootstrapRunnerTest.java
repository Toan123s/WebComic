package com.comichub.backend;

import com.comichub.config.AdminBootstrapRunner;
import com.comichub.entity.Role;
import com.comichub.entity.User;
import com.comichub.entity.UserRole;
import com.comichub.repository.RoleRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.boot.DefaultApplicationArguments;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminBootstrapRunnerTest {

    @Mock
    private RoleRepository roleRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserRoleRepository userRoleRepository;
    @Mock
    private PasswordEncoder passwordEncoder;

    @Test
    void createsAnUnverifiedAdminOnlyWhenNoAdminExists() {
        Role userRole = role(1, "USER");
        Role adminRole = role(4, "ADMIN");
        when(userRoleRepository.countByRole_Name("ADMIN")).thenReturn(0L);
        when(userRepository.existsByUsername("site-admin")).thenReturn(false);
        when(userRepository.existsByEmail("site-admin@example.com")).thenReturn(false);
        when(roleRepository.findByName("USER")).thenReturn(Optional.of(userRole));
        when(roleRepository.findByName("ADMIN")).thenReturn(Optional.of(adminRole));
        when(passwordEncoder.encode("a-long-bootstrap-password")).thenReturn("bcrypt-hash");
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User user = invocation.getArgument(0);
            user.setId(42L);
            return user;
        });

        runner().run(new DefaultApplicationArguments(new String[0]));

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(userCaptor.capture());
        User createdUser = userCaptor.getValue();
        assertEquals("site-admin", createdUser.getUsername());
        assertEquals("site-admin@example.com", createdUser.getEmail());
        assertEquals("bcrypt-hash", createdUser.getPasswordHash());
        assertEquals("ACTIVE", createdUser.getStatus());
        assertFalse(createdUser.isEmailVerified());

        verify(userRoleRepository).saveAll(argThat(assignments -> {
            List<String> roleNames = new ArrayList<>();
            assignments.forEach(assignment ->
                    roleNames.add(assignment.getRole().getName()));
            roleNames.sort(String::compareTo);
            return List.of("ADMIN", "USER").equals(roleNames);
        }));
    }

    @Test
    void doesNotCreateAnotherAdminWhenOneAlreadyExists() {
        when(userRoleRepository.countByRole_Name("ADMIN")).thenReturn(1L);

        runner().run(new DefaultApplicationArguments(new String[0]));

        verify(userRepository, never()).saveAndFlush(any(User.class));
        verify(userRoleRepository, never()).saveAll(any());
    }

    @Test
    void doesNotTakeOverAnExistingAccount() {
        when(userRoleRepository.countByRole_Name("ADMIN")).thenReturn(0L);
        when(userRepository.existsByUsername("site-admin")).thenReturn(true);

        runner().run(new DefaultApplicationArguments(new String[0]));

        verify(userRepository, never()).saveAndFlush(any(User.class));
        verify(userRoleRepository, never()).saveAll(any());
    }

    @Test
    void rejectsShortBootstrapPasswordsWithoutWriting() {
        AdminBootstrapRunner runner = new AdminBootstrapRunner(
                roleRepository,
                userRepository,
                userRoleRepository,
                passwordEncoder,
                "site-admin",
                "site-admin@example.com",
                "short");

        runner.run(new DefaultApplicationArguments(new String[0]));

        verify(userRoleRepository, never()).countByRole_Name("ADMIN");
        verify(userRepository, never()).saveAndFlush(any(User.class));
        verify(userRoleRepository, never()).saveAll(any());
    }

    private AdminBootstrapRunner runner() {
        return new AdminBootstrapRunner(
                roleRepository,
                userRepository,
                userRoleRepository,
                passwordEncoder,
                "site-admin",
                "site-admin@example.com",
                "a-long-bootstrap-password");
    }

    private Role role(int id, String name) {
        Role role = new Role();
        role.setId(id);
        role.setName(name);
        return role;
    }
}
