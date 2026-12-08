package com.nallam.hms.common.persistence;

import java.time.Clock;
import java.util.Optional;

import com.nallam.hms.common.security.HmsPrincipal;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.auditing.DateTimeProvider;
import org.springframework.data.domain.AuditorAware;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Fills {@link BaseEntity}'s created / updated columns from the server clock and the signed-in user. */
@Configuration
@EnableJpaAuditing(auditorAwareRef = "currentUserId", dateTimeProviderRef = "auditClock")
public class JpaAuditingConfig {

    /** The signed-in user's id; empty for system jobs and before login exists (stored as NULL). */
    @Bean
    public AuditorAware<Long> currentUserId() {
        return () -> {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof HmsPrincipal p) {
                return Optional.ofNullable(p.userId());
            }
            return Optional.empty();
        };
    }

    @Bean
    public DateTimeProvider auditClock(Clock clock) {
        return () -> Optional.of(clock.instant());
    }
}
