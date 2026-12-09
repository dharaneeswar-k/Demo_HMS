package com.nallam.hms.modules.auth;

import static com.nallam.hms.support.TestAccounts.PASSWORD;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nallam.hms.common.exception.UnauthenticatedException;
import com.nallam.hms.modules.access.service.UserView;
import com.nallam.hms.modules.auth.service.AuthService;
import com.nallam.hms.support.IntegrationTest;
import com.nallam.hms.support.TestAccounts;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** P1-01: sign-in, wrong passwords, lockout, inactive accounts, how secrets are stored. */
@IntegrationTest
class LoginTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    TestAccounts accounts;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AuthService auth;

    @Autowired
    ObjectMapper json;

    private ResultActions login(String username, String password) throws Exception {
        return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("username", username, "password", password))));
    }

    @Test
    void correctPasswordGivesTokenAndProfile() throws Exception {
        UserView user = accounts.create("RECEPTION");
        login(user.username(), PASSWORD)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").isString())
                .andExpect(jsonPath("$.data.user.username").value(user.username()))
                .andExpect(jsonPath("$.data.user.roleCode").value("RECEPTION"))
                .andExpect(jsonPath("$.data.user.roleName").value("Reception"))
                .andExpect(jsonPath("$.data.user.permissions", hasItem("patient.register")))
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(false))
                .andExpect(jsonPath("$.data.user.idleTimeoutSeconds").value(900))
                .andExpect(jsonPath("$.data.user.sessionExpiresAt").isString())
                .andExpect(jsonPath("$.data.user.passwordHash").doesNotExist());
    }

    @Test
    void usernameIgnoresCaseAndSpaces() throws Exception {
        UserView user = accounts.create("LAB");
        login("  " + user.username().toUpperCase() + " ", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void wrongPasswordAndUnknownUserGetTheSameAnswer() throws Exception {
        UserView user = accounts.create("LAB");
        login(user.username(), "wrong-password1")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"))
                .andExpect(jsonPath("$.error.message").value("Wrong username or password."));
        login("nobody.here", "wrong-password1")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"))
                .andExpect(jsonPath("$.error.message").value("Wrong username or password."));
    }

    @Test
    void blankFieldsAreValidationErrors() throws Exception {
        login("", "")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.details[?(@.field=='username')].message").value("Enter your username"))
                .andExpect(jsonPath("$.error.details[?(@.field=='password')].message").value("Enter your password"));
    }

    @Test
    void fiveWrongPasswordsLockTheAccountUntilTheLockEnds() throws Exception {
        UserView user = accounts.create("PHARMACY_STAFF");
        for (int i = 1; i <= 4; i++) {
            login(user.username(), "wrong-password" + i).andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"));
        }
        login(user.username(), "wrong-password5")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_LOCKED"))
                .andExpect(jsonPath("$.error.message", startsWith("Too many wrong passwords. This account is locked until ")));
        // even the right password is refused while locked
        login(user.username(), PASSWORD).andExpect(jsonPath("$.error.code").value("ACCOUNT_LOCKED"));

        // 15 minutes later (moved back in the database) the right password works and the count starts again
        jdbc.update("UPDATE user_credentials SET locked_until = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE user_id = ?",
                user.id());
        login(user.username(), PASSWORD).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT failed_attempts FROM user_credentials WHERE user_id = ?",
                Integer.class, user.id())).isZero();
        assertThat(jdbc.queryForObject("SELECT locked_until FROM user_credentials WHERE user_id = ?",
                java.sql.Timestamp.class, user.id())).isNull();
    }

    @Test
    void aSuccessfulSignInResetsTheWrongPasswordCount() throws Exception {
        UserView user = accounts.create("NURSE");
        for (int i = 0; i < 4; i++) {
            login(user.username(), "wrong-password1");
        }
        login(user.username(), PASSWORD).andExpect(status().isOk());
        for (int i = 0; i < 4; i++) {
            login(user.username(), "wrong-password1").andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"));
        }
    }

    @Test
    void wrongPasswordsFromTwoCountersAtOnceAreAllCounted() throws Exception {
        UserView user = accounts.create("BILLING");
        ExecutorService pool = Executors.newFixedThreadPool(5);
        try {
            List<Callable<String>> tries = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                tries.add(() -> {
                    try {
                        auth.login(user.username(), "wrong-password1", "127.0.0.1", "test");
                        return "OK";
                    } catch (UnauthenticatedException e) {
                        return e.getCode();
                    }
                });
            }
            List<String> codes = new ArrayList<>();
            for (Future<String> f : pool.invokeAll(tries)) {
                codes.add(f.get());
            }
            assertThat(codes).containsOnlyOnce("ACCOUNT_LOCKED");
        } finally {
            pool.shutdown();
        }
        assertThatThrownBy(() -> auth.login(user.username(), PASSWORD, "127.0.0.1", "test"))
                .isInstanceOf(UnauthenticatedException.class).extracting("code").isEqualTo("ACCOUNT_LOCKED");
    }

    @Test
    void inactiveAccountIsRefusedOnlyAfterTheRightPassword() throws Exception {
        UserView user = accounts.create("MRD");
        jdbc.update("UPDATE users SET active = FALSE WHERE id = ?", user.id());
        login(user.username(), "wrong-password1").andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"));
        login(user.username(), PASSWORD)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_INACTIVE"));
    }

    @Test
    void passwordIsStoredAsBcryptAndTheTokenOnlyAsAHash() throws Exception {
        UserView user = accounts.create("STORE_INCHARGE");
        String hash = jdbc.queryForObject("SELECT password_hash FROM user_credentials WHERE user_id = ?", String.class,
                user.id());
        assertThat(hash).startsWith("$2a$12$").doesNotContain(PASSWORD);

        JsonNode body = json.readTree(login(user.username(), PASSWORD).andReturn().getResponse().getContentAsString());
        String token = body.at("/data/token").asText();
        assertThat(token).hasSizeGreaterThanOrEqualTo(43); // 256 random bits
        String stored = jdbc.queryForObject(
                "SELECT token_hash FROM user_sessions WHERE user_id = ? ORDER BY id DESC LIMIT 1", String.class, user.id());
        String expected = HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        assertThat(stored).isEqualTo(expected).isNotEqualTo(token);
    }
}
