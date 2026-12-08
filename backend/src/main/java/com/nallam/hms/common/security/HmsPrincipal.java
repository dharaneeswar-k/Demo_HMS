package com.nallam.hms.common.security;

/**
 * Contract for the signed-in user. The login task (Phase 1, Day 3) creates a principal that implements this, so the
 * audit columns ({@code created_by}, {@code updated_by}) and later the audit log know who acted.
 */
public interface HmsPrincipal {

    /** The {@code users.id} of the signed-in user. */
    Long userId();

    String username();
}
