package com.nallam.hms.common.api;

/**
 * Error codes shared by every module. Business rules add their own codes (for example the lab spec's {@code LR-3})
 * through {@link com.nallam.hms.common.exception.BusinessRuleException}.
 */
public final class ErrorCodes {

    public static final String VALIDATION_FAILED = "VALIDATION_FAILED";
    public static final String MALFORMED_REQUEST = "MALFORMED_REQUEST";
    public static final String UNAUTHENTICATED = "UNAUTHENTICATED";
    public static final String FORBIDDEN = "FORBIDDEN";
    public static final String NOT_FOUND = "NOT_FOUND";
    public static final String METHOD_NOT_ALLOWED = "METHOD_NOT_ALLOWED";
    public static final String UNSUPPORTED_MEDIA_TYPE = "UNSUPPORTED_MEDIA_TYPE";
    public static final String STALE_DATA = "STALE_DATA";
    public static final String INTERNAL_ERROR = "INTERNAL_ERROR";

    // Sign-in (P1-01). All are HTTP 401 except the password rules (409).
    public static final String LOGIN_FAILED = "LOGIN_FAILED";
    public static final String ACCOUNT_LOCKED = "ACCOUNT_LOCKED";
    public static final String ACCOUNT_INACTIVE = "ACCOUNT_INACTIVE";
    public static final String SESSION_EXPIRED = "SESSION_EXPIRED";
    public static final String PASSWORD_RULES = "PASSWORD_RULES";
    public static final String PASSWORD_WRONG = "PASSWORD_WRONG";

    private ErrorCodes() {
    }
}
