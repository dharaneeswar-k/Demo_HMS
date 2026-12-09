package com.nallam.hms.modules.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.nallam.hms.modules.auth.service.PasswordPolicy;

import org.junit.jupiter.api.Test;

class PasswordPolicyTest {

    private final PasswordPolicy policy = new PasswordPolicy();

    @Test
    void acceptsAGoodPassword() {
        assertThat(policy.problems("Counter2026", "reception")).isEmpty();
    }

    @Test
    void namesEachBrokenRule() {
        assertThat(policy.problems("abc1", "x")).containsExactly("use 8 to 64 characters");
        assertThat(policy.problems("abcdefgh", "x")).containsExactly("include at least one letter and one number");
        assertThat(policy.problems("12345678", "x")).containsExactly("include at least one letter and one number");
        assertThat(policy.problems("Reception1", "reception")).containsExactly("do not include your username");
        assertThat(policy.problems("a1".repeat(33), "x")).containsExactly("use 8 to 64 characters");
        assertThat(policy.problems(null, "x")).hasSize(2);
    }
}
