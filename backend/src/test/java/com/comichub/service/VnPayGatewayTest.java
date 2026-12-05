package com.comichub.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.http.HttpMethod.POST;

class VnPayGatewayTest {

    private final VnPayGateway gateway = new VnPayGateway(
            "TESTMERCHANT",
            "test-hash-secret",
            "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
            "http://localhost:8080/api/payments/vnpay/return",
            "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction",
            "127.0.0.1");

    @Test
    void generatedPaymentUrlHasValidSignature() throws Exception {
        String url = gateway.createPaymentUrl(
                "TXN123", 125_000, "127.0.0.1",
                java.time.LocalDateTime.of(2026, 5, 1, 12, 0));
        Map<String, String> parameters = parseQuery(URI.create(url).getRawQuery());

        assertEquals(parameters.get("vnp_SecureHash"), sign(parameters), parameters.toString());
        assertTrue(gateway.hasValidSignature(parameters));
        assertTrue(gateway.belongsToConfiguredMerchant(parameters));
        assertTrue(url.contains("vnp_Amount=12500000"));
    }

    @Test
    void normalizesIpv6LoopbackToIpv4ForVnPay() throws Exception {
        String url = gateway.createPaymentUrl(
                "TXN123", 125_000, "0:0:0:0:0:0:0:1",
                java.time.LocalDateTime.of(2026, 5, 1, 12, 0));
        Map<String, String> parameters = parseQuery(URI.create(url).getRawQuery());

        assertEquals("127.0.0.1", parameters.get("vnp_IpAddr"));
        assertTrue(gateway.hasValidSignature(parameters));
    }

    @Test
    void alteredAmountInvalidatesSignature() {
        String url = gateway.createPaymentUrl(
                "TXN123", 125_000, "127.0.0.1",
                java.time.LocalDateTime.of(2026, 5, 1, 12, 0));
        Map<String, String> parameters = parseQuery(URI.create(url).getRawQuery());
        parameters.put("vnp_Amount", "1");

        assertFalse(gateway.hasValidSignature(parameters));
    }

    @Test
    void ignoresEmptyOptionalCallbackParametersWhenValidatingSignature() throws Exception {
        String url = gateway.createPaymentUrl(
                "TXN123", 125_000, "127.0.0.1",
                java.time.LocalDateTime.of(2026, 5, 1, 12, 0));
        Map<String, String> parameters = parseQuery(URI.create(url).getRawQuery());
        parameters.put("vnp_BankTranNo", "");

        assertTrue(gateway.hasValidSignature(parameters));
    }

    @Test
    void queryDrSendsSignedRequestAndVerifiesSignedResponse() throws Exception {
        String queryUrl = "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction";
        RestClient.Builder clientBuilder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(clientBuilder).build();
        VnPayGateway queryGateway = new VnPayGateway(
                "TESTMERCHANT",
                "test-hash-secret",
                "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:8080/api/payments/vnpay/return",
                queryUrl,
                "127.0.0.1",
                clientBuilder.build());

        Map<String, Object> response = successfulQueryResponse();
        response.put("vnp_SecureHash", signQueryResponse(response));
        server.expect(requestTo(queryUrl))
                .andExpect(method(POST))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().json("{\"vnp_Command\":\"querydr\","
                        + "\"vnp_TmnCode\":\"TESTMERCHANT\","
                        + "\"vnp_TxnRef\":\"TXN123\"}"))
                .andRespond(withSuccess(
                        new ObjectMapper().writeValueAsString(response),
                        MediaType.APPLICATION_JSON));

        VnPayGateway.QueryDrResult result = queryGateway.queryTransaction(
                "TXN123",
                java.time.LocalDateTime.of(2026, 5, 1, 12, 0),
                java.time.LocalDateTime.of(2026, 5, 1, 12, 5));

