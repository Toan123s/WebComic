package com.comichub.service;

import com.comichub.dto.payment.SubscriptionOverviewResponse;
import com.comichub.entity.Subscription;
import com.comichub.repository.SubscriptionRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
public class SubscriptionAccessService {

    private static final Set<String> ALLOWED_ROLES =
            Set.of("USER", "AUTHOR", "MODERATOR", "ADMIN");
    private static final String READER_AI = "READER_AI";
    private static final String CREATOR = "CREATOR";
    private static final String ACTIVE = "ACTIVE";

    private final SubscriptionRepository subscriptionRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;

    public SubscriptionAccessService(
            SubscriptionRepository subscriptionRepository,
            UserRepository userRepository,
            UserRoleRepository userRoleRepository) {
        this.subscriptionRepository = subscriptionRepository;
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
    }

    @Transactional(readOnly = true)
    public boolean canUseReaderAi(Long userId) {
        LocalDateTime now = LocalDateTime.now();
        return hasActivePlan(userId, READER_AI, now)
                || hasActivePlan(userId, CREATOR, now);
    }

    @Transactional(readOnly = true)
    public boolean canUseReaderAi(String username) {
        return userRepository.findByUsername(username)
                .map(user -> canUseReaderAi(user.getId()))
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public boolean hasActiveCreatorPlan(Long userId) {
        return hasActivePlan(userId, CREATOR, LocalDateTime.now());
    }

    @Transactional(readOnly = true)
    public boolean hasActiveCreatorPlan(String username) {
        return userRepository.findByUsername(username)
                .map(user -> hasActiveCreatorPlan(user.getId()))
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public List<String> effectiveRoleNames(Long userId) {
        return userRoleRepository.findRoleNamesByUserId(userId).stream()
                .filter(role -> role != null && !role.isBlank())
                .map(role -> role.trim().toUpperCase(Locale.ROOT))
                .filter(ALLOWED_ROLES::contains)
                .distinct()
                .sorted()
                .toList();
    }

    @Transactional(readOnly = true)
    public SubscriptionOverviewResponse overview(String username) {
        Long userId = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException(
                        "Authenticated user no longer exists"))
                .getId();
        LocalDateTime now = LocalDateTime.now();
        Optional<Subscription> readerAi = subscriptionRepository
                .findByUser_IdAndPlanCode(userId, READER_AI);
        Optional<Subscription> creator = subscriptionRepository
                .findByUser_IdAndPlanCode(userId, CREATOR);

        boolean readerAiActive = hasActivePlan(userId, READER_AI, now);
        boolean creatorActive = hasActivePlan(userId, CREATOR, now);
        boolean readerAiAccess = readerAiActive || creatorActive;

        return new SubscriptionOverviewResponse(
                readerAiAccess,
                readerAiActive ? readerAi.get().getExpiresAt()
                        : creatorActive ? creator.get().getExpiresAt()
                        : readerAi.map(Subscription::getExpiresAt).orElse(null),
                readerAiAccess ? ACTIVE : subscriptionStatus(readerAi, false),
                creatorActive,
                creator.map(Subscription::getExpiresAt).orElse(null),
                subscriptionStatus(creator, creatorActive));
    }

    private boolean hasActivePlan(Long userId, String planCode, LocalDateTime now) {
        return subscriptionRepository.existsByUser_IdAndPlanCodeAndStatusAndExpiresAtAfter(
                userId, planCode, ACTIVE, now);
    }

    private String subscriptionStatus(
            Optional<Subscription> subscription, boolean currentlyActive) {
        if (currentlyActive) {
            return ACTIVE;
        }
        return subscription.isPresent() ? "EXPIRED" : "NONE";
    }
}
