/**
 * Users screen (P1-08): the Super Admin creates, edits, deactivates and unlocks accounts and resets passwords.
 *
 * <p>Roadmap: Phase 1. Owner: Sujith. Not built yet. The {@code users} table and {@code AccessService.createUser}
 * already exist in the access module; passwords go through {@code AuthService.createCredential}.
 *
 * <p>Layout inside every module: {@code api} (controllers + request / response records), {@code service}
 * (business rules, one {@code @Transactional} method per action), {@code domain} (JPA entities extending
 * {@code BaseEntity}), {@code repository} (Spring Data). Other modules use this module only through its
 * {@code service} package - see docs/production/ARCHITECTURE.md section 3.
 */
package com.nallam.hms.modules.users;
