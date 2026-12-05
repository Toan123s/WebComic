package com.comichub.controller;

import com.comichub.dto.payment.PaymentOrderStatusResponse;
import com.comichub.service.PaymentService;
import com.comichub.service.SubscriptionAccessService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.core.Authentication;

import java.net.URI;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PaymentControllerTest {

    @Test
    void redirectsAmountMismatchToDedicatedResultStatus() {
        PaymentService paymentService = mock(PaymentService.class);
        SubscriptionAccessService subscriptionAccessService =
                mock(SubscriptionAccessService.class);
        PaymentController controller = new PaymentController(
                paymentService, subscriptionAccessService, "http://localhost:5173");
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addParameter("vnp_TxnRef", "TXN-1");
        when(paymentService.processVnPayCallback(anyMap()))
                .thenReturn(new PaymentService.CallbackResult(
                        PaymentService.CallbackOutcome.AMOUNT_MISMATCH, "TXN-1"));

        var response = controller.paymentReturn(request);

        assertEquals(HttpStatus.SEE_OTHER, response.getStatusCode());
        assertEquals(
                URI.create("http://localhost:5173/payment/result"
                        + "?status=amount_mismatch&txnRef=TXN-1"),
                response.getHeaders().getLocation());
    }

    @Test
    void paymentHistoryUsesAuthenticatedUsername() {
        PaymentService paymentService = mock(PaymentService.class);
        SubscriptionAccessService subscriptionAccessService =
                mock(SubscriptionAccessService.class);
        PaymentController controller = new PaymentController(
                paymentService, subscriptionAccessService, "http://localhost:5173");
        Authentication authentication = mock(Authentication.class);
        when(authentication.getName()).thenReturn("reader");
        List<PaymentOrderStatusResponse> history = List.of(
                new PaymentOrderStatusResponse(
                        "ORDER-1", "READER_AI", 10000, 1, "PAID",
                        LocalDateTime.now(), LocalDateTime.now()));
        when(paymentService.paymentHistory("reader")).thenReturn(history);

        assertEquals(history, controller.paymentHistory(authentication));
    }
}
