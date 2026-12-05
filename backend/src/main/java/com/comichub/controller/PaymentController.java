package com.comichub.controller;

import com.comichub.dto.payment.PaymentOrderStatusResponse;
import com.comichub.dto.payment.PaymentReconciliationResponse;
import com.comichub.dto.payment.SubscriptionOverviewResponse;
import com.comichub.dto.payment.SubscriptionPlanResponse;
import com.comichub.dto.payment.VnPayCheckoutRequest;
import com.comichub.dto.payment.VnPayCheckoutResponse;
import com.comichub.dto.payment.VnPayIpnResponse;
import com.comichub.service.PaymentService;
import com.comichub.service.SubscriptionAccessService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api")
public class PaymentController {

    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);

    private final PaymentService paymentService;
    private final SubscriptionAccessService subscriptionAccessService;
    private final String frontendUrl;

    public PaymentController(
            PaymentService paymentService,
            SubscriptionAccessService subscriptionAccessService,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.paymentService = paymentService;
        this.subscriptionAccessService = subscriptionAccessService;
        this.frontendUrl = frontendUrl == null
                ? "" : frontendUrl.replaceAll("/+$", "");
    }

    @GetMapping("/subscriptions/plans")
    public List<SubscriptionPlanResponse> plans() {
        return paymentService.plans();
    }

    @GetMapping("/subscriptions/me")
    public SubscriptionOverviewResponse mySubscription(Authentication authentication) {
        return subscriptionAccessService.overview(authentication.getName());
    }

    @PostMapping("/payments/vnpay/checkout")
    public VnPayCheckoutResponse checkout(
            @Valid @RequestBody VnPayCheckoutRequest request,
            Authentication authentication,
            HttpServletRequest servletRequest) {
        return paymentService.startCheckout(
                authentication.getName(), request.planCode(), request.durationMonths(),
                servletRequest.getRemoteAddr());
    }

    @GetMapping("/payments/orders/{txnRef}")
    public PaymentOrderStatusResponse orderStatus(
            @PathVariable String txnRef, Authentication authentication) {
        return paymentService.orderStatus(authentication.getName(), txnRef);
    }

    @PostMapping("/payments/orders/{txnRef}/check")
    public PaymentReconciliationResponse checkVnPayStatus(
            @PathVariable String txnRef, Authentication authentication) {
        return paymentService.checkVnPayStatus(authentication.getName(), txnRef);
    }

    @GetMapping("/payments/orders")
    public List<PaymentOrderStatusResponse> paymentHistory(Authentication authentication) {
        return paymentService.paymentHistory(authentication.getName());
    }

    @GetMapping("/payments/vnpay/return")
    public ResponseEntity<Void> paymentReturn(HttpServletRequest request) {
        PaymentService.CallbackResult result =
                paymentService.processVnPayCallback(callbackParameters(request));
        log.info("VNPay browser return processed: outcome={}, txnRef={}",
                result.outcome(), result.txnRef());
        String status = switch (result.outcome()) {
            case SUCCESS -> "success";
            case PAYMENT_FAILED -> "failed";
            case AMOUNT_MISMATCH -> "amount_mismatch";
            case INVALID, NOT_FOUND -> "invalid";
            case ALREADY_FINAL -> "pending";
        };
        UriComponentsBuilder redirect = UriComponentsBuilder
                .fromUriString(frontendUrl)
                .path("/payment/result")
                .queryParam("status", status);
        Optional.ofNullable(result.txnRef())
                .ifPresent(txnRef -> redirect.queryParam("txnRef", txnRef));
        URI location = redirect.build().encode().toUri();
        return ResponseEntity.status(HttpStatus.SEE_OTHER).location(location).build();
    }

    @GetMapping("/payments/vnpay/ipn")
    public VnPayIpnResponse paymentIpn(HttpServletRequest request) {
        PaymentService.CallbackResult result =
                paymentService.processVnPayCallback(callbackParameters(request));
        log.info("VNPay IPN processed: outcome={}, txnRef={}",
                result.outcome(), result.txnRef());
        return switch (result.outcome()) {
            case SUCCESS, PAYMENT_FAILED ->
                    new VnPayIpnResponse("00", "Confirm Success");
            case ALREADY_FINAL ->
                    new VnPayIpnResponse("02", "Order already confirmed");
            case NOT_FOUND ->
                    new VnPayIpnResponse("01", "Order not found");
            case AMOUNT_MISMATCH ->
                    new VnPayIpnResponse("04", "Invalid amount");
            case INVALID ->
                    new VnPayIpnResponse("97", "Invalid signature");
        };
    }

    private Map<String, String> callbackParameters(HttpServletRequest request) {
        Map<String, String> parameters = new HashMap<>();
        request.getParameterMap().forEach((key, values) -> {
            if (values != null && values.length == 1) {
                parameters.put(key, values[0]);
            } else {
                parameters.put(key, "");
            }
        });
        return parameters;
    }
}
