package com.nallam.hms.modules.auth.repository;

import java.time.Instant;
import java.util.Optional;

import com.nallam.hms.modules.auth.domain.SessionEndReason;
import com.nallam.hms.modules.auth.domain.UserSession;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserSessionRepository extends JpaRepository<UserSession, Long> {

    Optional<UserSession> findByTokenHash(String tokenHash);

    /** Ends every open session of a user except one (e.g. after a password change). */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update UserSession s set s.endedAt = :now, s.endReason = :reason, s.updatedAt = :now,
                   s.version = s.version + 1
            where s.userId = :userId and s.endedAt is null and s.id <> :keepId""")
    int endOthers(@Param("userId") Long userId, @Param("keepId") Long keepId,
                  @Param("reason") SessionEndReason reason, @Param("now") Instant now);
}
