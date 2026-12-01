package com.comichub.dto.admin;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record AdminAnalyticsResponse(
        String period,
        LocalDate fromDate,
        LocalDate toDate,
        long grossRevenueVnd,
        long paidOrderCount,
        List<DailyRevenue> revenueTrend,
        List<RevenueByPlan> revenueByPlan,
        long totalUsers,
        long activeUsers,
        long bannedUsers,
        long inactiveUsers,
        long newUsers,
        List<DailyUserRegistrations> userRegistrationTrend,
        long activeSubscribers,
        List<SubscriptionPlan> subscriptionsByPlan,
        UserStatsPage users
) {
    public record DailyRevenue(LocalDate date, long amountVnd, long paidOrderCount) {
    }

    public record RevenueByPlan(String planCode, long amountVnd, long paidOrderCount) {
    }

    public record DailyUserRegistrations(LocalDate date, long registrations) {
    }

    public record SubscriptionPlan(String planCode, long activeSubscriptions) {
    }

    public record UserStatsPage(
            List<UserStatsRow> content,
            int page,
            int size,
            long totalElements,
            int totalPages) {
    }

    public record UserStatsRow(
            long userId,
            String username,
            String status,
            LocalDateTime registeredAt,
            long paidOrderCount,
            long amountPaidVnd,
            LocalDateTime lastPaidAt) {
    }
}
