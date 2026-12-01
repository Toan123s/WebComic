package com.comichub.service;

import com.comichub.dto.admin.AdminAnalyticsPeriod;
import com.comichub.dto.admin.AdminAnalyticsResponse;
import com.comichub.dto.admin.AdminAnalyticsResponse.DailyRevenue;
import com.comichub.dto.admin.AdminAnalyticsResponse.DailyUserRegistrations;
import com.comichub.dto.admin.AdminAnalyticsResponse.RevenueByPlan;
import com.comichub.dto.admin.AdminAnalyticsResponse.SubscriptionPlan;
import com.comichub.dto.admin.AdminAnalyticsResponse.UserStatsPage;
import com.comichub.dto.admin.AdminAnalyticsResponse.UserStatsRow;
import com.comichub.repository.AdminAnalyticsRepository;
import com.comichub.repository.AdminAnalyticsRepository.DailyRegistrationProjection;
import com.comichub.repository.AdminAnalyticsRepository.DailyRevenueProjection;
import com.comichub.repository.AdminAnalyticsRepository.UserPaymentStatsProjection;
import com.comichub.repository.SubscriptionRepository;
import com.comichub.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

@Service
@Transactional(readOnly = true)
public class AdminAnalyticsService {

    private final AdminAnalyticsRepository analyticsRepository;
    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;

    public AdminAnalyticsService(
            AdminAnalyticsRepository analyticsRepository,
            UserRepository userRepository,
            SubscriptionRepository subscriptionRepository) {
        this.analyticsRepository = analyticsRepository;
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
    }

    public AdminAnalyticsResponse getAnalytics(
            AdminAnalyticsPeriod period,
            int page,
            int size,
            String searchQuery) {
        requireAdmin();
        if (period == null) {
            throw new IllegalArgumentException("Khoảng thời gian không hợp lệ");
        }
        if (page < 0 || size < 1 || size > 50) {
            throw new IllegalArgumentException("Phân trang không hợp lệ");
        }

        LocalDateTime now = LocalDateTime.now();
        LocalDate toDate = now.toLocalDate();
        LocalDate fromDate = switch (period) {
            case TODAY -> toDate;
            case LAST_7_DAYS -> toDate.minusDays(6);
            case LAST_30_DAYS -> toDate.minusDays(29);
        };
        LocalDateTime fromDateTime = fromDate.atStartOfDay();
        String query = searchQuery == null || searchQuery.isBlank()
                ? null
                : searchQuery.trim().toLowerCase(Locale.ROOT);

        Map<LocalDate, long[]> revenueByDate = new HashMap<>();
        Map<String, long[]> revenueByPlan = new TreeMap<>();
        for (DailyRevenueProjection row : analyticsRepository.findDailyRevenueByPlan(
                fromDateTime, now)) {
            LocalDate date = LocalDate.parse(row.getDay());
            long count = valueOrZero(row.getPaidOrderCount());
            long amount = valueOrZero(row.getRevenueVnd());
            long[] dayTotals = revenueByDate.computeIfAbsent(date, ignored -> new long[2]);
            dayTotals[0] += amount;
            dayTotals[1] += count;
            long[] planTotals = revenueByPlan.computeIfAbsent(
                    row.getPlanCode(), ignored -> new long[2]);
            planTotals[0] += amount;
            planTotals[1] += count;
        }

        List<DailyRevenue> revenueTrend = new ArrayList<>();
        long grossRevenue = 0;
        long paidOrderCount = 0;
        for (LocalDate date = fromDate; !date.isAfter(toDate); date = date.plusDays(1)) {
            long[] totals = revenueByDate.getOrDefault(date, new long[2]);
            revenueTrend.add(new DailyRevenue(date, totals[0], totals[1]));
            grossRevenue += totals[0];
            paidOrderCount += totals[1];
        }
        List<RevenueByPlan> revenuePlanBreakdown = revenueByPlan.entrySet().stream()
                .map(entry -> new RevenueByPlan(
                        entry.getKey(), entry.getValue()[0], entry.getValue()[1]))
                .sorted((left, right) -> Long.compare(
                        right.amountVnd(), left.amountVnd()))
                .toList();

        Map<LocalDate, Long> registrationsByDate = new HashMap<>();
        for (DailyRegistrationProjection row : analyticsRepository.findDailyRegistrations(
                fromDateTime, now)) {
            registrationsByDate.put(
                    LocalDate.parse(row.getDay()),
                    valueOrZero(row.getRegistrations()));
        }
        List<DailyUserRegistrations> registrationTrend = new ArrayList<>();
        long newUsers = 0;
        for (LocalDate date = fromDate; !date.isAfter(toDate); date = date.plusDays(1)) {
            long registrations = registrationsByDate.getOrDefault(date, 0L);
            registrationTrend.add(new DailyUserRegistrations(date, registrations));
            newUsers += registrations;
        }

        List<SubscriptionPlan> subscriptionPlanBreakdown = subscriptionRepository
                .countActiveSubscriptionsByPlan(now)
                .stream()
                .map(row -> new SubscriptionPlan(
                        row.getPlanCode(), valueOrZero(row.getActiveSubscriptions())))
                .sorted((left, right) -> Long.compare(
                        right.activeSubscriptions(), left.activeSubscriptions()))
                .toList();

        Page<UserPaymentStatsProjection> userPage =
                analyticsRepository.findUserPaymentStats(
                        fromDateTime, now, query, PageRequest.of(page, size));
        List<UserStatsRow> users = userPage.getContent().stream()
                .map(AdminAnalyticsService::toUserStatsRow)
                .toList();

        return new AdminAnalyticsResponse(
                period.name(),
                fromDate,
                toDate,
                grossRevenue,
                paidOrderCount,
                revenueTrend,
                revenuePlanBreakdown,
                userRepository.count(),
                userRepository.countByStatus("ACTIVE"),
                userRepository.countByStatus("BANNED"),
                userRepository.countByStatus("INACTIVE"),
                newUsers,
                registrationTrend,
                subscriptionRepository.countActiveSubscribers(now),
                subscriptionPlanBreakdown,
                new UserStatsPage(
                        users,
                        userPage.getNumber(),
                        userPage.getSize(),
                        userPage.getTotalElements(),
                        userPage.getTotalPages()));
    }

    private static UserStatsRow toUserStatsRow(UserPaymentStatsProjection row) {
        return new UserStatsRow(
                row.getUserId(),
                row.getUsername(),
                row.getStatus(),
                row.getRegisteredAt(),
                valueOrZero(row.getPaidOrderCount()),
                valueOrZero(row.getAmountPaidVnd()),
                row.getLastPaidAt());
    }

    private static long valueOrZero(Long value) {
        return value == null ? 0L : value;
    }

    private void requireAdmin() {
        Authentication authentication = SecurityContextHolder.getContext()
                .getAuthentication();
        boolean isAdmin = authentication != null && authentication.getAuthorities()
                .stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
        if (!isAdmin) {
            throw new AccessDeniedException("Chỉ ADMIN mới được xem thống kê");
        }
    }
}
