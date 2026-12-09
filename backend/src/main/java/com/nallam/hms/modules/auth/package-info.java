/**
 * Sign-in, sign-out, idle sign-out, lockout, password change and the per-request token check.
 *
 * <p>Roadmap: Phase 1, task P1-01 (built Day 3). Owner: Dharaneeswar. Tables: {@code user_credentials},
 * {@code user_sessions} (V3). Uses the access module through {@code AccessService}.
 *
 * <p>Layout inside every module: {@code api} (controllers + request / response records), {@code service}
 * (business rules, one {@code @Transactional} method per action), {@code domain} (JPA entities extending
 * {@code BaseEntity}), {@code repository} (Spring Data). Other modules use this module only through its
 * {@code service} package - see docs/production/ARCHITECTURE.md section 3.
 */
package com.nallam.hms.modules.auth;
