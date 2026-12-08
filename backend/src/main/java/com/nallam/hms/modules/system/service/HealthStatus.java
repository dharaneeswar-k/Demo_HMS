package com.nallam.hms.modules.system.service;

import java.time.Instant;
import java.time.LocalDateTime;

/**
 * Result of the health check.
 *
 * @param status           UP when the API and the database both work, otherwise DOWN
 * @param serverTime       UTC time on the server
 * @param businessTimeZone the hospital's time zone (Asia/Kolkata)
 * @param hospitalTime     server time shown in the hospital's time zone
 */
public record HealthStatus(String status, String application, String version, Instant serverTime,
                           String businessTimeZone, LocalDateTime hospitalTime, Database database) {

    /**
     * @param schemaVersion latest Flyway migration applied (e.g. "1")
     * @param baseline      the {@code schema.baseline} row written by migration V1 (proves JPA can read the schema)
     */
    public record Database(String status, String product, String version, String schemaVersion, String baseline) {
    }
}
