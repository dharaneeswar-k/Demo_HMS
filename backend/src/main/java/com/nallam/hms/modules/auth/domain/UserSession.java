package com.nallam.hms.modules.auth.domain;

import java.time.Instant;

import com.nallam.hms.common.persistence.BaseEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** One signed-in session (table {@code user_sessions}). Only the token's SHA-256 hash is stored. */
@Entity
@Table(name = "user_sessions")
public class UserSession extends BaseEntity {

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "end_reason", length = 20)
    private SessionEndReason endReason;

    @Column(name = "client_ip", length = 45)
    private String clientIp;

    @Column(name = "user_agent", length = 255)
    private String userAgent;

    protected UserSession() {
    }

    public UserSession(String tokenHash, Long userId, Instant now, Instant expiresAt, String clientIp,
                       String userAgent) {
        this.tokenHash = tokenHash;
        this.userId = userId;
        this.startedAt = now;
        this.lastSeenAt = now;
        this.expiresAt = expiresAt;
        this.clientIp = clientIp;
        this.userAgent = userAgent == null || userAgent.length() <= 255 ? userAgent : userAgent.substring(0, 255);
    }

    public boolean isEnded() {
        return endedAt != null;
    }

    public void end(SessionEndReason reason, Instant now) {
        if (endedAt == null) {
            endedAt = now;
            endReason = reason;
        }
    }

    public void touch(Instant now) {
        lastSeenAt = now;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public Long getUserId() {
        return userId;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getLastSeenAt() {
        return lastSeenAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getEndedAt() {
        return endedAt;
    }

    public SessionEndReason getEndReason() {
        return endReason;
    }
}
