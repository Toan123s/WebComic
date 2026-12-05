package com.comichub.service;

import org.springframework.core.ParameterizedTypeReference;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class VnPayGateway {

    private static final String SIGNATURE_ALGORITHM = "HmacSHA512";
    private static final String VNPAY_VERSION = "2.1.0";
    private static final DateTimeFormatter VNPAY_DATE_FORMAT =
            DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final String terminalCode;
    private final String hashSecret;
    private final String paymentUrl;
    private final String returnUrl;
    private final String queryUrl;
    private final String serverIpAddress;
    private final RestClient restClient;

    @Autowired
    public VnPayGateway(
            @Value("${app.vnpay.terminal-code:}") String terminalCode,
            @Value("${app.vnpay.hash-secret:}") String hashSecret,
            @Value("${app.vnpay.payment-url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}")
            String paymentUrl,
            @Value("${app.vnpay.return-url:}") String returnUrl,
            @Value("${app.vnpay.query-url:https://sandbox.vnpayment.vn/merchant_webapi/api/transaction}")
            String queryUrl,
            @Value("${app.vnpay.server-ip-addr:127.0.0.1}") String serverIpAddress) {
        this(terminalCode, hashSecret, paymentUrl, returnUrl, queryUrl, serverIpAddress,
                createRestClient());
    }

    VnPayGateway(
            String terminalCode,
            String hashSecret,
            String paymentUrl,
            String returnUrl,
            String queryUrl,
            String serverIpAddress,
            RestClient restClient) {
        this.terminalCode = terminalCode == null ? "" : terminalCode.trim();
        this.hashSecret = hashSecret == null ? "" : hashSecret.trim();
        this.paymentUrl = paymentUrl == null ? "" : paymentUrl.trim();
        this.returnUrl = returnUrl == null ? "" : returnUrl.trim();
        this.queryUrl = queryUrl == null ? "" : queryUrl.trim();
        this.serverIpAddress = serverIpAddress == null ? "" : serverIpAddress.trim();
        this.restClient = restClient;
    }

    public boolean isConfigured() {
        return !terminalCode.isBlank()
                && !hashSecret.isBlank()
                && !paymentUrl.isBlank()
                && !returnUrl.isBlank();
    }

    public boolean isQueryConfigured() {
        return !terminalCode.isBlank()
                && !hashSecret.isBlank()
                && !queryUrl.isBlank()
                && !serverIpAddress.isBlank();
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
        parameters.put("vnp_IpAddr", normalizeClientIp(clientIp));
        parameters.put("vnp_CreateDate", VNPAY_DATE_FORMAT.format(vietnamTime));
        parameters.put("vnp_ExpireDate", VNPAY_DATE_FORMAT.format(vietnamTime.plusMinutes(15)));

        String signature = sign(parameters);
        parameters.put("vnp_SecureHashType", SIGNATURE_ALGORITHM);
        parameters.put("vnp_SecureHash", signature);
        return paymentUrl + "?" + encodeQueryParameters(parameters);
    }

    private String normalizeClientIp(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) {
            return "127.0.0.1";
        }

        try {
            InetAddress address = InetAddress.getByName(clientIp);
            return address.isLoopbackAddress() ? "127.0.0.1" : clientIp;
        } catch (UnknownHostException exception) {
            throw new IllegalArgumentException("Client IP address is invalid", exception);
        }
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
                    && value != null
                    && !value.isEmpty()) {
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

    public QueryDrResult queryTransaction(
            String txnRef, LocalDateTime transactionDate, LocalDateTime now) {
        if (!isQueryConfigured()) {
            throw new IllegalStateException("VNPay query configuration is incomplete");
        }

        String requestId = UUID.randomUUID().toString().replace("-", "");
        String command = "querydr";
        String transactionDateValue = formatVnPayDate(transactionDate);
        String createDateValue = formatVnPayDate(now);
        String orderInfo = "ComicHub subscription " + txnRef;
        String ipAddress = normalizeClientIp(serverIpAddress);
        String hashInput = String.join("|",
                requestId,
                VNPAY_VERSION,
                command,
                terminalCode,
                txnRef,
                transactionDateValue,
                createDateValue,
                ipAddress,
                orderInfo);

        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("vnp_RequestId", requestId);
        requestBody.put("vnp_Version", VNPAY_VERSION);
        requestBody.put("vnp_Command", command);
        requestBody.put("vnp_TmnCode", terminalCode);
        requestBody.put("vnp_TxnRef", txnRef);
        requestBody.put("vnp_TransactionDate", transactionDateValue);
        requestBody.put("vnp_CreateDate", createDateValue);
        requestBody.put("vnp_IpAddr", ipAddress);
        requestBody.put("vnp_OrderInfo", orderInfo);
        requestBody.put("vnp_SecureHash", signRaw(hashInput));

        Map<String, Object> rawResponse = restClient.post()
                .uri(queryUrl)
                .contentType(MediaType.APPLICATION_JSON)
                .body(requestBody)
                .retrieve()
                .body(new ParameterizedTypeReference<>() { });
        if (rawResponse == null) {
            throw new IllegalStateException("VNPay query returned an empty response");
        }

        Map<String, String> response = rawResponse.entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        entry -> queryResponseValue(entry.getValue())));
        if (!hasValidQueryResponseSignature(response)) {
            List<String> signatureFields = List.of(
                    "vnp_ResponseId",
                    "vnp_Command",
                    "vnp_ResponseCode",
                    "vnp_Message",
                    "vnp_TmnCode",
                    "vnp_TxnRef",
                    "vnp_Amount",
                    "vnp_BankCode",
                    "vnp_PayDate",
                    "vnp_TransactionNo",
                    "vnp_TransactionType",
                    "vnp_TransactionStatus",
                    "vnp_OrderInfo");
            List<String> missingFields = signatureFields.stream()
                    .filter(field -> !response.containsKey(field))
                    .toList();
            List<String> responseFields = response.keySet().stream()
                    .filter(field -> field.startsWith("vnp_")
                            && !"vnp_SecureHash".equals(field))
                    .sorted()
                    .toList();
            String responseCode = response.get("vnp_ResponseCode");
            if (responseCode == null || !responseCode.matches("\\d{1,3}")) {
                responseCode = "non-numeric-or-missing";
            }
            throw new IllegalStateException(
                    "VNPay query response signature was invalid (responseCode="
                            + responseCode
                            + ", merchantMatches="
                            + terminalCode.equals(response.get("vnp_TmnCode"))
                            + ", secureHashPresent="
                            + (response.containsKey("vnp_SecureHash")
                                    && !response.get("vnp_SecureHash").isBlank())
                            + ", missingFields="
                            + missingFields
                            + ", responseFields="
                            + responseFields
                            + ")");
        }
        if (!"querydr".equals(response.get("vnp_Command"))) {
            throw new IllegalStateException("VNPay query response command did not match");
        }
        if (!terminalCode.equals(response.get("vnp_TmnCode"))) {
            throw new IllegalStateException("VNPay query response merchant did not match");
        }
        if (!txnRef.equals(response.get("vnp_TxnRef"))) {
            throw new IllegalStateException(
                    "VNPay query response transaction reference did not match");
        }

        return new QueryDrResult(
                response.get("vnp_TxnRef"),
                response.get("vnp_Amount"),
                normalizeVnPayCode(response.get("vnp_ResponseCode")),
                normalizeVnPayCode(response.get("vnp_TransactionStatus")),
                response.get("vnp_TransactionNo"),
                response.get("vnp_PayDate"),
                response.get("vnp_Message"));
    }

    private boolean hasValidQueryResponseSignature(Map<String, String> response) {
        String receivedHash = response.get("vnp_SecureHash");
        if (receivedHash == null || receivedHash.isBlank()) {
            return false;
        }

        String hashInput = String.join("|",
                queryField(response, "vnp_ResponseId"),
                queryField(response, "vnp_Command"),
                queryField(response, "vnp_ResponseCode"),
                queryField(response, "vnp_Message"),
                terminalCode,
                queryField(response, "vnp_TxnRef"),
                queryField(response, "vnp_Amount"),
                queryField(response, "vnp_BankCode"),
                queryField(response, "vnp_PayDate"),
                queryField(response, "vnp_TransactionNo"),
                queryField(response, "vnp_TransactionType"),
                queryField(response, "vnp_TransactionStatus"),
                queryField(response, "vnp_OrderInfo"),
                queryField(response, "vnp_PromotionCode"),
                queryField(response, "vnp_PromotionAmount"));
        byte[] expected = signRaw(hashInput).toLowerCase().getBytes(StandardCharsets.US_ASCII);
        byte[] received = receivedHash.toLowerCase().getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, received);
    }

    private String signRaw(String value) {
        try {
            Mac mac = Mac.getInstance(SIGNATURE_ALGORITHM);
            mac.init(new SecretKeySpec(hashSecret.getBytes(StandardCharsets.UTF_8),
                    SIGNATURE_ALGORITHM));
            return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.InvalidKeyException | NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Unable to sign VNPay request", exception);
        }
    }

    private String queryField(Map<String, String> fields, String key) {
        return fields.getOrDefault(key, "");
    }

    private String queryResponseValue(Object value) {
        if (value == null) {
            return "";
        }
        if (value instanceof Number number) {
            return new BigDecimal(number.toString()).stripTrailingZeros().toPlainString();
        }
        return value.toString();
    }

    private String normalizeVnPayCode(String value) {
        return value != null && value.matches("\\d")
                ? "0" + value
                : value;
    }

    private String formatVnPayDate(LocalDateTime value) {
        LocalDateTime vietnamTime = value.atZone(ZoneId.systemDefault())
                .withZoneSameInstant(VIETNAM_ZONE)
                .toLocalDateTime();
        return VNPAY_DATE_FORMAT.format(vietnamTime);
    }

    private static RestClient createRestClient() {
        org.springframework.http.client.SimpleClientHttpRequestFactory requestFactory =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(10));
        return RestClient.builder().requestFactory(requestFactory).build();
    }

    public record QueryDrResult(
            String txnRef,
            String amount,
            String responseCode,
            String transactionStatus,
            String transactionNo,
            String payDate,
            String message) {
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
