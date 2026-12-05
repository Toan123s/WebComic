package com.comichub.service;

import com.comichub.entity.PaymentOrder;
import com.comichub.entity.Role;
import com.comichub.entity.Subscription;
import com.comichub.entity.User;
import com.comichub.entity.UserRole;
import com.comichub.dto.payment.SubscriptionPlanResponse;
import com.comichub.repository.PaymentOrderRepository;
import com.comichub.repository.RoleRepository;
import com.comichub.repository.SubscriptionRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PaymentServiceTest {

    private static final String HASH_SECRET = "test-hash-secret";
    private PaymentOrderRepository paymentOrderRepository;
    private SubscriptionRepository subscriptionRepository;
    private UserRoleRepository userRoleRepository;
    private RoleRepository roleRepository;
    private UserRepository userRepository;
    private PaymentService paymentService;
    private VnPayGateway vnPayGateway;
    private PaymentOrder order;

    @BeforeEach
    void setUp() {
        paymentOrderRepository = mock(PaymentOrderRepository.class);
        subscriptionRepository = mock(SubscriptionRepository.class);
        userRepository = mock(UserRepository.class);
        userRoleRepository = mock(UserRoleRepository.class);
        roleRepository = mock(RoleRepository.class);
        vnPayGateway = spy(new VnPayGateway(
                "TESTMERCHANT", HASH_SECRET,
                "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:8080/api/payments/vnpay/return",
                "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction",
                "127.0.0.1"));
        paymentService = new PaymentService(
                paymentOrderRepository,
                subscriptionRepository,
                userRepository,
                userRoleRepository,
                roleRepository,
                vnPayGateway,
                10000,
                50000,
                20000);

        User user = new User();
        user.setId(7L);
        user.setUsername("creator");
        order = new PaymentOrder();
        order.setUser(user);
        order.setTxnRef("ORDER-7");
        order.setPlanCode("CREATOR");
        order.setAmountVnd(10000L);
        order.setDurationMonths(1);
        order.setStatus("PENDING");
        order.setCreatedAt(LocalDateTime.now());
        order.setExpiresAt(LocalDateTime.now().plusMinutes(15));
        when(paymentOrderRepository.findByTxnRefForUpdate("ORDER-7"))
                .thenReturn(Optional.of(order));
        when(userRoleRepository.findAssignmentsByUserId(7L))
                .thenReturn(java.util.List.of());
        Role author = new Role();
        author.setId(2);
        author.setName("AUTHOR");
        when(roleRepository.findByName("AUTHOR")).thenReturn(Optional.of(author));
    }

    @Test
    void rejectsSignedCallbackWithMismatchedAmount() throws Exception {
        PaymentService.CallbackResult result = paymentService.processVnPayCallback(
                signedCallback("1000"));

        assertEquals(PaymentService.CallbackOutcome.AMOUNT_MISMATCH, result.outcome());
        assertEquals("PENDING", order.getStatus());
        verify(subscriptionRepository, never()).save(any(Subscription.class));
    }

    @Test
    void doesNotActivateSubscriptionForUnknownOrder() throws Exception {
        when(paymentOrderRepository.findByTxnRefForUpdate("ORDER-7"))
                .thenReturn(Optional.empty());

        PaymentService.CallbackResult result = paymentService.processVnPayCallback(
                signedCallback("1000000"));

        assertEquals(PaymentService.CallbackOutcome.NOT_FOUND, result.outcome());
        verify(subscriptionRepository, never()).save(any(Subscription.class));
    }

    @Test
    void activatesCreatorSubscriptionAndTreatsDuplicateCallbackIdempotently() throws Exception {
        when(subscriptionRepository.findByUserAndPlanForUpdate(7L, "CREATOR"))
                .thenReturn(Optional.empty());
        Map<String, String> callback = signedCallback("1000000");

        PaymentService.CallbackResult first = paymentService.processVnPayCallback(callback);
        PaymentService.CallbackResult duplicate = paymentService.processVnPayCallback(callback);

        assertEquals(PaymentService.CallbackOutcome.SUCCESS, first.outcome());
        assertEquals(PaymentService.CallbackOutcome.SUCCESS, duplicate.outcome());
        assertEquals("PAID", order.getStatus());
        assertNotNull(order.getPaidAt());
        verify(subscriptionRepository).save(any(Subscription.class));
        verify(userRoleRepository).save(any());
    }

    @Test
    void acceptsSignedVndCallbackWhenCurrencyFieldIsOmitted() throws Exception {
        when(subscriptionRepository.findByUserAndPlanForUpdate(7L, "CREATOR"))
                .thenReturn(Optional.empty());

        PaymentService.CallbackResult result = paymentService.processVnPayCallback(
                signedCallback("1000000", null));

        assertEquals(PaymentService.CallbackOutcome.SUCCESS, result.outcome());
        assertEquals("PAID", order.getStatus());
        verify(subscriptionRepository).save(any(Subscription.class));
    }

    @Test
    void rejectsSignedCallbackWithUnsupportedCurrency() throws Exception {
        PaymentService.CallbackResult result = paymentService.processVnPayCallback(
                signedCallback("1000000", "USD"));

        assertEquals(PaymentService.CallbackOutcome.AMOUNT_MISMATCH, result.outcome());
        assertEquals("PENDING", order.getStatus());
        verify(subscriptionRepository, never()).save(any(Subscription.class));
    }

    @Test
    void renewalExtendsAnActiveSubscriptionByOneMonth() throws Exception {
        LocalDateTime oldExpiry = LocalDateTime.now().plusDays(12);
        Subscription existing = new Subscription();
        existing.setUser(order.getUser());
        existing.setPlanCode("CREATOR");
        existing.setStatus("ACTIVE");
        existing.setStartsAt(LocalDateTime.now().minusDays(18));
        existing.setExpiresAt(oldExpiry);
        when(subscriptionRepository.findByUserAndPlanForUpdate(7L, "CREATOR"))
                .thenReturn(Optional.of(existing));
        Role author = new Role();
        author.setName("AUTHOR");
        UserRole existingAssignment = new UserRole();
        existingAssignment.setRole(author);
        when(userRoleRepository.findAssignmentsByUserId(7L))
                .thenReturn(java.util.List.of(existingAssignment));

        paymentService.processVnPayCallback(signedCallback("1000000"));

        assertEquals(oldExpiry.plusMonths(1), existing.getExpiresAt());
        verify(userRoleRepository, never()).save(any());
    }

    @Test
    void sixMonthReaderAiPlanHasDiscountAndPersistsPaidTerm() {
        User reader = new User();
        reader.setId(8L);
        reader.setUsername("reader");
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(reader));

        SubscriptionPlanResponse readerPlan = paymentService.plans().stream()
                .filter(plan -> "READER_AI".equals(plan.code()))
                .findFirst()
                .orElseThrow();

        assertEquals(2, readerPlan.terms().size());
        assertEquals(50000L, readerPlan.terms().get(1).priceVnd());
        assertEquals(10000L, readerPlan.terms().get(1).discountAmountVnd());

        paymentService.startCheckout("reader", "READER_AI", 6, "127.0.0.1");

        verify(paymentOrderRepository).save(argThat(order ->
                "READER_AI".equals(order.getPlanCode())
                        && order.getAmountVnd() == 50000L
                        && order.getDurationMonths() == 6));
    }

    @Test
    void sixMonthRenewalExtendsActiveReaderAiSubscriptionBySixMonths() throws Exception {
        order.setPlanCode("READER_AI");
        order.setAmountVnd(50000L);
        order.setDurationMonths(6);
        LocalDateTime oldExpiry = LocalDateTime.now().plusDays(12);
        Subscription existing = new Subscription();
        existing.setUser(order.getUser());
        existing.setPlanCode("READER_AI");
        existing.setStatus("ACTIVE");
        existing.setStartsAt(LocalDateTime.now().minusDays(18));
        existing.setExpiresAt(oldExpiry);
        when(subscriptionRepository.findByUserAndPlanForUpdate(7L, "READER_AI"))
                .thenReturn(Optional.of(existing));

        paymentService.processVnPayCallback(signedCallback("5000000"));

        assertEquals(oldExpiry.plusMonths(6), existing.getExpiresAt());
        assertEquals("ACTIVE", existing.getStatus());
    }

    @Test
    void paymentHistoryReturnsOrderStatusAndDuration() {
        when(paymentOrderRepository
                .findTop20ByUser_UsernameOrderByCreatedAtDesc("creator"))
                .thenReturn(java.util.List.of(order));

        var history = paymentService.paymentHistory("creator");

        assertEquals(1, history.size());
        assertEquals("ORDER-7", history.get(0).txnRef());
        assertEquals(1, history.get(0).durationMonths());
        assertEquals("PENDING", history.get(0).status());
    }

    @Test
    void queryDrSuccessActivatesPendingOrderExactlyOnce() {
        when(paymentOrderRepository.findByTxnRefAndUser_Username("ORDER-7", "creator"))
                .thenReturn(Optional.of(order));
        when(paymentOrderRepository.findByTxnRefForUpdate("ORDER-7"))
                .thenReturn(Optional.of(order));
        when(subscriptionRepository.findByUserAndPlanForUpdate(7L, "CREATOR"))
                .thenReturn(Optional.empty());
        doReturn(new VnPayGateway.QueryDrResult(
                "ORDER-7", "1000000", "00", "00", "123456",
                "20261204230000", "Success"))
                .when(vnPayGateway)
                .queryTransaction(eq("ORDER-7"), any(LocalDateTime.class), any(LocalDateTime.class));

        var first = paymentService.checkVnPayStatus("creator", "ORDER-7");
        var duplicate = paymentService.checkVnPayStatus("creator", "ORDER-7");

        assertEquals("PAID", first.order().status());
        assertEquals("00", first.vnpayTransactionStatus());
        assertEquals("PAID", duplicate.order().status());
        verify(subscriptionRepository).save(any(Subscription.class));
        verify(userRoleRepository).save(any());
    }

    @Test
    void queryDrPendingStatusDoesNotActivateOrder() {
        when(paymentOrderRepository.findByTxnRefAndUser_Username("ORDER-7", "creator"))
                .thenReturn(Optional.of(order));
        doReturn(new VnPayGateway.QueryDrResult(
                "ORDER-7", "1000000", "00", "01", null, null, "Pending"))
                .when(vnPayGateway)
                .queryTransaction(eq("ORDER-7"), any(LocalDateTime.class), any(LocalDateTime.class));

        var result = paymentService.checkVnPayStatus("creator", "ORDER-7");

        assertEquals("PENDING", result.order().status());
        assertEquals("01", result.vnpayTransactionStatus());
        verify(subscriptionRepository, never()).save(any(Subscription.class));
    }

    @Test
    void queryDrAmountMismatchDoesNotActivateOrder() {
        when(paymentOrderRepository.findByTxnRefAndUser_Username("ORDER-7", "creator"))
                .thenReturn(Optional.of(order));
        doReturn(new VnPayGateway.QueryDrResult(
                "ORDER-7", "500000", "00", "00", "123456",
                "20261204230000", "Success"))
                .when(vnPayGateway)
                .queryTransaction(eq("ORDER-7"), any(LocalDateTime.class), any(LocalDateTime.class));

        var result = paymentService.checkVnPayStatus("creator", "ORDER-7");

        assertEquals("PENDING", result.order().status());
        verify(subscriptionRepository, never()).save(any(Subscription.class));
    }

    @Test
    void queryDrDoesNotRunForAnotherUsersOrder() {
        when(paymentOrderRepository.findByTxnRefAndUser_Username("ORDER-7", "other"))
                .thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class,
                () -> paymentService.checkVnPayStatus("other", "ORDER-7"));

        verify(vnPayGateway, never()).queryTransaction(
                any(), any(LocalDateTime.class), any(LocalDateTime.class));
    }

    private Map<String, String> signedCallback(String amount) throws Exception {
        Map<String, String> parameters = new TreeMap<>();
        parameters.put("vnp_TmnCode", "TESTMERCHANT");
        parameters.put("vnp_TxnRef", "ORDER-7");
        parameters.put("vnp_Amount", amount);
        return signedCallback(parameters, "VND");
    }

    private Map<String, String> signedCallback(String amount, String currency)
            throws Exception {
        Map<String, String> parameters = new TreeMap<>();
        parameters.put("vnp_TmnCode", "TESTMERCHANT");
        parameters.put("vnp_TxnRef", "ORDER-7");
        parameters.put("vnp_Amount", amount);
        return signedCallback(parameters, currency);
    }

    private Map<String, String> signedCallback(
            Map<String, String> parameters, String currency) throws Exception {
        if (currency != null) {
            parameters.put("vnp_CurrCode", currency);
        }
        parameters.put("vnp_ResponseCode", "00");
        parameters.put("vnp_TransactionStatus", "00");
        parameters.put("vnp_TransactionNo", "123456");
        parameters.put("vnp_SecureHash", sign(parameters));
        return parameters;
    }

    private String sign(Map<String, String> parameters) throws Exception {
        String data = parameters.entrySet().stream()
                .filter(entry -> !"vnp_SecureHash".equals(entry.getKey()))
                .map(entry -> URLEncoder.encode(entry.getKey(), StandardCharsets.UTF_8)
                        + "="
                        + URLEncoder.encode(entry.getValue(), StandardCharsets.UTF_8))
                .collect(java.util.stream.Collectors.joining("&"));
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec(HASH_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        return java.util.HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
}
