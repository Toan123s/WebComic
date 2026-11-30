package com.comichub.service;

import com.comichub.dto.payment.PaymentOrderStatusResponse;
import com.comichub.dto.payment.SubscriptionPlanResponse;
import com.comichub.dto.payment.VnPayCheckoutResponse;
import com.comichub.entity.PaymentOrder;
import com.comichub.entity.Role;
import com.comichub.entity.Subscription;
import com.comichub.entity.User;
import com.comichub.entity.UserRole;
import com.comichub.repository.PaymentOrderRepository;
import com.comichub.repository.RoleRepository;
import com.comichub.repository.SubscriptionRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {

    private static final String READER_AI = "READER_AI";
    private static final String CREATOR = "CREATOR";
    private static final String PENDING = "PENDING";
    private static final String PAID = "PAID";
    private static final String FAILED = "FAILED";

    private final PaymentOrderRepository paymentOrderRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RoleRepository roleRepository;
    private final VnPayGateway vnPayGateway;
    private final long readerAiMonthlyPrice;
    private final long creatorMonthlyPrice;
    private final SecureRandom secureRandom = new SecureRandom();

    public PaymentService(
            PaymentOrderRepository paymentOrderRepository,
            SubscriptionRepository subscriptionRepository,
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            RoleRepository roleRepository,
            VnPayGateway vnPayGateway,
            @Value("${app.payment.reader-ai-price-vnd:0}") long readerAiMonthlyPrice,
            @Value("${app.payment.creator-price-vnd:0}") long creatorMonthlyPrice) {
        this.paymentOrderRepository = paymentOrderRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.vnPayGateway = vnPayGateway;
        this.readerAiMonthlyPrice = readerAiMonthlyPrice;
        this.creatorMonthlyPrice = creatorMonthlyPrice;
    }

    public List<SubscriptionPlanResponse> plans() {
        boolean gatewayReady = vnPayGateway.isConfigured();
        return List.of(
                new SubscriptionPlanResponse(READER_AI, "ComicHub AI",
                        "Sử dụng trợ lý AI; đọc truyện vẫn miễn phí.",
                        Math.max(0, readerAiMonthlyPrice),
                        gatewayReady && readerAiMonthlyPrice > 0),
                new SubscriptionPlanResponse(CREATOR, "Creator",
                        "Quyền sáng tạo và quản lý nội dung cùng quyền sử dụng AI.",
                        Math.max(0, creatorMonthlyPrice),
                        gatewayReady && creatorMonthlyPrice > 0));
    }

    @Transactional
    public VnPayCheckoutResponse startCheckout(String username, String planCode, String clientIp) {
        String normalizedPlan = planCode == null ? "" : planCode.trim().toUpperCase();
        long amount = priceFor(normalizedPlan);
        if (amount <= 0) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Giá của gói này chưa được cấu hình.");
        }
        if (!vnPayGateway.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "VNPay chưa được cấu hình cho môi trường này.");
        }

        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại."));
        LocalDateTime now = LocalDateTime.now();
        String txnRef = generateTxnRef();
        String paymentUrl = vnPayGateway.createPaymentUrl(txnRef, amount, clientIp, now);

        PaymentOrder order = new PaymentOrder();
        order.setUser(user);
        order.setTxnRef(txnRef);
        order.setPlanCode(normalizedPlan);
        order.setAmountVnd(amount);
        order.setStatus(PENDING);
        order.setCreatedAt(now);
        order.setExpiresAt(now.plusMinutes(15));
        paymentOrderRepository.save(order);

        return new VnPayCheckoutResponse(txnRef, paymentUrl);
    }

    @Transactional
    public CallbackResult processVnPayCallback(Map<String, String> parameters) {
        if (!vnPayGateway.hasValidSignature(parameters)
                || !vnPayGateway.belongsToConfiguredMerchant(parameters)) {
            return new CallbackResult(CallbackOutcome.INVALID, null);
        }

        String txnRef = parameters.get("vnp_TxnRef");
        if (txnRef == null || txnRef.isBlank()) {
            return new CallbackResult(CallbackOutcome.INVALID, null);
        }

        Optional<PaymentOrder> optionalOrder =
                paymentOrderRepository.findByTxnRefForUpdate(txnRef);
        if (optionalOrder.isEmpty()) {
            return new CallbackResult(CallbackOutcome.NOT_FOUND, txnRef);
        }
        PaymentOrder order = optionalOrder.get();

        if (!PENDING.equals(order.getStatus())) {
            return new CallbackResult(CallbackOutcome.ALREADY_FINAL, txnRef);
        }

        String amountValue = parameters.get("vnp_Amount");
        long expectedAmount;
        try {
            expectedAmount = Math.multiplyExact(order.getAmountVnd(), 100L);
        } catch (ArithmeticException exception) {
            return new CallbackResult(CallbackOutcome.AMOUNT_MISMATCH, txnRef);
        }
        if (amountValue == null || !Long.toString(expectedAmount).equals(amountValue)
                || !"VND".equals(parameters.get("vnp_CurrCode"))) {
            return new CallbackResult(CallbackOutcome.AMOUNT_MISMATCH, txnRef);
        }

        String responseCode = parameters.get("vnp_ResponseCode");
        String transactionStatus = parameters.get("vnp_TransactionStatus");
        order.setGatewayTransactionNo(parameters.get("vnp_TransactionNo"));
        order.setResponseCode(responseCode);
        order.setTransactionStatus(transactionStatus);

        if (!"00".equals(responseCode) || !"00".equals(transactionStatus)) {
            order.setStatus(FAILED);
            paymentOrderRepository.save(order);
            return new CallbackResult(CallbackOutcome.PAYMENT_FAILED, txnRef);
        }

        LocalDateTime now = LocalDateTime.now();
        order.setStatus(PAID);
        order.setPaidAt(now);
        activateSubscription(order, now);
        paymentOrderRepository.save(order);
        return new CallbackResult(CallbackOutcome.SUCCESS, txnRef);
    }

    @Transactional(readOnly = true)
    public PaymentOrderStatusResponse orderStatus(String username, String txnRef) {
        PaymentOrder order = paymentOrderRepository
                .findByTxnRefAndUser_Username(txnRef, username)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Không tìm thấy giao dịch."));
        return new PaymentOrderStatusResponse(
                order.getTxnRef(),
                order.getPlanCode(),
                order.getAmountVnd(),
                order.getStatus(),
                order.getCreatedAt(),
                order.getPaidAt());
    }

    private void activateSubscription(PaymentOrder order, LocalDateTime now) {
        User user = order.getUser();
        Subscription subscription = subscriptionRepository
                .findByUserAndPlanForUpdate(user.getId(), order.getPlanCode())
                .orElseGet(() -> {
                    Subscription created = new Subscription();
                    created.setUser(user);
                    created.setPlanCode(order.getPlanCode());
                    return created;
                });

        LocalDateTime previousExpiry = subscription.getExpiresAt();
        boolean extendingActivePeriod = previousExpiry != null && previousExpiry.isAfter(now);
        LocalDateTime nextPeriodStart = extendingActivePeriod
                ? previousExpiry : now;
        subscription.setStatus("ACTIVE");
        if (!extendingActivePeriod || subscription.getStartsAt() == null) {
            subscription.setStartsAt(now);
        }
        subscription.setExpiresAt(nextPeriodStart.plusMonths(1));
        subscription.setUpdatedAt(now);
        subscriptionRepository.save(subscription);

        if (CREATOR.equals(order.getPlanCode())) {
            ensureAuthorRole(user);
        }
    }

    private void ensureAuthorRole(User user) {
        boolean alreadyAssigned = userRoleRepository.findAssignmentsByUserId(user.getId())
                .stream()
                .anyMatch(assignment -> assignment.getRole() != null
                        && "AUTHOR".equalsIgnoreCase(assignment.getRole().getName()));
        if (alreadyAssigned) {
            return;
        }

        Role authorRole = roleRepository.findByName("AUTHOR")
                .orElseThrow(() -> new IllegalStateException(
                        "AUTHOR role is missing from the roles table"));
        UserRole assignment = new UserRole();
        assignment.setUser(user);
        assignment.setRole(authorRole);
        userRoleRepository.save(assignment);
    }

    private long priceFor(String planCode) {
        return switch (planCode) {
            case READER_AI -> readerAiMonthlyPrice;
            case CREATOR -> creatorMonthlyPrice;
            default -> throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Gói đăng ký không hợp lệ.");
        };
    }

    private String generateTxnRef() {
        byte[] randomPart = new byte[16];
        secureRandom.nextBytes(randomPart);
        return UUID.randomUUID().toString().replace("-", "").toUpperCase()
                + java.util.HexFormat.of().formatHex(randomPart).toUpperCase();
    }

    public enum CallbackOutcome {
        SUCCESS,
        PAYMENT_FAILED,
        INVALID,
        NOT_FOUND,
        AMOUNT_MISMATCH,
        ALREADY_FINAL
    }

    public record CallbackResult(CallbackOutcome outcome, String txnRef) {
    }
}
