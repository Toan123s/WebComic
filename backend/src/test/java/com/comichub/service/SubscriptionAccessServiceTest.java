package com.comichub.service;

import com.comichub.repository.SubscriptionRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SubscriptionAccessServiceTest {

    private SubscriptionRepository subscriptionRepository;
    private UserRoleRepository userRoleRepository;
    private SubscriptionAccessService service;

    @BeforeEach
    void setUp() {
        subscriptionRepository = mock(SubscriptionRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        userRoleRepository = mock(UserRoleRepository.class);
        service = new SubscriptionAccessService(
                subscriptionRepository, userRepository, userRoleRepository);
    }

    @Test
    void expiredCreatorSubscriptionKeepsAuthorWorkspaceButRemovesAiAccess() {
        when(subscriptionRepository.existsByUser_IdAndPlanCodeAndStatusAndExpiresAtAfter(
                eq(5L), eq("CREATOR"), eq("ACTIVE"), any(LocalDateTime.class)))
                .thenReturn(false);
        when(subscriptionRepository.existsByUser_IdAndPlanCodeAndStatusAndExpiresAtAfter(
                eq(5L), eq("READER_AI"), eq("ACTIVE"), any(LocalDateTime.class)))
                .thenReturn(false);
        when(userRoleRepository.findRoleNamesByUserId(5L)).thenReturn(List.of("USER", "AUTHOR"));

        assertEquals(List.of("AUTHOR", "USER"), service.effectiveRoleNames(5L));
        assertFalse(service.canUseReaderAi(5L));
    }

    @Test
    void activeCreatorSubscriptionPreservesAuthorAndAiAccess() {
        when(subscriptionRepository.existsByUser_IdAndPlanCodeAndStatusAndExpiresAtAfter(
                eq(5L), eq("CREATOR"), eq("ACTIVE"), any(LocalDateTime.class)))
                .thenReturn(true);
        when(userRoleRepository.findRoleNamesByUserId(5L)).thenReturn(List.of("USER", "AUTHOR"));

        assertEquals(List.of("AUTHOR", "USER"), service.effectiveRoleNames(5L));
        assertTrue(service.canUseReaderAi(5L));
    }

    @Test
    void activeReaderAiSubscriptionAllowsAiWithoutCreatorPlan() {
        when(subscriptionRepository.existsByUser_IdAndPlanCodeAndStatusAndExpiresAtAfter(
                eq(5L), eq("READER_AI"), eq("ACTIVE"), any(LocalDateTime.class)))
                .thenReturn(true);
        when(subscriptionRepository.existsByUser_IdAndPlanCodeAndStatusAndExpiresAtAfter(
                eq(5L), eq("CREATOR"), eq("ACTIVE"), any(LocalDateTime.class)))
                .thenReturn(false);

        assertTrue(service.canUseReaderAi(5L));
    }
}
