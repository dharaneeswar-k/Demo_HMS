package com.nallam.hms.modules.auth.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import com.nallam.hms.common.api.ErrorCodes;
import com.nallam.hms.common.exception.BusinessRuleException;

import org.springframework.stereotype.Component;

/**
 * Password rules for new passwords: 8-64 characters, at least one letter and one number, and not the username.
 * Suggested values until the client confirms them (ARCHITECTURE.md open item O-05). The same rules are repeated in
 * the frontend (src/shared/validation/validators.js {@code password}).
 */
@Component
public class PasswordPolicy {

    public static final int MIN_LENGTH = 8;
    public static final int MAX_LENGTH = 64;

    /** Returns the broken rules in plain words; empty when the password is acceptable. */
    public List<String> problems(String password, String username) {
        List<String> problems = new ArrayList<>();
        String p = password == null ? "" : password;
        if (p.length() < MIN_LENGTH || p.length() > MAX_LENGTH) {
            problems.add("use " + MIN_LENGTH + " to " + MAX_LENGTH + " characters");
        }
        if (p.chars().noneMatch(Character::isLetter) || p.chars().noneMatch(Character::isDigit)) {
            problems.add("include at least one letter and one number");
        }
        if (username != null && !username.isBlank()
                && p.toLowerCase(Locale.ROOT).contains(username.toLowerCase(Locale.ROOT))) {
            problems.add("do not include your username");
        }
        return problems;
    }

    public void check(String password, String username) {
        List<String> problems = problems(password, username);
        if (!problems.isEmpty()) {
            throw new BusinessRuleException(ErrorCodes.PASSWORD_RULES, "New password: " + String.join("; ", problems) + ".");
        }
    }
}
