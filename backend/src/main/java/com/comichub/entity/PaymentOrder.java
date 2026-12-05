package com.comichub.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "payment_orders")
@Getter
@Setter
@NoArgsConstructor
public class PaymentOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "txn_ref", nullable = false, unique = true, length = 64,
            columnDefinition = "VARCHAR(64)")
    private String txnRef;

    @Column(name = "plan_code", nullable = false, length = 20,
            columnDefinition = "VARCHAR(20)")
    private String planCode;

    @Column(name = "amount_vnd", nullable = false)
    private Long amountVnd;

    @Column(name = "duration_months", nullable = false)
    private int durationMonths;

    @Column(nullable = false, length = 20, columnDefinition = "VARCHAR(20)")
    private String status;

    @Column(name = "gateway_transaction_no", length = 100,
            columnDefinition = "VARCHAR(100)")
    private String gatewayTransactionNo;

    @Column(name = "response_code", length = 10, columnDefinition = "VARCHAR(10)")
    private String responseCode;

    @Column(name = "transaction_status", length = 10,
            columnDefinition = "VARCHAR(10)")
    private String transactionStatus;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;
}