        server.verify();
        assertEquals("TXN123", result.txnRef());
        assertEquals("5000000", result.amount());
        assertEquals("00", result.responseCode());
        assertEquals("00", result.transactionStatus());
        assertEquals("98765", result.transactionNo());
    }

    @Test
    void verifiesQueryResponseSignatureWhenJsonFieldsAreNumbers() throws Exception {
        String queryUrl = "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction";
        RestClient.Builder clientBuilder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(clientBuilder).build();
        VnPayGateway queryGateway = new VnPayGateway(
                "TESTMERCHANT",
                "test-hash-secret",
                "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:8080/api/payments/vnpay/return",
                queryUrl,
                "127.0.0.1",
                clientBuilder.build());

        Map<String, Object> response = successfulQueryResponse();
        response.put("vnp_ResponseCode", 0);
        response.put("vnp_Amount", 5_000_000);
        response.put("vnp_PayDate", 20260501120500L);
        response.put("vnp_TransactionNo", 98765);
        response.put("vnp_TransactionStatus", 0);
        response.put("vnp_PromotionAmount", 0.0);
        response.put("vnp_SecureHash", signQueryResponse(response));
        server.expect(requestTo(queryUrl))
                .andRespond(withSuccess(
                        new ObjectMapper().writeValueAsString(response),
                        MediaType.APPLICATION_JSON));

        VnPayGateway.QueryDrResult result = queryGateway.queryTransaction(
                "TXN123",
                java.time.LocalDateTime.of(2026, 5, 1, 12, 0),
                java.time.LocalDateTime.of(2026, 5, 1, 12, 5));

        server.verify();
        assertEquals("5000000", result.amount());
        assertEquals("00", result.responseCode());
        assertEquals("00", result.transactionStatus());
        assertEquals("98765", result.transactionNo());
    }

    @Test
    void rejectsQueryResponseWithInvalidSignature() throws Exception {
        String queryUrl = "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction";
        RestClient.Builder clientBuilder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(clientBuilder).build();
        VnPayGateway queryGateway = new VnPayGateway(
                "TESTMERCHANT",
                "test-hash-secret",
                "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:8080/api/payments/vnpay/return",
                queryUrl,
                "127.0.0.1",
                clientBuilder.build());
        Map<String, Object> response = successfulQueryResponse();
        response.put("vnp_SecureHash", "bad-signature");
        server.expect(requestTo(queryUrl))
                .andRespond(withSuccess(
                        new ObjectMapper().writeValueAsString(response),
                        MediaType.APPLICATION_JSON));

        IllegalStateException exception = org.junit.jupiter.api.Assertions.assertThrows(
                IllegalStateException.class,
                () -> queryGateway.queryTransaction(
                        "TXN123",
                        java.time.LocalDateTime.of(2026, 5, 1, 12, 0),
                        java.time.LocalDateTime.of(2026, 5, 1, 12, 5)));
        assertTrue(exception.getMessage().contains(
                "VNPay query response signature was invalid"));
        assertTrue(exception.getMessage().contains("secureHashPresent=true"));
        server.verify();
    }

    @Test
    void queryIsNotConfiguredWithoutServerIpAddress() {
        VnPayGateway queryGateway = new VnPayGateway(
                "TESTMERCHANT",
                "test-hash-secret",
                "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:8080/api/payments/vnpay/return",
                "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction",
                "");

        assertFalse(queryGateway.isQueryConfigured());
    }

    @Test
    void rejectsSignedQueryResponseForDifferentTransactionReference() throws Exception {
        String queryUrl = "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction";
        RestClient.Builder clientBuilder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(clientBuilder).build();
        VnPayGateway queryGateway = new VnPayGateway(
                "TESTMERCHANT",
                "test-hash-secret",
                "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:8080/api/payments/vnpay/return",
                queryUrl,
                "127.0.0.1",
                clientBuilder.build());
        Map<String, Object> response = successfulQueryResponse();
        response.put("vnp_TxnRef", "OTHER-TXN");
        response.put("vnp_SecureHash", signQueryResponse(response));
        server.expect(requestTo(queryUrl))
                .andRespond(withSuccess(
                        new ObjectMapper().writeValueAsString(response),
                        MediaType.APPLICATION_JSON));

        IllegalStateException exception = org.junit.jupiter.api.Assertions.assertThrows(
                IllegalStateException.class,
                () -> queryGateway.queryTransaction(
                        "TXN123",
                        java.time.LocalDateTime.of(2026, 5, 1, 12, 0),
                        java.time.LocalDateTime.of(2026, 5, 1, 12, 5)));

        assertEquals(
                "VNPay query response transaction reference did not match",
                exception.getMessage());
        server.verify();
    }

    private Map<String, Object> successfulQueryResponse() {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("vnp_ResponseId", "response-1");
        response.put("vnp_Command", "querydr");
        response.put("vnp_ResponseCode", "00");
        response.put("vnp_Message", "Success");
        response.put("vnp_TmnCode", "TESTMERCHANT");
        response.put("vnp_TxnRef", "TXN123");
        response.put("vnp_Amount", "5000000");
        response.put("vnp_BankCode", "NCB");
        response.put("vnp_PayDate", "20260501120500");
        response.put("vnp_TransactionNo", "98765");
        response.put("vnp_TransactionType", "01");
        response.put("vnp_TransactionStatus", "00");
        response.put("vnp_OrderInfo", "ComicHub subscription TXN123");
        return response;
    }

    private String signQueryResponse(Map<String, Object> response) throws Exception {
        String data = String.join("|",
                field(response, "vnp_ResponseId"),
                field(response, "vnp_Command"),
                field(response, "vnp_ResponseCode"),
                field(response, "vnp_Message"),
                "TESTMERCHANT",
                field(response, "vnp_TxnRef"),
                field(response, "vnp_Amount"),
                field(response, "vnp_BankCode"),
                field(response, "vnp_PayDate"),
                field(response, "vnp_TransactionNo"),
                field(response, "vnp_TransactionType"),
                field(response, "vnp_TransactionStatus"),
                field(response, "vnp_OrderInfo"),
                field(response, "vnp_PromotionCode"),
                field(response, "vnp_PromotionAmount"));
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec("test-hash-secret".getBytes(StandardCharsets.UTF_8),
                "HmacSHA512"));
        return java.util.HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }

    private String field(Map<String, Object> values, String name) {
        Object value = values.get(name);
        if (value == null) {
            return "";
        }
        if (value instanceof Number number) {
            return new BigDecimal(number.toString())
                    .stripTrailingZeros()
                    .toPlainString();
        }
        return value.toString();
    }

    private Map<String, String> parseQuery(String query) {
        return Arrays.stream(query.split("&"))
                .map(part -> part.split("=", 2))
                .collect(Collectors.toMap(
                        pair -> URLDecoder.decode(pair[0], StandardCharsets.UTF_8),
                        pair -> URLDecoder.decode(pair[1], StandardCharsets.UTF_8)));
    }

    private String sign(Map<String, String> parameters) throws Exception {
        Map<String, String> signed = new TreeMap<>(parameters);
        signed.remove("vnp_SecureHash");
        signed.remove("vnp_SecureHashType");
        String data = signed.entrySet().stream()
                .map(entry -> URLEncoder.encode(entry.getKey(), StandardCharsets.UTF_8)
                        + "="
                        + URLEncoder.encode(entry.getValue(), StandardCharsets.UTF_8))
                .collect(Collectors.joining("&"));
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec("test-hash-secret".getBytes(StandardCharsets.UTF_8),
                "HmacSHA512"));
        return java.util.HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
}
