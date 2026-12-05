package com.comichub.repository;

import com.comichub.entity.PaymentOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PaymentOrderRepository extends JpaRepository<PaymentOrder, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select paymentOrder from PaymentOrder paymentOrder "
            + "where paymentOrder.txnRef = :txnRef")
    Optional<PaymentOrder> findByTxnRefForUpdate(@Param("txnRef") String txnRef);

    Optional<PaymentOrder> findByTxnRefAndUser_Username(
            String txnRef, String username);

    List<PaymentOrder> findTop20ByUser_UsernameOrderByCreatedAtDesc(String username);
}
