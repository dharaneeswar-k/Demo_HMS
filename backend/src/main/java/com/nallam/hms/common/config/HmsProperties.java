package com.nallam.hms.common.config;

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
 */
@ConfigurationProperties(prefix = "hms")
public record HmsProperties(
        @DefaultValue("Nallam HMS") String name,
        @DefaultValue("Asia/Kolkata") ZoneId businessTimeZone,
        @DefaultValue Cors cors) {

    /** @param allowedOrigins exact origins, e.g. http://localhost:5173 */
    public record Cors(@DefaultValue("http://localhost:5173") List<String> allowedOrigins) {
    }
}
