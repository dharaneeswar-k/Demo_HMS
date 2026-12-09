package com.nallam.hms.modules.auth.service;

import java.time.Instant;
import java.util.List;

/**
 * What the screens need about the signed-in user and their session.
 *
 * @param permissions        sorted permission codes; empty while {@code mustChangePassword} is true
 * @param idleTimeoutSeconds the screen signs out after this long without activity (the server enforces it too)
 */
public record SignedInProfile(Long id, String username, String fullName, String designation, String roleCode,
                              String roleName, List<String> permissions, boolean mustChangePassword,
                              Instant sessionExpiresAt, long idleTimeoutSeconds) {
}
