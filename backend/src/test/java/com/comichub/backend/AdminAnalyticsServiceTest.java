package com.comichub.backend;

import com.comichub.dto.admin.AdminAnalyticsPeriod;
import com.comichub.dto.admin.AdminAnalyticsResponse;
import com.comichub.repository.AdminAnalyticsRepository;
import com.comichub.repository.SubscriptionRepository;
import com.comichub.repository.UserRepository;
import com.comichub.service.AdminAnalyticsService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminAnalyticsServiceTest {

    @Mock
    private AdminAnalyticsRepository analyticsRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private SubscriptionRepository subscriptionRepository;

    @InjectMocks
    private AdminAnalyticsService analyticsService;

    @BeforeEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void returnsSevenDailyBucketsAndAggregatedMetrics() {
        LocalDate today = LocalDate.now();
        var revenueRow = org.mockito.Mockito.mock(
                AdminAnalyticsRepository.DailyRevenueProjection.class);
        when(revenueRow.getDay()).thenReturn(today.minusDays(1).toString());
        when(revenueRow.getPlanCode()).thenReturn("CREATOR");
        when(revenueRow.getPaidOrderCount()).thenReturn(2L);
        when(revenueRow.getRevenueVnd()).thenReturn(100_000L);
        when(analyticsRepository.findDailyRevenueByPlan(any(), any()))
                .thenReturn(List.of(revenueRow));

        var registrationRow = org.mockito.Mockito.mock(
                AdminAnalyticsRepository.DailyRegistrationProjection.class);
        when(registrationRow.getDay()).thenReturn(today.toString());
        when(registrationRow.getRegistrations()).thenReturn(3L);
        when(analyticsRepository.findDailyRegistrations(any(), any()))
                .thenReturn(List.of(registrationRow));

        var userRow = org.mockito.Mockito.mock(
                AdminAnalyticsRepository.UserPaymentStatsProjection.class);
        when(userRow.getUserId()).thenReturn(4L);
        when(userRow.getUsername()).thenReturn("reader");
        when(userRow.getStatus()).thenReturn("ACTIVE");
        when(userRow.getRegisteredAt()).thenReturn(today.atStartOfDay());
        when(userRow.getPaidOrderCount()).thenReturn(2L);
        when(userRow.getAmountPaidVnd()).thenReturn(100_000L);
        when(userRow.getLastPaidAt()).thenReturn(LocalDateTime.now());
        when(analyticsRepository.findUserPaymentStats(any(), any(), eq("reader"), any()))
                .thenReturn(new PageImpl<>(
                        List.of(userRow), PageRequest.of(0, 10), 1));

        var activePlan = org.mockito.Mockito.mock(
                SubscriptionRepository.ActiveSubscriptionPlanProjection.class);
        when(activePlan.getPlanCode()).thenReturn("CREATOR");
        when(activePlan.getActiveSubscriptions()).thenReturn(1L);
        when(subscriptionRepository.countActiveSubscriptionsByPlan(any()))
                .thenReturn(List.of(activePlan));
        when(subscriptionRepository.countActiveSubscribers(any())).thenReturn(1L);
        when(userRepository.count()).thenReturn(10L);
        when(userRepository.countByStatus("ACTIVE")).thenReturn(8L);
        when(userRepository.countByStatus("BANNED")).thenReturn(1L);
        when(userRepository.countByStatus("INACTIVE")).thenReturn(1L);
        setAuthentication("admin", "ADMIN");

        AdminAnalyticsResponse result = analyticsService.getAnalytics(
                AdminAnalyticsPeriod.LAST_7_DAYS, 0, 10, " reader ");

        assertEquals(today.minusDays(6), result.fromDate());
        assertEquals(7, result.revenueTrend().size());
        assertEquals(100_000L, result.grossRevenueVnd());
        assertEquals(2L, result.paidOrderCount());
        assertEquals(3L, result.newUsers());
        assertEquals(1L, result.activeSubscribers());
        assertEquals(100_000L, result.users().content().getFirst().amountPaidVnd());
        verify(analyticsRepository).findUserPaymentStats(
                any(), any(), eq("reader"), any());
    }

    @Test
    void nonAdminCannotReadAnalytics() {
        setAuthentication("reader", "USER");

        assertThrows(AccessDeniedException.class,
                () -> analyticsService.getAnalytics(
                        AdminAnalyticsPeriod.TODAY, 0, 10, null));
    }

    private void setAuthentication(String username, String role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        username,
                        "token",
                        List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }
}
