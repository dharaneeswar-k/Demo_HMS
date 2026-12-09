package com.nallam.hms.support;

import java.util.concurrent.atomic.AtomicInteger;

import com.nallam.hms.modules.access.service.AccessService;
import com.nallam.hms.modules.access.service.NewUser;
import com.nallam.hms.modules.access.service.UserView;
import com.nallam.hms.modules.auth.service.AuthService;

import org.springframework.boot.test.context.TestComponent;

/** Creates test accounts and signs them in. Every account has the password {@link #PASSWORD}. */
@TestComponent
public class TestAccounts {

    public static final String PASSWORD = "Test1234pw";

    private static final AtomicInteger SEQ = new AtomicInteger();

    private final AccessService access;
    private final AuthService auth;

    public TestAccounts(AccessService access, AuthService auth) {
        this.access = access;
        this.auth = auth;
    }

    /** A brand-new account (use for tests that lock, deactivate or change the password). */
    public UserView create(String roleCode) {
        return create(roleCode, false);
    }

    public UserView create(String roleCode, boolean mustChangePassword) {
        String username = "u" + SEQ.incrementAndGet() + "." + Long.toString(System.nanoTime() % 100000, 36);
        UserView user = access.createUser(new NewUser(username, "Test " + username, null, null, roleCode));
        auth.createCredential(user.id(), PASSWORD, mustChangePassword);
        return user;
    }

    /** One shared account per role, created on first use. */
    public UserView forRole(String roleCode) {
        String username = "t." + roleCode.toLowerCase(java.util.Locale.ROOT);
        return access.findUserByUsername(username).orElseGet(() -> {
            UserView user = access.createUser(new NewUser(username, "Test " + roleCode, null, null, roleCode));
            auth.createCredential(user.id(), PASSWORD, false);
            return user;
        });
    }

    /** Signs in a fresh session and returns its bearer token. */
    public String tokenFor(String roleCode) {
        return signIn(forRole(roleCode).username());
    }

    public String signIn(String username) {
        return auth.login(username, PASSWORD, "127.0.0.1", "test").token();
    }

    public static String bearer(String token) {
        return "Bearer " + token;
    }
}
