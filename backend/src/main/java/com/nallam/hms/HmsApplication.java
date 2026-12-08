package com.nallam.hms;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * Nallam Hospital HMS - REST API.
 *
 * <p>The server always works in UTC (lab spec section 31: "Server UTC, display IST"). Dates are shown in the
 * hospital's time zone ({@code hms.business-time-zone}) by the frontend.
 *
 * <p>The default in-memory user Spring Boot creates is switched off: users come from the database (Phase 1, login).
 */
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
public class HmsApplication {

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(HmsApplication.class, args);
    }
}
