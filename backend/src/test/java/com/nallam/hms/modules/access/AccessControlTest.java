package com.nallam.hms.modules.access;

import static com.nallam.hms.support.TestAccounts.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.File;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nallam.hms.support.IntegrationTest;
import com.nallam.hms.support.TestAccounts;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

/** P1-02: the roles and permission codes match the prototype, and the server checks them for every role. */
@IntegrationTest
class AccessControlTest {

    /** The prototype's role file, read from the repository root (tests run in backend/). */
    static final File PROTOTYPE_ROLES = new File("../data/roles.json");

    @Autowired
    MockMvc mvc;

    @Autowired
    TestAccounts accounts;

    @Autowired
    ObjectMapper json;

    @ParameterizedTest(name = "{0} may not open the access matrix (403)")
    @ValueSource(strings = {"ADMIN", "RECEPTION", "PHARMACY_STAFF", "STORE_INCHARGE", "LAB", "MRD", "SERVICE_COUNTER",
            "DOCTOR", "NURSE", "BILLING"})
    void rolesWithoutUsersManageGet403(String role) throws Exception {
        String token = accounts.tokenFor(role);
        mvc.perform(get("/api/v1/access/roles").header("Authorization", bearer(token)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.error.message").value("You are not allowed to do this."));
        mvc.perform(get("/api/v1/access/permissions").header("Authorization", bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    void superAdminMayOpenTheAccessMatrix() throws Exception {
        String token = accounts.tokenFor("SUPER_ADMIN");
        mvc.perform(get("/api/v1/access/roles").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(11))
                .andExpect(jsonPath("$.data[0].code").value("SUPER_ADMIN"))
                .andExpect(jsonPath("$.data[0].activeUsers").isNumber());
        mvc.perform(get("/api/v1/access/permissions").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(114))
                .andExpect(jsonPath("$.data[?(@.code=='users.manage')].roles[0]").value("SUPER_ADMIN"));
    }

    @Test
    void notSignedInIs401NotForbidden() throws Exception {
        mvc.perform(get("/api/v1/access/roles")).andExpect(status().isUnauthorized());
    }

    @Test
    void everyRoleHasExactlyThePrototypePermissions() throws Exception {
        assertThat(PROTOTYPE_ROLES).as("prototype data/roles.json").exists();
        Map<String, Set<String>> expected = new HashMap<>();
        for (JsonNode role : json.readTree(PROTOTYPE_ROLES)) {
            Set<String> perms = new TreeSet<>();
            role.get("permissions").forEach(p -> perms.add(p.asText()));
            expected.put(role.get("id").asText(), perms);
        }
        String token = accounts.tokenFor("SUPER_ADMIN");
        JsonNode body = json.readTree(mvc.perform(get("/api/v1/access/roles").header("Authorization", bearer(token)))
                .andReturn().getResponse().getContentAsString());
        Map<String, Set<String>> actual = new HashMap<>();
        for (JsonNode role : body.get("data")) {
            Set<String> perms = new TreeSet<>();
            role.get("permissions").forEach(p -> perms.add(p.asText()));
            actual.put(role.get("code").asText(), perms);
        }
        assertThat(actual).isEqualTo(expected);
    }

    @Test
    void signedInUserGetsTheirRolesPermissionsAsAuthorities() throws Exception {
        String token = accounts.tokenFor("PHARMACY_STAFF");
        JsonNode me = json.readTree(mvc.perform(get("/api/v1/auth/me").header("Authorization", bearer(token)))
                .andReturn().getResponse().getContentAsString());
        List<String> perms = json.convertValue(me.at("/data/permissions"), json.getTypeFactory()
                .constructCollectionType(List.class, String.class));
        assertThat(perms).contains("pharmacy.bill", "stockcount.do").doesNotContain("users.manage", "op.consult");
    }
}
