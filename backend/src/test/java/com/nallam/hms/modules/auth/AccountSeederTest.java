package com.nallam.hms.modules.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.File;
import java.time.ZoneId;
import java.util.Map;
import java.util.TreeMap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nallam.hms.common.config.HmsProperties;
import com.nallam.hms.modules.access.service.AccessService;
import com.nallam.hms.modules.access.service.NewUser;
import com.nallam.hms.modules.access.service.UserView;
import com.nallam.hms.modules.auth.service.AccountSeeder;
import com.nallam.hms.modules.auth.service.AuthService;

import org.junit.jupiter.api.Test;

class AccountSeederTest {

    private final AccessService access = mock(AccessService.class);
    private final AuthService auth = mock(AuthService.class);

    private static HmsProperties props(boolean demo, String bootstrapPassword) {
        return new HmsProperties("Nallam HMS", ZoneId.of("Asia/Kolkata"), new HmsProperties.Cors(java.util.List.of()),
                new HmsProperties.Auth(java.time.Duration.ofMinutes(15), java.time.Duration.ofHours(12), 5,
                        java.time.Duration.ofMinutes(15), java.time.Duration.ofMinutes(1)),
                new HmsProperties.DemoAccounts(demo, "demo1234"),
                new HmsProperties.Bootstrap("superadmin", bootstrapPassword));
    }

    private void createUserReturnsAnId() {
        when(access.createUser(any())).thenAnswer(inv -> {
            NewUser u = inv.getArgument(0);
            return new UserView(7L, u.username(), u.fullName(), null, null, u.roleCode(), u.roleCode(), 1L, true);
        });
    }

    @Test
    void doesNothingWhenUsersExist() throws Exception {
        when(access.anyUserExists()).thenReturn(true);
        new AccountSeeder(access, auth, props(true, "x")).run(null);
        verify(access, never()).createUser(any());
    }

    @Test
    void createsTheThirteenDemoAccountsOnALaptop() throws Exception {
        createUserReturnsAnId();
        new AccountSeeder(access, auth, props(true, "")).run(null);
        verify(access, times(13)).createUser(any());
        verify(auth, times(13)).createCredential(anyLong(), eq("demo1234"), eq(false));
    }

    @Test
    void createsOneSuperAdminWhoMustChangeThePasswordOnAServer() throws Exception {
        createUserReturnsAnId();
        new AccountSeeder(access, auth, props(false, "First-Start-1")).run(null);
        verify(access).createUser(eq(new NewUser("superadmin", "Super Admin", "System administrator", null,
                "SUPER_ADMIN")));
        verify(auth).createCredential(7L, "First-Start-1", true);
    }

    @Test
    void createsNothingWithoutABootstrapPassword() throws Exception {
        new AccountSeeder(access, auth, props(false, "")).run(null);
        verify(access, never()).createUser(any());
        verify(auth, never()).createCredential(anyLong(), anyString(), any(Boolean.class));
    }

    @Test
    void demoAccountsMatchThePrototypeUsers() throws Exception {
        Map<String, String> prototype = new TreeMap<>();
        for (JsonNode u : new ObjectMapper().readTree(new File("../data/users.json"))) {
            prototype.put(u.get("username").asText(), u.get("role").asText());
        }
        createUserReturnsAnId();
        new AccountSeeder(access, auth, props(true, "")).run(null);
        org.mockito.ArgumentCaptor<NewUser> created = org.mockito.ArgumentCaptor.forClass(NewUser.class);
        verify(access, times(13)).createUser(created.capture());
        Map<String, String> seeded = new TreeMap<>();
        created.getAllValues().forEach(u -> seeded.put(u.username(), u.roleCode()));
        assertThat(seeded).isEqualTo(prototype);
    }
}
