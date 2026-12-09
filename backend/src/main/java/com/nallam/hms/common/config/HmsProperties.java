package com.nallam.hms.common.config;

import java.time.Duration;
import java.time.ZoneId;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Application settings under {@code hms.*} (see application.yml).
 *
 * @param name             application name shown by the health check
 * @param businessTimeZone the hospital's time zone; the server stores UTC, screens show this zone
 * @param cors             browser origins allowed to call the API directly (the Vite dev server uses a proxy instead)
 * @param auth             sign-in rules (P1-01)
 * @param demoAccounts     prototype accounts created on an empty laptop database (local profile only)
 * @param bootstrap        first Super Admin on an empty server database
 */
@ConfigurationProperties(prefix = "hms")
public record HmsProperties(
        @DefaultValue("Nallam HMS") String name,
        @DefaultValue("Asia/Kolkata") ZoneId businessTimeZone,
        @DefaultValue Cors cors,
        @DefaultValue Auth auth,
        @DefaultValue DemoAccounts demoAccounts,
        @DefaultValue Bootstrap bootstrap) {

    /** @param allowedOrigins exact origins, e.g. http://localhost:5173 */
    public record Cors(@DefaultValue("http://localhost:5173") List<String> allowedOrigins) {
    }

    /**
     * Sign-in rules. Values are suggestions until the client confirms them (ARCHITECTURE.md open item O-05).
     *
     * @param idleTimeout       a session with no request for this long ends (shared counters, compliance review 3.4)
     * @param maxSessionLength  a session ends after this long however active it is (one shift)
     * @param maxFailedAttempts wrong passwords in a row before the account locks
     * @param lockDuration      how long a locked account stays locked
     * @param touchInterval     how often a session's last-seen time is written (fewer database writes)
     */
    public record Auth(
            @DefaultValue("PT15M") Duration idleTimeout,
            @DefaultValue("PT12H") Duration maxSessionLength,
            @DefaultValue("5") int maxFailedAttempts,
            @DefaultValue("PT15M") Duration lockDuration,
            @DefaultValue("PT1M") Duration touchInterval) {
    }

    /** @param enabled create the prototype's accounts when the users table is empty; never on a real server */
    public record DemoAccounts(@DefaultValue("false") boolean enabled, @DefaultValue("demo1234") String password) {
    }

    /**
     * @param adminUsername first Super Admin's username
     * @param adminPassword when set and no user exists yet, that Super Admin is created and must change the password
     *                      at first sign-in. Leave empty after the first start.
     */
    public record Bootstrap(@DefaultValue("superadmin") String adminUsername, @DefaultValue("") String adminPassword) {
    }
}
