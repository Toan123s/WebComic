package com.comichub.service;

import com.comichub.dto.payment.PaymentOrderStatusResponse;
import com.comichub.dto.payment.PaymentReconciliationResponse;
import com.comichub.dto.payment.SubscriptionPlanResponse;
import com.comichub.dto.payment.SubscriptionPlanTermResponse;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private static final String READER_AI = "READER_AI";
    private static final String CREATOR = "CREATOR";
    private static final String PENDING = "PENDING";
    private static final String PAID = "PAID";
    private static final String FAILED = "FAILED";
    private static final DateTimeFormatter VNPAY_DATE_FORMAT =
            DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final PaymentOrderRepository paymentOrderRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RoleRepository roleRepository;
    private final VnPayGateway vnPayGateway;
    private final long readerAiMonthlyPrice;
    private final long readerAiSixMonthPrice;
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
            @Value("${app.payment.reader-ai-six-month-price-vnd:0}") long readerAiSixMonthPrice,
            @Value("${app.payment.creator-price-vnd:0}") long creatorMonthlyPrice) {
        this.paymentOrderRepository = paymentOrderRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.vnPayGateway = vnPayGateway;
        this.readerAiMonthlyPrice = readerAiMonthlyPrice;
        this.readerAiSixMonthPrice = readerAiSixMonthPrice;
        this.creatorMonthlyPrice = creatorMonthlyPrice;
    }

    public List<SubscriptionPlanResponse> plans() {
        boolean gatewayReady = vnPayGateway.isConfigured();
        long readerAiDiscount = readerAiMonthlyPrice > 0
                ? Math.max(0, Math.multiplyExact(readerAiMonthlyPrice, 6)
                        - Math.max(0, readerAiSixMonthPrice))
                : 0;
        List<SubscriptionPlanTermResponse> readerAiTerms = List.of(
                new SubscriptionPlanTermResponse(
                        1, Math.max(0, readerAiMonthlyPrice), 0,
                        gatewayReady && readerAiMonthlyPrice > 0),
                new SubscriptionPlanTermResponse(
                        6, Math.max(0, readerAiSixMonthPrice), readerAiDiscount,
                        gatewayReady && readerAiSixMonthPrice > 0));
        List<SubscriptionPlanTermResponse> creatorTerms = List.of(
                new SubscriptionPlanTermResponse(
                        1, Math.max(0, creatorMonthlyPrice), 0,
                        gatewayReady && creatorMonthlyPrice > 0));
        return List.of(
                new SubscriptionPlanResponse(READER_AI, "ComicHub AI",
                        "Sử dụng trợ lý AI; đọc truyện vẫn miễn phí.",
                        Math.max(0, readerAiMonthlyPrice),
                        readerAiTerms.stream().anyMatch(
                                SubscriptionPlanTermResponse::purchaseEnabled),
                        readerAiTerms),
                new SubscriptionPlanResponse(CREATOR, "Creator",
                        "Quyền sáng tạo và quản lý nội dung cùng quyền sử dụng AI.",
                        Math.max(0, creatorMonthlyPrice),
                        creatorTerms.stream().anyMatch(
                                SubscriptionPlanTermResponse::purchaseEnabled),
                        creatorTerms));
    }

    @Transactional
    public VnPayCheckoutResponse startCheckout(
            String username, String planCode, int durationMonths, String clientIp) {
        String normalizedPlan = planCode == null ? "" : planCode.trim().toUpperCase();
        long amount = priceFor(normalizedPlan, durationMonths);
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
        order.setDurationMonths(durationMonths);
        order.setStatus(PENDING);
        order.setCreatedAt(now);
        order.setExpiresAt(now.plusMinutes(15));
        paymentOrderRepository.save(order);

        return new VnPayCheckoutResponse(txnRef, paymentUrl);
    }

    @Transactional
    public CallbackResult processVnPayCallback(Map<String, String> parameters) {
        if (!vnPayGateway.hasValidSignature(parameters)) {
            log.warn("VNPay callback rejected because signature verification failed");
            return new CallbackResult(CallbackOutcome.INVALID, null);
        }
        if (!vnPayGateway.belongsToConfiguredMerchant(parameters)) {
            log.warn("VNPay callback rejected because the merchant code did not match");
            return new CallbackResult(CallbackOutcome.INVALID, null);
        }

        String txnRef = parameters.get("vnp_TxnRef");
        if (txnRef == null || txnRef.isBlank()) {
            log.warn("VNPay callback rejected because transaction reference is missing");
            return new CallbackResult(CallbackOutcome.INVALID, null);
        }

        Optional<PaymentOrder> optionalOrder =
                paymentOrderRepository.findByTxnRefForUpdate(txnRef);
        if (optionalOrder.isEmpty()) {
            log.warn("VNPay callback references unknown order {}", txnRef);
            return new CallbackResult(CallbackOutcome.NOT_FOUND, txnRef);
        }
        PaymentOrder order = optionalOrder.get();

        if (!PENDING.equals(order.getStatus())) {
            if (PAID.equals(order.getStatus())) {
                return new CallbackResult(CallbackOutcome.SUCCESS, txnRef);
            }
            if (FAILED.equals(order.getStatus())) {
                return new CallbackResult(CallbackOutcome.PAYMENT_FAILED, txnRef);
            }
            return new CallbackResult(CallbackOutcome.ALREADY_FINAL, txnRef);
        }

        String amountValue = parameters.get("vnp_Amount");
        long expectedAmount;
        try {
            expectedAmount = Math.multiplyExact(order.getAmountVnd(), 100L);
        } catch (ArithmeticException exception) {
            return new CallbackResult(CallbackOutcome.AMOUNT_MISMATCH, txnRef);
        }
        String currency = parameters.get("vnp_CurrCode");
        if (amountValue == null || !Long.toString(expectedAmount).equals(amountValue)
                || (currency != null && !currency.isBlank() && !"VND".equals(currency))) {
            log.warn(
                    "VNPay amount/currency mismatch for order {}: expected amount {}, "
                            + "received amount {}, currency {}",
                    txnRef, expectedAmount, amountValue, parameters.get("vnp_CurrCode"));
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
        return toOrderStatusResponse(order);
    }

    @Transactional
    public PaymentReconciliationResponse checkVnPayStatus(String username, String txnRef) {
        PaymentOrder order = paymentOrderRepository
                .findByTxnRefAndUser_Username(txnRef, username)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Không tìm thấy giao dịch."));

        if (!PENDING.equals(order.getStatus())) {
            return reconciliationResponse(
                    order, null, "Đơn hàng đã có trạng thái " + order.getStatus() + ".");
        }
        if (!vnPayGateway.isQueryConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "VNPay QueryDR chưa được cấu hình.");
        }

        VnPayGateway.QueryDrResult query;
        try {
            query = vnPayGateway.queryTransaction(
                    order.getTxnRef(), order.getCreatedAt(), LocalDateTime.now());
        } catch (RestClientException | IllegalStateException exception) {
            log.warn("VNPay QueryDR failed for order {} ({})",
                    txnRef,
                    exception instanceof IllegalStateException
                            ? exception.getMessage()
                            : exception.getClass().getSimpleName());
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Chưa truy vấn được trạng thái từ VNPay. Vui lòng thử lại sau.");
        }

        if (!"00".equals(query.responseCode())) {
            return reconciliationResponse(
                    order, query, "VNPay chưa trả kết quả tra cứu thành công. "
                            + "Đơn vẫn đang chờ xác nhận; không thanh toán lại.");
        }
        if (!"00".equals(query.transactionStatus())) {
            return reconciliationResponse(
                    order, query, "VNPay hiện trả trạng thái giao dịch "
                            + query.transactionStatus()
                            + ". Đơn chưa được kích hoạt; không thanh toán lại.");
        }

        long expectedAmount;
        try {
            expectedAmount = Math.multiplyExact(order.getAmountVnd(), 100L);
        } catch (ArithmeticException exception) {
            return reconciliationResponse(
                    order, query, "Số tiền đơn hàng không hợp lệ để đối chiếu.");
        }
        if (!Long.toString(expectedAmount).equals(query.amount())) {
            log.warn("VNPay QueryDR amount mismatch for order {}: expected {}, received {}",
                    txnRef, expectedAmount, query.amount());
            return reconciliationResponse(
                    order, query, "Số tiền VNPay trả về không khớp; đơn chưa được kích hoạt. "
                            + "Vui lòng liên hệ hỗ trợ và không thanh toán lại.");
        }

        PaymentOrder lockedOrder = paymentOrderRepository.findByTxnRefForUpdate(txnRef)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Không tìm thấy giao dịch."));
        if (PENDING.equals(lockedOrder.getStatus())) {
            LocalDateTime now = LocalDateTime.now();
            lockedOrder.setStatus(PAID);
            lockedOrder.setResponseCode(query.responseCode());
            lockedOrder.setTransactionStatus(query.transactionStatus());
            lockedOrder.setGatewayTransactionNo(query.transactionNo());
            lockedOrder.setPaidAt(parseVnPayDate(query.payDate(), now));
            activateSubscription(lockedOrder, now);
            paymentOrderRepository.save(lockedOrder);
        }

        return reconciliationResponse(
                lockedOrder, query,
                PAID.equals(lockedOrder.getStatus())
                        ? "VNPay đã xác nhận thanh toán thành công; gói đã được kích hoạt."
                        : "Đơn đã được cập nhật bởi một xác nhận khác.");
    }

    @Transactional(readOnly = true)
    public List<PaymentOrderStatusResponse> paymentHistory(String username) {
        return paymentOrderRepository
                .findTop20ByUser_UsernameOrderByCreatedAtDesc(username)
                .stream()
                .map(this::toOrderStatusResponse)
                .toList();
    }

    private PaymentOrderStatusResponse toOrderStatusResponse(PaymentOrder order) {
        return new PaymentOrderStatusResponse(
                order.getTxnRef(),
                order.getPlanCode(),
                order.getAmountVnd(),
                order.getDurationMonths(),
                order.getStatus(),
                order.getCreatedAt(),
                order.getPaidAt());
    }

    private PaymentReconciliationResponse reconciliationResponse(
            PaymentOrder order, VnPayGateway.QueryDrResult query, String message) {
        return new PaymentReconciliationResponse(
                toOrderStatusResponse(order),
                query == null ? order.getResponseCode() : query.responseCode(),
                query == null ? order.getTransactionStatus() : query.transactionStatus(),
                query == null ? order.getGatewayTransactionNo() : query.transactionNo(),
                message);
    }

    private LocalDateTime parseVnPayDate(String value, LocalDateTime fallback) {
        if (value == null || !value.matches("\\d{14}")) {
            return fallback;
        }
        return LocalDateTime.parse(value, VNPAY_DATE_FORMAT);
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
        subscription.setExpiresAt(nextPeriodStart.plusMonths(order.getDurationMonths()));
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

    private long priceFor(String planCode, int durationMonths) {
        if (READER_AI.equals(planCode)) {
            return switch (durationMonths) {
                case 1 -> readerAiMonthlyPrice;
                case 6 -> readerAiSixMonthPrice;
                default -> throw invalidPlanTerm();
            };
        }
        if (CREATOR.equals(planCode) && durationMonths == 1) {
            return creatorMonthlyPrice;
        }
        throw invalidPlanTerm();
    }

    private ResponseStatusException invalidPlanTerm() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Kỳ hạn của gói đăng ký không hợp lệ.");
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
