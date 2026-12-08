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
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Security foundation (Day 2). Login itself is a Phase 1 task (Day 3-4); this sets the rules it plugs into:
 * <ul>
 *   <li>Every API needs a signed-in user except the public list below. Permission checks run on the server for every
 *       call ({@code @PreAuthorize("hasAuthority('patient.register')")}) - hiding a button is not security
 *       (lab spec section 30).</li>
 *   <li>Stateless: no server session; the login task adds the token filter.</li>
 *   <li>401 / 403 come back in the same JSON error format as every other error.</li>
 *   <li>Passwords are stored as BCrypt hashes, never plain text (compliance review section 3.4).</li>
 * </ul>
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    /** Addresses anyone may call without signing in. Keep this list short. */
    static final String[] PUBLIC_ENDPOINTS = {"/api/v1/health", "/actuator/health", "/error"};

    @Bean
    public SecurityFilterChain apiSecurity(HttpSecurity http, ErrorResponses errors) throws Exception {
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
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((req, res, e) -> errors.write(res, HttpStatus.UNAUTHORIZED,
                                ErrorCodes.UNAUTHENTICATED, "Please sign in.", req))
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
