package com.comichub.repository;

import com.comichub.entity.AccountActionToken;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface AccountActionTokenRepository extends JpaRepository<AccountActionToken, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select token from AccountActionToken token join fetch token.user "
            + "where token.tokenHash = :tokenHash")
    Optional<AccountActionToken> findByHashForUpdate(@Param("tokenHash") String tokenHash);

    @Modifying
    @Query("update AccountActionToken token set token.consumedAt = :now "
            + "where token.user.id = :userId and token.tokenType = :tokenType "
            + "and token.consumedAt is null")
    int consumeActiveByUserAndType(
            @Param("userId") Long userId,
            @Param("tokenType") String tokenType,
            @Param("now") LocalDateTime now);
}
