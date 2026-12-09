/**
 * Roles, permission codes and staff accounts; the read-only access matrix.
 *
 * <p>Roadmap: Phase 1, task P1-02 (built Day 3). Owner: Sujith. Tables: {@code roles}, {@code permissions},
 * {@code role_permissions}, {@code users} (V2). Every endpoint in every module checks a permission code from here with
 * {@code @PreAuthorize}.
 *
 * <p>Layout inside every module: {@code api} (controllers + request / response records), {@code service}
 * (business rules, one {@code @Transactional} method per action), {@code domain} (JPA entities extending
 * {@code BaseEntity}), {@code repository} (Spring Data). Other modules use this module only through its
 * {@code service} package - see docs/production/ARCHITECTURE.md section 3.
 */
package com.nallam.hms.modules.access;
