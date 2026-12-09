package com.nallam.hms.modules.auth.api;

import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import com.nallam.hms.common.api.ApiResponse;
import com.nallam.hms.common.security.SignedInUser;
import com.nallam.hms.modules.auth.service.AuthService;
import com.nallam.hms.modules.auth.service.LoginResult;
import com.nallam.hms.modules.auth.service.SignedInProfile;

import org.springframework.http.HttpHeaders;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sign-in API (P1-01). {@code login} is public; the others only need a signed-in user (any role), which is why they
 * use {@code isAuthenticated()} instead of a permission code.
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    /** Public. Returns the session token once; the browser sends it as {@code Authorization: Bearer <token>}. */
    @PostMapping("/login")
    @PreAuthorize("permitAll()")
    public ApiResponse<LoginResult> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request) {
        return ApiResponse.of(auth.login(body.username(), body.password(), request.getRemoteAddr(),
                request.getHeader(HttpHeaders.USER_AGENT)));
    }

    @PostMapping("/logout")
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<Map<String, Boolean>> logout(@AuthenticationPrincipal SignedInUser me) {
        auth.logout(me);
        return ApiResponse.of(Map.of("signedOut", true));
    }

    /** The signed-in user, role, permissions and session limits. Also keeps the session from going idle. */
    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<SignedInProfile> me(@AuthenticationPrincipal SignedInUser me) {
        return ApiResponse.of(auth.me(me));
    }

    @PostMapping("/change-password")
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<SignedInProfile> changePassword(@AuthenticationPrincipal SignedInUser me,
                                                       @Valid @RequestBody ChangePasswordRequest body) {
        return ApiResponse.of(auth.changePassword(me, body.currentPassword(), body.newPassword()));
    }
}
