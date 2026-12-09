package com.nallam.hms.common.security;

import java.util.Set;

/**
 * Checks the bearer token on a request. Implemented by the auth module (so this package never depends on a module).
 */
public interface TokenAuthenticator {

    Outcome authenticate(String token);

    /** Either a signed-in user with their permission codes, or the reason the token was refused. */
    record Outcome(SignedInUser user, Set<String> permissions, String errorCode, String errorMessage) {

        public static Outcome success(SignedInUser user, Set<String> permissions) {
            return new Outcome(user, Set.copyOf(permissions), null, null);
        }

        public static Outcome refused(String errorCode, String errorMessage) {
            return new Outcome(null, Set.of(), errorCode, errorMessage);
        }

        public boolean ok() {
            return user != null;
        }
    }
}
