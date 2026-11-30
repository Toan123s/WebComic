package com.comichub.service;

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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PaymentServiceTest {

    private static final String HASH_SECRET = "test-hash-secret";
    private PaymentOrderRepository paymentOrderRepository;
    private SubscriptionRepository subscriptionRepository;
    private UserRoleRepository userRoleRepository;
    private RoleRepository roleRepository;
    private PaymentService paymentService;
    private PaymentOrder order;

    @BeforeEach
    void setUp() {
        paymentOrderRepository = mock(PaymentOrderRepository.class);
        subscriptionRepository = mock(SubscriptionRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        userRoleRepository = mock(UserRoleRepository.class);
        roleRepository = mock(RoleRepository.class);
        VnPayGateway gateway = new VnPayGateway(
                "TESTMERCHANT", HASH_SECRET,
                "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:8080/api/payments/vnpay/return");
        paymentService = new PaymentService(
                paymentOrderRepository,
                subscriptionRepository,
                userRepository,
                userRoleRepository,
                roleRepository,
                gateway,
                5000,
                10000);

        User user = new User();
        user.setId(7L);
        user.setUsername("creator");
        order = new PaymentOrder();
        order.setUser(user);
        order.setTxnRef("ORDER-7");
        order.setPlanCode("CREATOR");
        order.setAmountVnd(10000L);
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
        assertEquals(PaymentService.CallbackOutcome.ALREADY_FINAL, duplicate.outcome());
        assertEquals("PAID", order.getStatus());
        assertNotNull(order.getPaidAt());
        verify(subscriptionRepository).save(any(Subscription.class));
        verify(userRoleRepository).save(any());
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

    private Map<String, String> signedCallback(String amount) throws Exception {
        Map<String, String> parameters = new TreeMap<>();
        parameters.put("vnp_TmnCode", "TESTMERCHANT");
        parameters.put("vnp_TxnRef", "ORDER-7");
        parameters.put("vnp_Amount", amount);
        parameters.put("vnp_CurrCode", "VND");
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
