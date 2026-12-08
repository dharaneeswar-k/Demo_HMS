package com.nallam.hms.common.config;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * One clock for the whole server. Services take the time from this bean (never from {@code LocalDateTime.now()}),
 * so tests can fix the time and every record uses server time, not the counter PC's clock
 * (compliance review section 5.2: "Time comes from the user's computer clock").
 */
@Configuration
public class TimeConfig {

    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }
}
