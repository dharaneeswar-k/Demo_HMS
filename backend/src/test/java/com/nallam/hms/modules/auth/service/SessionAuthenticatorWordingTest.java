package com.nallam.hms.modules.auth.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;

import org.junit.jupiter.api.Test;

class SessionAuthenticatorWordingTest {

    @Test
    void idleTimeIsDescribedInPlainWords() {
        assertThat(SessionAuthenticator.describe(Duration.ofMinutes(15))).isEqualTo("15 minutes");
        assertThat(SessionAuthenticator.describe(Duration.ofMinutes(1))).isEqualTo("1 minute");
        assertThat(SessionAuthenticator.describe(Duration.ofSeconds(40))).isEqualTo("40 seconds");
        assertThat(SessionAuthenticator.describe(Duration.ofSeconds(90))).isEqualTo("90 seconds");
    }
}
