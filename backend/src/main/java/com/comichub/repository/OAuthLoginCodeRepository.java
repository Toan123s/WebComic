package com.comichub.repository;

import com.comichub.entity.OAuthLoginCode;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface OAuthLoginCodeRepository extends JpaRepository<OAuthLoginCode, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select loginCode from OAuthLoginCode loginCode join fetch loginCode.user "
            + "where loginCode.codeHash = :codeHash")
    Optional<OAuthLoginCode> findByHashForUpdate(@Param("codeHash") String codeHash);
}
