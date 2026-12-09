package com.nallam.hms.modules.auth.domain;

/** Why a session ended (column {@code user_sessions.end_reason}). */
public enum SessionEndReason {
    SIGNED_OUT, IDLE, EXPIRED, PASSWORD_CHANGED, USER_INACTIVE
}
