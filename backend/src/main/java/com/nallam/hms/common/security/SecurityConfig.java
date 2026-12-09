package com.nallam.hms.common.security;

import com.nallam.hms.common.api.ErrorCodes;
import com.nallam.hms.common.config.HmsProperties;
import com.nallam.hms.common.exception.ErrorResponses;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Security rules. Sign-in (P1-01) plugs in through {@link TokenAuthenticator}, implemented by the auth module:
 * <ul>
 *   <li>Every API needs a signed-in user except the public list below. Permission checks run on the server for every
 *       call ({@code @PreAuthorize("hasAuthority('patient.register')")}) - hiding a button is not security
 *       (lab spec section 30).</li>
 *   <li>No server session or cookie: each request carries {@code Authorization: Bearer <token>}, checked by
 *       {@link BearerTokenFilter} against the {@code user_sessions} table, so sign-out and idle sign-out are
 *       real.</li>
 *   <li>401 / 403 come back in the same JSON error format as every other error.</li>
 *   <li>Passwords are stored as BCrypt hashes, never plain text (compliance review section 3.4).</li>
 * </ul>
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    /** Addresses anyone may call without signing in. Keep this list short. */
    static final String[] PUBLIC_ENDPOINTS = {"/api/v1/health", "/api/v1/auth/login", "/actuator/health", "/error"};

    @Bean
    public SecurityFilterChain apiSecurity(HttpSecurity http, ErrorResponses errors, TokenAuthenticator tokens)
            throws Exception {
        http
                // Token-based API with no cookies: CSRF protection is not needed. Revisit if the login task picks
                // cookie sessions.
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> { })
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(PUBLIC_ENDPOINTS).permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(new BearerTokenFilter(tokens), UsernamePasswordAuthenticationFilter.class)
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((req, res, e) -> {
                            // a refused token says why (e.g. idle sign-out); no token at all gets "Please sign in."
                            String[] refusal = (String[]) req.getAttribute(BearerTokenFilter.REFUSAL_ATTRIBUTE);
                            errors.write(res, HttpStatus.UNAUTHORIZED,
                                    refusal != null ? refusal[0] : ErrorCodes.UNAUTHENTICATED,
                                    refusal != null ? refusal[1] : "Please sign in.", req);
                        })
                        .accessDeniedHandler((req, res, e) -> errors.write(res, HttpStatus.FORBIDDEN,
                                ErrorCodes.FORBIDDEN, "You are not allowed to do this.", req)))
                .headers(h -> h
                        .contentTypeOptions(c -> { })
                        .frameOptions(f -> f.deny())
                        .referrerPolicy(r -> r.policy(
                                org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter
                                        .ReferrerPolicy.NO_REFERRER)));
        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(HmsProperties props) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(props.cors().allowedOrigins());
        cors.setAllowedMethods(java.util.List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(java.util.List.of("Authorization", "Content-Type", "X-Request-Id"));
        cors.setExposedHeaders(java.util.List.of("X-Request-Id"));
        cors.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", cors);
        return source;
    }
}
