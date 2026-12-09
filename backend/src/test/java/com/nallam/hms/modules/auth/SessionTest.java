package com.nallam.hms.modules.auth;

import static com.nallam.hms.support.TestAccounts.PASSWORD;
import static com.nallam.hms.support.TestAccounts.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.util.Map;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nallam.hms.modules.access.service.UserView;
import com.nallam.hms.support.IntegrationTest;
import com.nallam.hms.support.TestAccounts;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** P1-01: what a session token allows, and every way a session ends. */
@IntegrationTest
class SessionTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    TestAccounts accounts;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ObjectMapper json;

    private ResultActions me(String token) throws Exception {
        return mvc.perform(get("/api/v1/auth/me").header("Authorization", bearer(token)));
    }

    private long latestSessionId(Long userId) {
        return jdbc.queryForObject("SELECT MAX(id) FROM user_sessions WHERE user_id = ?", Long.class, userId);
    }

    private String endReason(long sessionId) {
        return jdbc.queryForObject("SELECT end_reason FROM user_sessions WHERE id = ?", String.class, sessionId);
    }

    @Test
    void tokenSignsTheRequestIn() throws Exception {
        UserView user = accounts.create("DOCTOR");
        me(accounts.signIn(user.username()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(user.id()))
                .andExpect(jsonPath("$.data.roleCode").value("DOCTOR"))
                .andExpect(jsonPath("$.data.permissions", hasItem("op.consult")));
    }

    @Test
    void noTokenOrAnUnknownTokenIs401() throws Exception {
        mvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
        me("not-a-real-token")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("SESSION_EXPIRED"))
                .andExpect(jsonPath("$.error.message").value("Your session has ended. Please sign in again."));
    }

    @Test
    void signOutEndsTheSessionOnTheServer() throws Exception {
        UserView user = accounts.create("NURSE");
        String token = accounts.signIn(user.username());
        long session = latestSessionId(user.id());
        mvc.perform(post("/api/v1/auth/logout").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.signedOut").value(true));
        me(token).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error.code").value("SESSION_EXPIRED"));
        assertThat(endReason(session)).isEqualTo("SIGNED_OUT");
    }

    @Test
    void fifteenMinutesWithoutActivitySignsOut() throws Exception {
        UserView user = accounts.create("RECEPTION");
        String token = accounts.signIn(user.username());
        long session = latestSessionId(user.id());
        jdbc.update("UPDATE user_sessions SET last_seen_at = UTC_TIMESTAMP(3) - INTERVAL 15 MINUTE WHERE id = ?", session);
        me(token)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("SESSION_EXPIRED"))
                .andExpect(jsonPath("$.error.message")
                        .value("You were signed out after 15 minutes without activity. Please sign in again."));
        assertThat(endReason(session)).isEqualTo("IDLE");
        me(token).andExpect(status().isUnauthorized()); // stays ended
    }

    @Test
    void activityKeepsTheSessionAlive() throws Exception {
        UserView user = accounts.create("RECEPTION");
        String token = accounts.signIn(user.username());
        long session = latestSessionId(user.id());
        jdbc.update("UPDATE user_sessions SET last_seen_at = UTC_TIMESTAMP(3) - INTERVAL 14 MINUTE WHERE id = ?", session);
        me(token).andExpect(status().isOk());
        Timestamp lastSeen = jdbc.queryForObject("SELECT last_seen_at FROM user_sessions WHERE id = ?",
                Timestamp.class, session);
        Timestamp dbNow = jdbc.queryForObject("SELECT UTC_TIMESTAMP(3)", Timestamp.class);
        assertThat(dbNow.getTime() - lastSeen.getTime()).isLessThan(60_000); // moved forward to now
    }

    @Test
    void sessionEndsAtItsMaximumLength() throws Exception {
        UserView user = accounts.create("LAB");
        String token = accounts.signIn(user.username());
        long session = latestSessionId(user.id());
        jdbc.update("UPDATE user_sessions SET expires_at = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE id = ?", session);
        me(token).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error.code").value("SESSION_EXPIRED"));
        assertThat(endReason(session)).isEqualTo("EXPIRED");
    }

    @Test
    void deactivatingAUserEndsTheirSession() throws Exception {
        UserView user = accounts.create("SERVICE_COUNTER");
        String token = accounts.signIn(user.username());
        jdbc.update("UPDATE users SET active = FALSE WHERE id = ?", user.id());
        me(token).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error.code").value("ACCOUNT_INACTIVE"));
        assertThat(endReason(latestSessionId(user.id()))).isEqualTo("USER_INACTIVE");
    }

    private ResultActions changePassword(String token, String current, String next) throws Exception {
        return mvc.perform(post("/api/v1/auth/change-password").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("currentPassword", current, "newPassword", next))));
    }

    @Test
    void changePasswordChecksTheOldOneAndTheRules() throws Exception {
        UserView user = accounts.create("PHARMACY_STAFF");
        String token = accounts.signIn(user.username());
        changePassword(token, "wrong-password1", "NewPass2026")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PASSWORD_WRONG"));
        changePassword(token, PASSWORD, "short1")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PASSWORD_RULES"))
                .andExpect(jsonPath("$.error.message").value("New password: use 8 to 64 characters."));
        changePassword(token, PASSWORD, "onlyletters")
                .andExpect(jsonPath("$.error.message").value("New password: include at least one letter and one number."));
        changePassword(token, PASSWORD, user.username() + "99")
                .andExpect(jsonPath("$.error.message").value("New password: do not include your username."));
        changePassword(token, PASSWORD, PASSWORD)
                .andExpect(jsonPath("$.error.message")
                        .value("New password: choose a password different from the current one."));
        changePassword(token, "", "")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void changingThePasswordEndsOtherSessionsButKeepsThisOne() throws Exception {
        UserView user = accounts.create("BILLING");
        String otherCounter = accounts.signIn(user.username());
        String thisCounter = accounts.signIn(user.username());
        changePassword(thisCounter, PASSWORD, "NewPass2026").andExpect(status().isOk());
        me(thisCounter).andExpect(status().isOk());
        me(otherCounter).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("username", user.username(), "password", PASSWORD))))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("username", user.username(), "password", "NewPass2026"))))
                .andExpect(status().isOk());
    }

    @Test
    void aNewPasswordMustBeSetBeforeAnythingElse() throws Exception {
        UserView user = accounts.create("SUPER_ADMIN", true);
        String token = accounts.signIn(user.username());
        me(token).andExpect(jsonPath("$.data.mustChangePassword").value(true))
                .andExpect(jsonPath("$.data.permissions", empty()));
        mvc.perform(get("/api/v1/access/roles").header("Authorization", bearer(token)))
                .andExpect(status().isForbidden());
        changePassword(token, PASSWORD, "FirstPass2026")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword").value(false))
                .andExpect(jsonPath("$.data.permissions", hasItem("users.manage")));
        mvc.perform(get("/api/v1/access/roles").header("Authorization", bearer(token)))
                .andExpect(status().isOk());
    }
}
