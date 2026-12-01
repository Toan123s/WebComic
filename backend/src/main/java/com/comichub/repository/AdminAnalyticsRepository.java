package com.comichub.repository;

import com.comichub.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface AdminAnalyticsRepository extends Repository<User, Long> {

    @Query(value = """
            SELECT CONVERT(varchar(10), CAST(payment.paid_at AS date), 23) AS day,
                   payment.plan_code AS planCode,
                   COUNT_BIG(*) AS paidOrderCount,
                   SUM(payment.amount_vnd) AS revenueVnd
            FROM payment_orders payment
            WHERE payment.status = 'PAID'
              AND payment.paid_at >= :fromDate
              AND payment.paid_at < :toDate
            GROUP BY CAST(payment.paid_at AS date), payment.plan_code
            ORDER BY CAST(payment.paid_at AS date), payment.plan_code
            """, nativeQuery = true)
    List<DailyRevenueProjection> findDailyRevenueByPlan(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate);

    @Query(value = """
            SELECT CONVERT(varchar(10), CAST(account.created_at AS date), 23) AS day,
                   COUNT_BIG(*) AS registrations
            FROM users account
            WHERE account.created_at >= :fromDate
              AND account.created_at < :toDate
            GROUP BY CAST(account.created_at AS date)
            ORDER BY CAST(account.created_at AS date)
            """, nativeQuery = true)
    List<DailyRegistrationProjection> findDailyRegistrations(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate);

    @Query(value = """
            SELECT account.id AS userId,
                   account.username AS username,
                   account.status AS status,
                   account.created_at AS registeredAt,
                   COUNT_BIG(payment.id) AS paidOrderCount,
                   COALESCE(SUM(payment.amount_vnd), 0) AS amountPaidVnd,
                   MAX(payment.paid_at) AS lastPaidAt
            FROM users account
            LEFT JOIN payment_orders payment
              ON payment.user_id = account.id
             AND payment.status = 'PAID'
             AND payment.paid_at >= :fromDate
             AND payment.paid_at < :toDate
            WHERE (:query IS NULL
                   OR LOWER(account.username) LIKE CONCAT('%', LOWER(:query), '%')
                   OR CAST(account.id AS varchar(20)) LIKE CONCAT('%', :query, '%'))
            GROUP BY account.id, account.username, account.status, account.created_at
            ORDER BY COALESCE(SUM(payment.amount_vnd), 0) DESC,
                     COUNT_BIG(payment.id) DESC,
                     account.created_at DESC
            """,
            countQuery = """
                    SELECT COUNT_BIG(*)
                    FROM users account
                    WHERE (:query IS NULL
                           OR LOWER(account.username) LIKE CONCAT('%', LOWER(:query), '%')
                           OR CAST(account.id AS varchar(20)) LIKE CONCAT('%', :query, '%'))
                    """,
            nativeQuery = true)
    Page<UserPaymentStatsProjection> findUserPaymentStats(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            @Param("query") String query,
            Pageable pageable);

    interface DailyRevenueProjection {
        String getDay();

        String getPlanCode();

        Long getPaidOrderCount();

        Long getRevenueVnd();
    }

    interface DailyRegistrationProjection {
        String getDay();

        Long getRegistrations();
    }

    interface UserPaymentStatsProjection {
        Long getUserId();

        String getUsername();

        String getStatus();

        LocalDateTime getRegisteredAt();

        Long getPaidOrderCount();

        Long getAmountPaidVnd();

        LocalDateTime getLastPaidAt();
    }
}
