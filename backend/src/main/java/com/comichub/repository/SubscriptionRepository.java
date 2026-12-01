package com.comichub.repository;

import com.comichub.entity.Subscription;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select subscription from Subscription subscription "
            + "where subscription.user.id = :userId "
            + "and subscription.planCode = :planCode")
    Optional<Subscription> findByUserAndPlanForUpdate(
            @Param("userId") Long userId,
            @Param("planCode") String planCode);

    Optional<Subscription> findByUser_IdAndPlanCode(Long userId, String planCode);

    boolean existsByUser_IdAndPlanCodeAndStatusAndExpiresAtAfter(
            Long userId,
            String planCode,
            String status,
            LocalDateTime now);

    @Query("select count(distinct subscription.user.id) from Subscription subscription "
            + "where subscription.status = 'ACTIVE' "
            + "and subscription.startsAt <= :now and subscription.expiresAt > :now")
    long countActiveSubscribers(@Param("now") LocalDateTime now);

    @Query("select subscription.planCode as planCode, count(subscription.id) "
            + "as activeSubscriptions from Subscription subscription "
            + "where subscription.status = 'ACTIVE' "
            + "and subscription.startsAt <= :now and subscription.expiresAt > :now "
            + "group by subscription.planCode")
    List<ActiveSubscriptionPlanProjection> countActiveSubscriptionsByPlan(
            @Param("now") LocalDateTime now);

    interface ActiveSubscriptionPlanProjection {
        String getPlanCode();

        Long getActiveSubscriptions();
    }
}
