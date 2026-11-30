package com.comichub.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

@Service
public class VnPayGateway {

    private static final String SIGNATURE_ALGORITHM = "HmacSHA512";
    private static final DateTimeFormatter VNPAY_DATE_FORMAT =
            DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final String terminalCode;
    private final String hashSecret;
    private final String paymentUrl;
    private final String returnUrl;

    public VnPayGateway(
            @Value("${app.vnpay.terminal-code:}") String terminalCode,
            @Value("${app.vnpay.hash-secret:}") String hashSecret,
            @Value("${app.vnpay.payment-url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}")
            String paymentUrl,
            @Value("${app.vnpay.return-url:}") String returnUrl) {
        this.terminalCode = terminalCode == null ? "" : terminalCode.trim();
        this.hashSecret = hashSecret == null ? "" : hashSecret.trim();
        this.paymentUrl = paymentUrl == null ? "" : paymentUrl.trim();
        this.returnUrl = returnUrl == null ? "" : returnUrl.trim();
    }

    public boolean isConfigured() {
        return !terminalCode.isBlank()
                && !hashSecret.isBlank()
                && !paymentUrl.isBlank()
                && !returnUrl.isBlank();
    }

    public String createPaymentUrl(
            String txnRef, long amountVnd, String clientIp, LocalDateTime now) {
        if (!isConfigured()) {
            throw new IllegalStateException("VNPay merchant configuration is incomplete");
        }

        long amountInMinorUnits = Math.multiplyExact(amountVnd, 100L);
        LocalDateTime vietnamTime = now.atZone(ZoneId.systemDefault())
                .withZoneSameInstant(VIETNAM_ZONE)
                .toLocalDateTime();

        Map<String, String> parameters = new TreeMap<>();
        parameters.put("vnp_Version", "2.1.0");
        parameters.put("vnp_Command", "pay");
        parameters.put("vnp_TmnCode", terminalCode);
        parameters.put("vnp_Amount", Long.toString(amountInMinorUnits));
        parameters.put("vnp_CurrCode", "VND");
        parameters.put("vnp_TxnRef", txnRef);
        parameters.put("vnp_OrderInfo", "ComicHub subscription " + txnRef);
        parameters.put("vnp_OrderType", "other");
        parameters.put("vnp_Locale", "vn");
        parameters.put("vnp_ReturnUrl", returnUrl);
        parameters.put("vnp_IpAddr", clientIp == null || clientIp.isBlank()
                ? "127.0.0.1" : clientIp);
        parameters.put("vnp_CreateDate", VNPAY_DATE_FORMAT.format(vietnamTime));
        parameters.put("vnp_ExpireDate", VNPAY_DATE_FORMAT.format(vietnamTime.plusMinutes(15)));

        String signature = sign(parameters);
        parameters.put("vnp_SecureHashType", SIGNATURE_ALGORITHM);
        parameters.put("vnp_SecureHash", signature);
        return paymentUrl + "?" + encodeQueryParameters(parameters);
    }

    public boolean hasValidSignature(Map<String, String> callbackParameters) {
        String receivedHash = callbackParameters.get("vnp_SecureHash");
        if (receivedHash == null || receivedHash.isBlank() || hashSecret.isBlank()) {
            return false;
        }

        Map<String, String> signedParameters = new TreeMap<>();
        callbackParameters.forEach((key, value) -> {
            if (key.startsWith("vnp_")
                    && !"vnp_SecureHash".equals(key)
                    && !"vnp_SecureHashType".equals(key)
                    && value != null) {
                signedParameters.put(key, value);
            }
        });

        String expectedHash = sign(signedParameters);
        byte[] expected = expectedHash.toLowerCase().getBytes(StandardCharsets.US_ASCII);
        byte[] received = receivedHash.toLowerCase().getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, received);
    }

    public boolean belongsToConfiguredMerchant(Map<String, String> callbackParameters) {
        return !terminalCode.isBlank()
                && terminalCode.equals(callbackParameters.get("vnp_TmnCode"));
    }

    private String sign(Map<String, String> parameters) {
        try {
            Mac mac = Mac.getInstance(SIGNATURE_ALGORITHM);
            mac.init(new SecretKeySpec(hashSecret.getBytes(StandardCharsets.UTF_8),
                    SIGNATURE_ALGORITHM));
            byte[] digest = mac.doFinal(encodeParameters(parameters)
                    .getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (java.security.InvalidKeyException | NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Unable to sign VNPay request", exception);
        }
    }

    private String encodeParameters(Map<String, String> parameters) {
        return parameters.entrySet().stream()
                .filter(entry -> !"vnp_SecureHash".equals(entry.getKey())
                        && !"vnp_SecureHashType".equals(entry.getKey()))
                .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .collect(Collectors.joining("&"));
    }

    private String encodeQueryParameters(Map<String, String> parameters) {
        return parameters.entrySet().stream()
                .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .collect(Collectors.joining("&"));
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
