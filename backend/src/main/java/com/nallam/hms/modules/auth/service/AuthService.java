package com.nallam.hms.modules.auth.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import com.nallam.hms.common.api.ErrorCodes;
import com.nallam.hms.common.config.HmsProperties;
import com.nallam.hms.common.exception.BusinessRuleException;
import com.nallam.hms.common.exception.UnauthenticatedException;
import com.nallam.hms.common.security.SignedInUser;
import com.nallam.hms.modules.access.service.AccessService;
import com.nallam.hms.modules.access.service.UserView;
import com.nallam.hms.modules.auth.domain.SessionEndReason;
import com.nallam.hms.modules.auth.domain.UserCredential;
import com.nallam.hms.modules.auth.domain.UserSession;
import com.nallam.hms.modules.auth.repository.UserCredentialRepository;
import com.nallam.hms.modules.auth.repository.UserSessionRepository;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sign-in, sign-out and password change (P1-01).
 *
 * <ul>
 *   <li>Wrong username and wrong password give the same message, and an unknown username still costs one BCrypt check,
 *       so the screen does not reveal which usernames exist.</li>
 *   <li>{@code hms.auth.max-failed-attempts} wrong passwords in a row lock the account for
 *       {@code hms.auth.lock-duration}.</li>
 *   <li>A session ends on sign-out, after {@code hms.auth.idle-timeout} without a request, or at
 *       {@code hms.auth.max-session-length} (see {@link SessionAuthenticator}).</li>
 * </ul>
 */
@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final String WRONG_LOGIN = "Wrong username or password.";
    private static final DateTimeFormatter LOCK_TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    private final AccessService access;
    private final UserCredentialRepository credentials;
    private final UserSessionRepository sessions;
    private final PasswordEncoder encoder;
    private final PasswordPolicy policy;
    private final HmsProperties props;
    private final Clock clock;
    private final String dummyHash;

    public AuthService(AccessService access, UserCredentialRepository credentials, UserSessionRepository sessions,
                       PasswordEncoder encoder, PasswordPolicy policy, HmsProperties props, Clock clock) {
        this.access = access;
        this.credentials = credentials;
        this.sessions = sessions;
        this.encoder = encoder;
        this.policy = policy;
        this.props = props;
        this.clock = clock;
        this.dummyHash = encoder.encode("not-a-real-password-0");
    }

    /**
     * Checks the password and opens a session. Failed attempts are saved even though an exception is thrown
     * ({@code noRollbackFor}), otherwise the lockout counter would never grow.
     */
    @Transactional(noRollbackFor = UnauthenticatedException.class)
    public LoginResult login(String username, String password, String clientIp, String userAgent) {
        Instant now = clock.instant();
        UserView user = access.findUserByUsername(username).orElse(null);
        UserCredential cred = user == null ? null : credentials.lockByUserId(user.id()).orElse(null);
        if (user == null || cred == null) {
            encoder.matches(password == null ? "" : password, dummyHash); // same time as a real check
            log.info("Sign-in refused: unknown username");
            throw new UnauthenticatedException(ErrorCodes.LOGIN_FAILED, WRONG_LOGIN);
        }
        if (cred.isLocked(now)) {
            throw locked(cred.getLockedUntil());
        }
        if (!encoder.matches(password == null ? "" : password, cred.getPasswordHash())) {
            boolean lockedNow = cred.recordFailure(now, props.auth().maxFailedAttempts(), props.auth().lockDuration());
            credentials.save(cred);
            log.info("Sign-in refused: wrong password for user {}{}", user.id(), lockedNow ? " - account locked" : "");
            if (lockedNow) {
                throw locked(cred.getLockedUntil());
            }
            throw new UnauthenticatedException(ErrorCodes.LOGIN_FAILED, WRONG_LOGIN);
        }
        if (!user.active()) {
            throw new UnauthenticatedException(ErrorCodes.ACCOUNT_INACTIVE,
                    "This account is inactive. Contact the hospital administrator.");
        }
        cred.recordSuccess(now);
        credentials.save(cred);
        String token = SessionTokens.newToken();
        UserSession session = sessions.save(new UserSession(SessionTokens.hash(token), user.id(), now,
                now.plus(props.auth().maxSessionLength()), clientIp, userAgent));
        log.info("User {} signed in (session {})", user.id(), session.getId());
        return new LoginResult(token, profile(user, cred, session));
    }

    @Transactional
    public void logout(SignedInUser me) {
        sessions.findById(me.sessionId()).ifPresent(s -> s.end(SessionEndReason.SIGNED_OUT, clock.instant()));
        log.info("User {} signed out (session {})", me.userId(), me.sessionId());
    }

    @Transactional(readOnly = true)
    public SignedInProfile me(SignedInUser me) {
        UserView user = access.findUser(me.userId()).orElseThrow(
                () -> new UnauthenticatedException(ErrorCodes.UNAUTHENTICATED, "Please sign in."));
        UserCredential cred = credentials.findByUserId(me.userId()).orElseThrow();
        UserSession session = sessions.findById(me.sessionId()).orElseThrow();
        return profile(user, cred, session);
    }

    /** Changes the password and ends the user's other sessions (a stolen session cannot outlive the change). */
    @Transactional
    public SignedInProfile changePassword(SignedInUser me, String currentPassword, String newPassword) {
        Instant now = clock.instant();
        UserCredential cred = credentials.lockByUserId(me.userId()).orElseThrow();
        if (!encoder.matches(currentPassword == null ? "" : currentPassword, cred.getPasswordHash())) {
            throw new BusinessRuleException(ErrorCodes.PASSWORD_WRONG, "Your current password is not correct.");
        }
        policy.check(newPassword, me.username());
        if (encoder.matches(newPassword, cred.getPasswordHash())) {
            throw new BusinessRuleException(ErrorCodes.PASSWORD_RULES,
                    "New password: choose a password different from the current one.");
        }
        cred.changePassword(encoder.encode(newPassword), now);
        credentials.save(cred);
        int ended = sessions.endOthers(me.userId(), me.sessionId(), SessionEndReason.PASSWORD_CHANGED, now);
        log.info("User {} changed password; {} other session(s) ended", me.userId(), ended);
        return me(me);
    }

    /** Gives a new account its first password (account seeder now; Users screen in P1-08). */
    @Transactional
    public void createCredential(Long userId, String rawPassword, boolean mustChange) {
        credentials.save(new UserCredential(userId, encoder.encode(rawPassword), mustChange, clock.instant()));
    }

    SignedInProfile profile(UserView user, UserCredential cred, UserSession session) {
        List<String> permissions = cred.isMustChangePassword()
                ? List.of()
                : access.permissionCodes(user.roleId()).stream().sorted().toList();
        return new SignedInProfile(user.id(), user.username(), user.fullName(), user.designation(), user.roleCode(),
                user.roleName(), permissions, cred.isMustChangePassword(), session.getExpiresAt(),
                props.auth().idleTimeout().toSeconds());
    }

    Set<String> permissionsFor(UserView user, UserCredential cred) {
        return cred.isMustChangePassword() ? Set.of() : access.permissionCodes(user.roleId());
    }

    private UnauthenticatedException locked(Instant until) {
        String at = LocalDateTime.ofInstant(until, props.businessTimeZone()).format(LOCK_TIME);
        return new UnauthenticatedException(ErrorCodes.ACCOUNT_LOCKED,
                "Too many wrong passwords. This account is locked until " + at
                        + ". Ask the administrator if you need it sooner.");
    }
}
