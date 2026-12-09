package com.nallam.hms.modules.auth.repository;

import java.util.Optional;

import com.nallam.hms.modules.auth.domain.UserCredential;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserCredentialRepository extends JpaRepository<UserCredential, Long> {

    Optional<UserCredential> findByUserId(Long userId);

    /**
     * {@code SELECT ... FOR UPDATE}: two sign-in attempts for the same user at the same moment are counted one after
     * the other, so five quick wrong passwords from two counters still lock the account.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from UserCredential c where c.userId = :userId")
    Optional<UserCredential> lockByUserId(@Param("userId") Long userId);
}
