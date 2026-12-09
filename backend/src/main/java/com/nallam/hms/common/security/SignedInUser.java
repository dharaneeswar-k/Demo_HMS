package com.nallam.hms.common.security;

/**
 * The signed-in user for the current request. Created by the auth module's token check and read by the audit columns,
 * controllers ({@code @AuthenticationPrincipal SignedInUser me}) and later the audit log.
 *
 * @param sessionId the {@code user_sessions.id} this request belongs to
 */
public record SignedInUser(Long userId, String username, String fullName, String roleCode, Long sessionId)
        implements HmsPrincipal {
}
