package com.nallam.hms.common.security;

import java.io.IOException;
import java.util.List;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Reads {@code Authorization: Bearer <token>}. A good token signs the request in with the user's permission codes as
 * authorities, so {@code @PreAuthorize("hasAuthority('patient.register')")} works. A refused token leaves the request
 * signed out and remembers why, so the 401 can say "signed out after 15 minutes without activity" instead of a
 * generic message.
 */
public class BearerTokenFilter extends OncePerRequestFilter {

    /** Request attribute holding a refused token's {code, message}. */
    public static final String REFUSAL_ATTRIBUTE = BearerTokenFilter.class.getName() + ".refusal";

    private static final String PREFIX = "Bearer ";

    private final TokenAuthenticator authenticator;

    public BearerTokenFilter(TokenAuthenticator authenticator) {
        this.authenticator = authenticator;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.regionMatches(true, 0, PREFIX, 0, PREFIX.length())) {
            String token = header.substring(PREFIX.length()).trim();
            TokenAuthenticator.Outcome outcome = token.isEmpty()
                    ? TokenAuthenticator.Outcome.refused(null, null)
                    : authenticator.authenticate(token);
            if (outcome.ok()) {
                List<SimpleGrantedAuthority> authorities = outcome.permissions().stream()
                        .map(SimpleGrantedAuthority::new).toList();
                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(
                        UsernamePasswordAuthenticationToken.authenticated(outcome.user(), null, authorities));
                SecurityContextHolder.setContext(context);
            } else if (outcome.errorCode() != null) {
                request.setAttribute(REFUSAL_ATTRIBUTE, new String[] {outcome.errorCode(), outcome.errorMessage()});
            }
        }
        try {
            chain.doFilter(request, response);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
