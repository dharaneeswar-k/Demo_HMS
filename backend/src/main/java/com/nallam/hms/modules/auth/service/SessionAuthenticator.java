package com.nallam.hms.modules.auth.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import com.nallam.hms.common.api.ErrorCodes;
import com.nallam.hms.common.config.HmsProperties;
import com.nallam.hms.common.security.SignedInUser;
import com.nallam.hms.common.security.TokenAuthenticator;
import com.nallam.hms.modules.access.service.AccessService;
import com.nallam.hms.modules.access.service.UserView;
import com.nallam.hms.modules.auth.domain.SessionEndReason;
import com.nallam.hms.modules.auth.domain.UserCredential;
import com.nallam.hms.modules.auth.domain.UserSession;
import com.nallam.hms.modules.auth.repository.UserCredentialRepository;
import com.nallam.hms.modules.auth.repository.UserSessionRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Checks the token on every request (called by {@code BearerTokenFilter}). The session table is the truth: a signed-out,
 * idle or expired session is refused even if the browser still holds the token. Permissions are read fresh on every
 * request, so a role change applies at once.
 */
@Service
public class SessionAuthenticator implements TokenAuthenticator {

    private static final String SIGN_IN_AGAIN = "Your session has ended. Please sign in again.";

    private final UserSessionRepository sessions;
    private final UserCredentialRepository credentials;
    private final AccessService access;
    private final AuthService auth;
    private final HmsProperties props;
    private final Clock clock;

    public SessionAuthenticator(UserSessionRepository sessions, UserCredentialRepository credentials,
                                AccessService access, AuthService auth, HmsProperties props, Clock clock) {
        this.sessions = sessions;
        this.credentials = credentials;
        this.access = access;
        this.auth = auth;
        this.props = props;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Outcome authenticate(String token) {
        Instant now = clock.instant();
        UserSession session = sessions.findByTokenHash(SessionTokens.hash(token)).orElse(null);
        if (session == null || session.isEnded()) {
            return Outcome.refused(ErrorCodes.SESSION_EXPIRED, SIGN_IN_AGAIN);
        }
        Duration idle = props.auth().idleTimeout();
        if (!now.isBefore(session.getExpiresAt())) {
            session.end(SessionEndReason.EXPIRED, now);
            return Outcome.refused(ErrorCodes.SESSION_EXPIRED,
                    "Your session reached its maximum length. Please sign in again.");
        }
        if (Duration.between(session.getLastSeenAt(), now).compareTo(idle) >= 0) {
            session.end(SessionEndReason.IDLE, now);
            return Outcome.refused(ErrorCodes.SESSION_EXPIRED,
                    "You were signed out after " + describe(idle) + " without activity. Please sign in again.");
        }
        UserView user = access.findUser(session.getUserId()).orElse(null);
        UserCredential cred = credentials.findByUserId(session.getUserId()).orElse(null);
        if (user == null || cred == null || !user.active()) {
            session.end(SessionEndReason.USER_INACTIVE, now);
            return Outcome.refused(ErrorCodes.ACCOUNT_INACTIVE,
                    "This account is inactive. Contact the hospital administrator.");
        }
        if (Duration.between(session.getLastSeenAt(), now).compareTo(props.auth().touchInterval()) >= 0) {
            session.touch(now);
        }
        SignedInUser me = new SignedInUser(user.id(), user.username(), user.fullName(), user.roleCode(),
                session.getId());
        return Outcome.success(me, auth.permissionsFor(user, cred));
    }

    /** "15 minutes", "1 minute", "40 seconds". */
    static String describe(Duration d) {
        long minutes = d.toMinutes();
        if (minutes >= 1 && d.toSecondsPart() == 0) {
            return minutes + (minutes == 1 ? " minute" : " minutes");
        }
        long seconds = d.toSeconds();
        return seconds + (seconds == 1 ? " second" : " seconds");
    }
}
