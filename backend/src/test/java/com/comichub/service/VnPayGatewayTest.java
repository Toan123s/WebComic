package com.comichub.service;

import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class VnPayGatewayTest {

    private final VnPayGateway gateway = new VnPayGateway(
            "TESTMERCHANT",
            "test-hash-secret",
            "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
            "http://localhost:8080/api/payments/vnpay/return");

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
    void alteredAmountInvalidatesSignature() {
        String url = gateway.createPaymentUrl(
                "TXN123", 125_000, "127.0.0.1",
                java.time.LocalDateTime.of(2026, 5, 1, 12, 0));
        Map<String, String> parameters = parseQuery(URI.create(url).getRawQuery());
        parameters.put("vnp_Amount", "1");

        assertFalse(gateway.hasValidSignature(parameters));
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
