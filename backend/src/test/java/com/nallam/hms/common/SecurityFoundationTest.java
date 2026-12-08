package com.nallam.hms.common;

import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;

import com.nallam.hms.support.IntegrationTest;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

@IntegrationTest
class SecurityFoundationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    PasswordEncoder passwordEncoder;

    @Test
    void protectedApiWithoutSignInIs401InTheCommonFormat() throws Exception {
        mvc.perform(get("/api/v1/test-probe/signed-in"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.error.message").value("Please sign in."))
                .andExpect(jsonPath("$.error.path").value("/api/v1/test-probe/signed-in"))
                .andExpect(jsonPath("$.error.requestId").isString());
    }

    @Test
    void anyUnknownApiAlsoNeedsSignIn() throws Exception {
        mvc.perform(get("/api/v1/patients"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void noServerSessionCookieIsCreated() throws Exception {
        mvc.perform(get("/api/v1/health"))
                .andExpect(header().doesNotExist("Set-Cookie"));
    }

    @Test
    void securityHeadersAreSet() throws Exception {
        mvc.perform(get("/api/v1/health"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"));
    }

    @Test
    void callerRequestIdIsKeptWhenSafe() throws Exception {
        mvc.perform(get("/api/v1/health").header("X-Request-Id", "counter-3-abc12345"))
                .andExpect(header().string("X-Request-Id", "counter-3-abc12345"));
    }

    @Test
    void unsafeRequestIdIsReplaced() throws Exception {
        mvc.perform(get("/api/v1/health").header("X-Request-Id", "<script>"))
                .andExpect(header().string("X-Request-Id", matchesPattern("[0-9a-f-]{36}")));
    }

    @Test
    void corsAllowsTheFrontendDevServer() throws Exception {
        mvc.perform(options("/api/v1/health")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
    }

    @Test
    void corsRefusesOtherSites() throws Exception {
        mvc.perform(options("/api/v1/health")
                        .header("Origin", "https://evil.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
    }

    @Test
    void passwordsAreHashedWithBcrypt() {
        String hash = passwordEncoder.encode("demo123");
        assertThat(hash).startsWith("$2a$12$").doesNotContain("demo123");
        assertThat(passwordEncoder.matches("demo123", hash)).isTrue();
        assertThat(passwordEncoder.matches("wrong", hash)).isFalse();
    }
}
